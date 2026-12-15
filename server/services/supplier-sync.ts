import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { DatabaseSync } from 'node:sqlite';
import type { Product } from '../../src/shared/types';
import type { SqliteProductRepository } from '../repositories/product.repository';
import type { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import { withTransaction } from '../db/sqlite';
import { initializeSupplierSchema } from '../db/supplier-schema';
import {
  fetchSupplierCatalog,
  fetchSupplierImage,
  stableExternalId,
  type SupplierCatalogItem,
  type SupplierFetcherConfig,
  type SupplierSourceType,
} from './supplier-fetchers';
import { notifyTelegramSupplierSync } from './telegram-notifications';

export class SupplierSyncError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'SupplierSyncError';
    this.status = status;
  }
}

interface SupplierRow {
  id: number;
  name: string;
  website_url: string;
  source_type: SupplierSourceType;
  source_config_json: string;
  is_active: number;
  auto_publish_new_products: number;
  sync_interval_minutes: number;
  price_factor: number;
  markup_percent: number;
  markup_fixed: number;
  stock_buffer: number;
  fallback_stock_quantity: number;
  is_syncing: number;
  last_sync_started_at: string | null;
  last_sync_succeeded_at: string | null;
  last_sync_error: string | null;
  created_at: string;
  updated_at: string;
}

interface SupplierProductRow {
  id: number;
  supplier_id: number;
  external_id: string;
  source_url: string;
  title: string;
  description: string;
  supplier_price: number | null;
  stock_quantity: number | null;
  is_in_stock: number | null;
  thumbnail_url: string;
  currency: string;
  status: 'pending' | 'linked' | 'ignored';
  product_id: number | null;
  raw_data_json: string;
  last_seen_at: string;
  last_synced_at: string;
}

export interface SyncResult {
  supplierId: number;
  runId: number;
  status: 'success' | 'partial';
  discoveredCount: number;
  updatedCount: number;
  pendingCount: number;
  errorCount: number;
}

function parseJsonObject(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function toFetcherConfig(supplier: SupplierRow): SupplierFetcherConfig {
  const config = parseJsonObject(supplier.source_config_json);
  return {
    id: supplier.id,
    name: supplier.name,
    websiteUrl: supplier.website_url,
    sourceType: supplier.source_type,
    sourceConfig: {
      maxProducts: Number(config.maxProducts) || 300,
      channelUrl: typeof config.channelUrl === 'string' ? config.channelUrl : undefined,
    },
  };
}

export function calculateSupplierSalePrice(
  supplierPrice: number | null,
  settings: Pick<SupplierRow, 'price_factor' | 'markup_percent' | 'markup_fixed'>
): number | null {
  if (supplierPrice === null || !Number.isFinite(supplierPrice) || supplierPrice <= 0) return null;
  const factor = Number(settings.price_factor);
  const markupPercent = Number(settings.markup_percent);
  const markupFixed = Number(settings.markup_fixed);

  if (!Number.isFinite(factor) || factor <= 0) return null;
  if (!Number.isFinite(markupPercent) || markupPercent <= -100 || markupPercent > 1000) return null;
  if (!Number.isFinite(markupFixed) || markupFixed < 0) return null;

  const converted = supplierPrice * factor;
  const result = converted * (1 + markupPercent / 100) + markupFixed;
  if (!Number.isFinite(result) || result <= 0) return null;
  return Math.round(result);
}

export function calculateSupplierAvailableStock(
  item: Pick<SupplierCatalogItem, 'stockQuantity' | 'isInStock'>,
  settings: Pick<SupplierRow, 'stock_buffer' | 'fallback_stock_quantity'>
): number | null {
  if (Number.isInteger(item.stockQuantity) && (item.stockQuantity ?? -1) >= 0) {
    return Math.max(0, (item.stockQuantity as number) - Math.max(0, settings.stock_buffer));
  }
  if (item.isInStock === false) return 0;
  if (item.isInStock === true) return Math.max(1, settings.fallback_stock_quantity);
  return null;
}

function getSupplier(db: DatabaseSync, supplierId: number): SupplierRow | undefined {
  return db.prepare('SELECT * FROM suppliers WHERE id = ? LIMIT 1').get(supplierId) as unknown as
    SupplierRow | undefined;
}

function makeSupplierProductSku(supplierId: number, externalId: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(supplierId + ':' + externalId)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  return 'SUP-' + supplierId + '-' + digest;
}

function makeProductSlug(title: string, externalId: string): string {
  const digest = crypto.createHash('sha256').update(externalId).digest('hex').slice(0, 8);
  const base = title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return (base || 'supplier-product') + '-' + digest;
}

async function persistSupplierImage(
  supplierId: number,
  externalId: string,
  imageUrl: string
): Promise<string> {
  if (!imageUrl) throw new Error('برای وارد کردن محصول، تصویر معتبر لازم است.');

  const input = await fetchSupplierImage(imageUrl);
  const output = await sharp(input, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();

  if (!output.length || output.length > 3 * 1024 * 1024) {
    throw new Error('تصویر پس از تبدیل، از محدودیت حجم مجاز بیشتر است.');
  }

  const digest = crypto
    .createHash('sha256')
    .update(supplierId + ':' + externalId)
    .digest('hex');
  const filename = digest + '.webp';
  const directory = path.resolve(process.cwd(), 'data/uploads/suppliers');
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, filename), output);
  return '/uploads/suppliers/' + filename;
}

function createStoreProduct(
  db: DatabaseSync,
  supplier: SupplierRow,
  item: Pick<
    SupplierProductRow,
    | 'external_id'
    | 'title'
    | 'description'
    | 'supplier_price'
    | 'stock_quantity'
    | 'is_in_stock'
    | 'thumbnail_url'
  >,
  productRepo: SqliteProductRepository,
  taxonomyRepo: SqliteTaxonomyRepository,
  imageUrl: string
): Product {
  const salePrice = calculateSupplierSalePrice(item.supplier_price, supplier);
  if (!salePrice) throw new Error('قیمت خرید معتبر نیست یا قانون قیمت‌گذاری نتیجه معتبری ندارد.');

  const stock =
    calculateSupplierAvailableStock(
      {
        stockQuantity: item.stock_quantity,
        isInStock: item.is_in_stock === null ? null : item.is_in_stock === 1,
      },
      supplier
    ) ?? 0;

  const categories = taxonomyRepo.listCategories(true);
  const accessoryCategory = categories.find((category) =>
    /accessor|جانبی|لوازم/i.test(category.slug + ' ' + category.name)
  );
  const category = accessoryCategory?.slug || categories[0]?.slug || 'accessory';

  const sku = makeSupplierProductSku(supplier.id, item.external_id);
  const existingSku = productRepo.findBySku(sku);
  if (existingSku) throw new Error('کد محصول تولیدشده قبلاً در کاتالوگ استفاده شده است.');

  const created = productRepo.create({
    sku,
    slug: makeProductSlug(item.title, item.external_id),
    title: item.title.slice(0, 255),
    subtitle: '',
    description:
      item.description || 'اطلاعات اولیه دریافت‌شده از تأمین‌کننده؛ پیش از انتشار بررسی شود.',
    category,
    brand: 'متفرقه',
    price: salePrice,
    discountPrice: null,
    stock,
    lowStockThreshold: 2,
    warehouseLocation: 'تأمین‌کننده ' + supplier.name,
    images: [imageUrl],
    specs: {},
    isFeatured: false,
    isActive: true,
  });

  db.prepare(
    'UPDATE supplier_products SET status = ?, product_id = ?, updated_at = ? WHERE supplier_id = ? AND external_id = ?'
  ).run('linked', created.id, new Date().toISOString(), supplier.id, item.external_id);

  return created;
}

function updateLinkedProduct(
  supplier: SupplierRow,
  supplierProduct: SupplierProductRow,
  item: SupplierCatalogItem,
  productRepo: SqliteProductRepository
): boolean {
  if (!supplierProduct.product_id) return false;
  const existingProduct = productRepo.findById(supplierProduct.product_id);
  if (!existingProduct) return false;

  const updates: { price?: number; discountPrice?: number | null; stock?: number } = {};
  const salePrice = calculateSupplierSalePrice(item.supplierPrice, supplier);
  if (salePrice !== null) {
    updates.price = salePrice;
    if (existingProduct.discountPrice !== null && existingProduct.discountPrice >= salePrice) {
      updates.discountPrice = null;
    }
  }

  const availableStock = calculateSupplierAvailableStock(item, supplier);
  if (availableStock !== null) updates.stock = availableStock;

  if (!Object.keys(updates).length) return false;
  const updated = productRepo.update(supplierProduct.product_id, updates);
  return Boolean(updated);
}

async function maybeAutoPublish(
  db: DatabaseSync,
  supplier: SupplierRow,
  supplierProduct: SupplierProductRow,
  productRepo: SqliteProductRepository,
  taxonomyRepo: SqliteTaxonomyRepository
): Promise<boolean> {
  if (!supplier.auto_publish_new_products || supplierProduct.status !== 'pending') return false;
  if (!supplierProduct.supplier_price || !supplierProduct.thumbnail_url) return false;

  const image = await persistSupplierImage(
    supplier.id,
    supplierProduct.external_id,
    supplierProduct.thumbnail_url
  );

  let created = false;
  withTransaction(db, () => {
    const current = db
      .prepare('SELECT * FROM supplier_products WHERE id = ?')
      .get(supplierProduct.id) as unknown as SupplierProductRow | undefined;
    if (!current || current.status !== 'pending') return;
    createStoreProduct(db, supplier, current, productRepo, taxonomyRepo, image);
    created = true;
  });

  return created;
}

export async function runSupplierSync(
  db: DatabaseSync,
  supplierId: number,
  productRepo: SqliteProductRepository,
  taxonomyRepo: SqliteTaxonomyRepository
): Promise<SyncResult> {
  initializeSupplierSchema(db);
  const supplier = getSupplier(db, supplierId);
  if (!supplier) throw new SupplierSyncError('تأمین‌کننده پیدا نشد.', 404);
  if (!supplier.is_active) throw new SupplierSyncError('این تأمین‌کننده غیرفعال است.', 400);
  if (supplier.source_type === 'manual') {
    throw new SupplierSyncError(
      'این منبع دستی است؛ لینک دعوت خصوصی تلگرام فعلاً قابل استخراج عمومی نیست.',
      400
    );
  }

  const now = new Date();
  const isoNow = now.toISOString();
  const staleBefore = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  const claim = db
    .prepare(
      `UPDATE suppliers
     SET is_syncing = 1, last_sync_started_at = ?, last_sync_error = NULL, updated_at = ?
     WHERE id = ? AND is_active = 1
       AND (is_syncing = 0 OR COALESCE(last_sync_started_at, '') < ?)`
    )
    .run(isoNow, isoNow, supplierId, staleBefore);

  if (Number(claim.changes) === 0) {
    throw new SupplierSyncError('همگام‌سازی این تأمین‌کننده در حال اجرا است.', 409);
  }

  const runInsert = db
    .prepare('INSERT INTO supplier_sync_runs (supplier_id, status, started_at) VALUES (?, ?, ?)')
    .run(supplierId, 'running', isoNow);
  const runId = Number(runInsert.lastInsertRowid);

  let discoveredCount = 0;
  let updatedCount = 0;
  let pendingCount = 0;
  let errorCount = 0;

  try {
    const items = await fetchSupplierCatalog(toFetcherConfig(supplier));
    if (!items.length) throw new Error('منبع هیچ محصول معتبری برنگرداند؛ اطلاعات قبلی حفظ شدند.');

    discoveredCount = items.length;
    const timestamp = new Date().toISOString();

    for (const rawItem of items) {
      try {
        const item: SupplierCatalogItem = {
          ...rawItem,
          externalId: stableExternalId(rawItem),
          title: String(rawItem.title || '')
            .trim()
            .slice(0, 255),
          description: String(rawItem.description || '')
            .trim()
            .slice(0, 12_000),
          supplierPrice:
            Number.isFinite(Number(rawItem.supplierPrice)) && Number(rawItem.supplierPrice) > 0
              ? Math.round(Number(rawItem.supplierPrice))
              : null,
          stockQuantity:
            Number.isInteger(rawItem.stockQuantity) && (rawItem.stockQuantity ?? -1) >= 0
              ? Number(rawItem.stockQuantity)
              : null,
          isInStock: typeof rawItem.isInStock === 'boolean' ? rawItem.isInStock : null,
          thumbnailUrl: String(rawItem.thumbnailUrl || '').slice(0, 1000),
          sourceUrl: String(rawItem.sourceUrl || supplier.website_url).slice(0, 1000),
          currency: String(rawItem.currency || '').slice(0, 10),
        };

        if (!item.title || !item.externalId) {
          errorCount += 1;
          continue;
        }

        let existing = db
          .prepare(
            'SELECT * FROM supplier_products WHERE supplier_id = ? AND external_id = ? LIMIT 1'
          )
          .get(supplierId, item.externalId) as unknown as SupplierProductRow | undefined;

        if (existing) {
          db.prepare(
            `UPDATE supplier_products SET
              source_url = ?, title = ?, description = ?, supplier_price = ?,
              stock_quantity = ?, is_in_stock = ?, thumbnail_url = ?, currency = ?,
              raw_data_json = ?, last_seen_at = ?, last_synced_at = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            item.sourceUrl,
            item.title,
            item.description,
            item.supplierPrice,
            item.stockQuantity,
            item.isInStock === null ? null : item.isInStock ? 1 : 0,
            item.thumbnailUrl,
            item.currency,
            JSON.stringify(item.rawData || {}).slice(0, 30_000),
            timestamp,
            timestamp,
            timestamp,
            existing.id
          );
        } else {
          const result = db
            .prepare(
              `INSERT INTO supplier_products (
              supplier_id, external_id, source_url, title, description, supplier_price,
              stock_quantity, is_in_stock, thumbnail_url, currency, status, raw_data_json,
              last_seen_at, last_synced_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`
            )
            .run(
              supplierId,
              item.externalId,
              item.sourceUrl,
              item.title,
              item.description,
              item.supplierPrice,
              item.stockQuantity,
              item.isInStock === null ? null : item.isInStock ? 1 : 0,
              item.thumbnailUrl,
              item.currency,
              JSON.stringify(item.rawData || {}).slice(0, 30_000),
              timestamp,
              timestamp,
              timestamp,
              timestamp
            );
          existing = db
            .prepare('SELECT * FROM supplier_products WHERE id = ?')
            .get(Number(result.lastInsertRowid)) as unknown as SupplierProductRow;
        }

        const saved = db
          .prepare('SELECT * FROM supplier_products WHERE id = ?')
          .get(existing!.id) as unknown as SupplierProductRow;

        if (saved.status === 'linked' && saved.product_id) {
          if (updateLinkedProduct(supplier, saved, item, productRepo)) updatedCount += 1;
        } else if (saved.status === 'pending') {
          try {
            const published = await maybeAutoPublish(
              db,
              supplier,
              saved,
              productRepo,
              taxonomyRepo
            );
            if (published) updatedCount += 1;
            else pendingCount += 1;
          } catch (error) {
            errorCount += 1;
            pendingCount += 1;
            console.error('[supplier-sync] automatic product import failed:', error);
          }
        }
        // Ignored products remain ignored on subsequent syncs.
      } catch (error) {
        errorCount += 1;
        console.error('[supplier-sync] product row failed:', error);
      }
    }

    const finishedAt = new Date().toISOString();
    const status = errorCount > 0 ? 'partial' : 'success';
    const message =
      discoveredCount +
      ' کالا شناسایی شد؛ ' +
      updatedCount +
      ' محصول به‌روزرسانی شد؛ ' +
      pendingCount +
      ' محصول در انتظار بررسی است؛ ' +
      errorCount +
      ' خطا.';

    db.prepare(
      `UPDATE supplier_sync_runs SET status = ?, discovered_count = ?, updated_count = ?,
       pending_count = ?, error_count = ?, message = ?, finished_at = ? WHERE id = ?`
    ).run(
      status,
      discoveredCount,
      updatedCount,
      pendingCount,
      errorCount,
      message,
      finishedAt,
      runId
    );

    db.prepare(
      `UPDATE suppliers SET is_syncing = 0, last_sync_succeeded_at = ?,
       last_sync_error = ?, updated_at = ? WHERE id = ?`
    ).run(
      finishedAt,
      errorCount > 0 ? errorCount + ' محصول با خطا پردازش شد.' : null,
      finishedAt,
      supplierId
    );

    notifyTelegramSupplierSync(db, {
      supplierName: supplier.name,
      status,
      discoveredCount,
      updatedCount,
      pendingCount,
      errorCount,
    });

    return {
      supplierId,
      runId,
      status,
      discoveredCount,
      updatedCount,
      pendingCount,
      errorCount,
    };
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const message = error instanceof Error ? error.message : 'همگام‌سازی ناموفق بود.';
    db.prepare(
      `UPDATE supplier_sync_runs SET status = 'failed', discovered_count = ?,
       updated_count = ?, pending_count = ?, error_count = ?, message = ?, finished_at = ?
       WHERE id = ?`
    ).run(
      discoveredCount,
      updatedCount,
      pendingCount,
      errorCount + 1,
      message.slice(0, 1000),
      finishedAt,
      runId
    );

    db.prepare(
      'UPDATE suppliers SET is_syncing = 0, last_sync_error = ?, updated_at = ? WHERE id = ?'
    ).run(message.slice(0, 1000), finishedAt, supplierId);

    notifyTelegramSupplierSync(db, {
      supplierName: supplier.name,
      status: 'failed',
      discoveredCount,
      updatedCount,
      pendingCount,
      errorCount: errorCount + 1,
      errorMessage: message,
    });

    throw error instanceof SupplierSyncError ? error : new SupplierSyncError(message, 502);
  }
}

export async function runDueSupplierSyncs(
  db: DatabaseSync,
  productRepo: SqliteProductRepository,
  taxonomyRepo: SqliteTaxonomyRepository
): Promise<Array<{ supplierId: number; success: boolean; message?: string; result?: SyncResult }>> {
  initializeSupplierSchema(db);
  const rows = db
    .prepare(
      `SELECT * FROM suppliers
     WHERE is_active = 1 AND is_syncing = 0 AND source_type != 'manual'
     ORDER BY COALESCE(last_sync_started_at, created_at) ASC`
    )
    .all() as unknown as SupplierRow[];

  const now = Date.now();
  const results: Array<{
    supplierId: number;
    success: boolean;
    message?: string;
    result?: SyncResult;
  }> = [];

  for (const supplier of rows) {
    const reference = supplier.last_sync_started_at || supplier.created_at;
    const intervalMs = Math.max(15, supplier.sync_interval_minutes || 120) * 60 * 1000;
    const due = !reference || now - new Date(reference).getTime() >= intervalMs;
    if (!due) continue;

    try {
      const result = await runSupplierSync(db, supplier.id, productRepo, taxonomyRepo);
      results.push({ supplierId: supplier.id, success: true, result });
    } catch (error) {
      results.push({
        supplierId: supplier.id,
        success: false,
        message: error instanceof Error ? error.message : 'همگام‌سازی ناموفق بود.',
      });
    }
  }

  return results;
}

export async function reviewSupplierProduct(
  db: DatabaseSync,
  supplierProductId: number,
  action: 'create' | 'link' | 'ignore',
  input: { productId?: number; title?: string; description?: string },
  productRepo: SqliteProductRepository,
  taxonomyRepo: SqliteTaxonomyRepository
): Promise<{ product?: Product; supplierProductId: number }> {
  initializeSupplierSchema(db);

  const supplierProduct = db
    .prepare('SELECT * FROM supplier_products WHERE id = ? LIMIT 1')
    .get(supplierProductId) as unknown as SupplierProductRow | undefined;

  if (!supplierProduct) throw new Error('محصول تأمین‌کننده پیدا نشد.');
  if (supplierProduct.status === 'linked')
    throw new Error('این محصول قبلاً به فروشگاه متصل شده است.');

  if (action === 'ignore') {
    db.prepare(
      'UPDATE supplier_products SET status = ?, product_id = NULL, updated_at = ? WHERE id = ?'
    ).run('ignored', new Date().toISOString(), supplierProductId);
    return { supplierProductId };
  }

  const supplier = getSupplier(db, supplierProduct.supplier_id);
  if (!supplier) throw new Error('تأمین‌کننده مربوط به این محصول پیدا نشد.');

  if (action === 'link') {
    const productId = Number(input.productId);
    if (!Number.isInteger(productId) || productId <= 0)
      throw new Error('شناسه محصول مقصد معتبر نیست.');
    const product = productRepo.findById(productId);
    if (!product) throw new Error('محصول مقصد در کاتالوگ فروشگاه پیدا نشد.');

    const existingSupplierLink = db
      .prepare(
        "SELECT id FROM supplier_products WHERE product_id = ? AND status = 'linked' AND id != ? LIMIT 1"
      )
      .get(productId, supplierProductId);
    if (existingSupplierLink) {
      throw new Error(
        'این محصول قبلاً به یک تأمین‌کننده دیگر متصل شده است. برای جلوگیری از تداخل قیمت و موجودی، هر محصول فقط یک تأمین‌کننده فعال می‌پذیرد.'
      );
    }

    const updated = db
      .prepare(
        'UPDATE supplier_products SET status = ?, product_id = ?, updated_at = ? WHERE id = ? AND status != ?'
      )
      .run('linked', productId, new Date().toISOString(), supplierProductId, 'linked');

    if (Number(updated.changes) === 0)
      throw new Error('این محصول هم‌زمان توسط درخواست دیگری متصل شده است.');

    const salePrice = calculateSupplierSalePrice(supplierProduct.supplier_price, supplier);
    const stock = calculateSupplierAvailableStock(
      {
        stockQuantity: supplierProduct.stock_quantity,
        isInStock: supplierProduct.is_in_stock === null ? null : supplierProduct.is_in_stock === 1,
      },
      supplier
    );
    const updates: { price?: number; discountPrice?: number | null; stock?: number } = {};
    if (salePrice !== null) {
      updates.price = salePrice;
      if (product.discountPrice !== null && product.discountPrice >= salePrice) {
        updates.discountPrice = null;
      }
    }
    if (stock !== null) updates.stock = stock;
    if (Object.keys(updates).length) productRepo.update(productId, updates);

    return { supplierProductId, product: productRepo.findById(productId) || undefined };
  }

  const title = String(input.title || supplierProduct.title)
    .trim()
    .slice(0, 255);
  const description = String(input.description || supplierProduct.description || '')
    .trim()
    .slice(0, 12_000);
  if (!title) throw new Error('عنوان محصول الزامی است.');

  const imageUrl = await persistSupplierImage(
    supplier.id,
    supplierProduct.external_id,
    supplierProduct.thumbnail_url
  );

  const product = withTransaction(db, () => {
    const existing = db
      .prepare('SELECT status FROM supplier_products WHERE id = ?')
      .get(supplierProductId) as { status: string } | undefined;
    if (!existing || existing.status !== 'pending') {
      throw new Error('وضعیت محصول تغییر کرده است؛ فهرست را دوباره بارگذاری کنید.');
    }

    const createItem = { ...supplierProduct, title, description };
    const createdProduct = createStoreProduct(
      db,
      supplier,
      createItem,
      productRepo,
      taxonomyRepo,
      imageUrl
    );
    return createdProduct;
  });

  return { supplierProductId, product };
}
