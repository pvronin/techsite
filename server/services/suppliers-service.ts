import { getServerContext } from '../db/bootstrap';
import { initializeSupplierSchema } from '../db/supplier-schema';
import { assertSafeExternalUrl } from './supplier-fetchers';
import {
  SupplierSyncError,
  reviewSupplierProduct,
  runSupplierSync,
  type SyncResult,
} from './supplier-sync';
import type {
  Product,
  Supplier,
  SupplierCatalogProduct,
  SupplierSourceType,
  SupplierSyncRun,
  UserProfile,
} from '../../src/shared/types';
import type { ServiceJsonResult } from './auth-service';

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

function parseConfig(raw: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw || '{}');
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function mapSupplier(
  row: SupplierRow,
  counts?: { products: number; pending: number; runs: number }
): Supplier {
  return {
    id: row.id,
    name: row.name,
    websiteUrl: row.website_url,
    sourceType: row.source_type,
    sourceConfig: parseConfig(row.source_config_json),
    isActive: row.is_active === 1,
    autoPublishNewProducts: row.auto_publish_new_products === 1,
    syncIntervalMinutes: row.sync_interval_minutes,
    priceFactor: row.price_factor,
    markupPercent: row.markup_percent,
    markupFixed: row.markup_fixed,
    stockBuffer: row.stock_buffer,
    fallbackStockQuantity: row.fallback_stock_quantity,
    isSyncing: row.is_syncing === 1,
    lastSyncStartedAt: row.last_sync_started_at,
    lastSyncSucceededAt: row.last_sync_succeeded_at,
    lastSyncError: row.last_sync_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    counts,
  };
}

function mapSupplierProduct(row: SupplierProductRow): SupplierCatalogProduct {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    externalId: row.external_id,
    sourceUrl: row.source_url,
    title: row.title,
    description: row.description,
    supplierPrice: row.supplier_price,
    stockQuantity: row.stock_quantity,
    isInStock: row.is_in_stock === null ? null : row.is_in_stock === 1,
    thumbnailUrl: row.thumbnail_url,
    currency: row.currency,
    status: row.status,
    productId: row.product_id,
    lastSeenAt: row.last_seen_at,
    lastSyncedAt: row.last_synced_at,
  };
}

function integer(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isInteger(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function numeric(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function writeSupplierAudit(
  actor: UserProfile,
  action: string,
  entityId: number | string,
  summary: string
): void {
  const { auditRepo } = getServerContext();
  auditRepo.record({
    actorId: actor.id,
    actorName: actor.fullName || actor.username,
    actorUsername: actor.username,
    action,
    entityType: 'supplier',
    entityId,
    summary: summary.slice(0, 400),
  });
}

function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

const DEFAULT_SUPPLIERS = [
  {
    name: 'لوازم جانبی جنت',
    websiteUrl: 'https://janebijnt.com/',
    sourceType: 'website' as const,
    sourceConfig: { maxProducts: 300 },
  },
  {
    name: 'ملی موبایل توس',
    websiteUrl: 'https://www.iranmmt.ir/',
    sourceType: 'website' as const,
    sourceConfig: { maxProducts: 300 },
  },
  {
    name: 'بازرگانی اخوان',
    websiteUrl: 'https://akhavantr.ir/',
    sourceType: 'website' as const,
    sourceConfig: { maxProducts: 300 },
  },
  {
    name: 'لوازم جانبی رخشانی',
    websiteUrl: 'https://janebimobilerakhshani.ir/',
    sourceType: 'website' as const,
    sourceConfig: { maxProducts: 300 },
  },
  {
    name: 'کانال تلگرام تأمین‌کننده (لینک دعوت خصوصی)',
    websiteUrl: 'https://t.me/+Qn1ka02-uF7KUCGF',
    sourceType: 'manual' as const,
    sourceConfig: {
      privateInvite: true,
      note: 'لینک دعوت خصوصی است؛ پیش‌نمایش عمومی تلگرام محتوای آن را در اختیار استخراج‌کننده قرار نمی‌دهد.',
    },
  },
];

export function listAdminSuppliers(): { suppliers: Supplier[] } {
  const { db } = getServerContext();
  initializeSupplierSchema(db);
  const rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM supplier_products sp WHERE sp.supplier_id = s.id) AS product_count,
        (SELECT COUNT(*) FROM supplier_products sp WHERE sp.supplier_id = s.id AND sp.status = 'pending') AS pending_count,
        (SELECT COUNT(*) FROM supplier_sync_runs sr WHERE sr.supplier_id = s.id) AS run_count
       FROM suppliers s ORDER BY s.created_at ASC, s.id ASC`
    )
    .all() as unknown as Array<
    SupplierRow & {
      product_count: number;
      pending_count: number;
      run_count: number;
    }
  >;

  return {
    suppliers: rows.map((row) =>
      mapSupplier(row, {
        products: row.product_count,
        pending: row.pending_count,
        runs: row.run_count,
      })
    ),
  };
}

export function seedDefaultAdminSuppliers(actor: UserProfile): {
  success: boolean;
  added: number;
  suppliers: Supplier[];
} {
  const { db } = getServerContext();
  initializeSupplierSchema(db);
  const timestamp = new Date().toISOString();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO suppliers (
      name, website_url, source_type, source_config_json, is_active,
      auto_publish_new_products, sync_interval_minutes, price_factor,
      markup_percent, markup_fixed, stock_buffer, fallback_stock_quantity,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, 1, 0, 120, 1, 10, 0, 1, 1, ?, ?)`
  );

  let added = 0;
  for (const supplier of DEFAULT_SUPPLIERS) {
    const result = insert.run(
      supplier.name,
      supplier.websiteUrl,
      supplier.sourceType,
      JSON.stringify(supplier.sourceConfig),
      timestamp,
      timestamp
    );
    added += Number(result.changes);
  }

  writeSupplierAudit(actor, 'seed', 'defaults', 'افزودن منابع تأمین‌کننده اولیه');
  const suppliers = db
    .prepare('SELECT * FROM suppliers ORDER BY id ASC')
    .all() as unknown as SupplierRow[];

  return {
    success: true,
    added,
    suppliers: suppliers.map((row) => mapSupplier(row)),
  };
}

export async function createAdminSupplier(options: {
  actor: UserProfile;
  body: unknown;
}): Promise<ServiceJsonResult<{ supplier?: Supplier; error?: string }>> {
  const { db } = getServerContext();
  initializeSupplierSchema(db);

  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 150) : '';
  const websiteUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : '';
  const sourceType = ['website', 'telegram_public', 'manual'].includes(String(body.sourceType))
    ? (body.sourceType as SupplierSourceType)
    : 'website';

  if (!name || !websiteUrl) {
    return { status: 400, body: { error: 'نام و آدرس منبع الزامی هستند.' } };
  }

  try {
    const safeUrl = await assertSafeExternalUrl(websiteUrl);
    const timestamp = new Date().toISOString();
    const sourceConfig =
      body.sourceConfig &&
      typeof body.sourceConfig === 'object' &&
      !Array.isArray(body.sourceConfig)
        ? body.sourceConfig
        : { maxProducts: 300 };

    const result = db
      .prepare(
        `INSERT INTO suppliers (
          name, website_url, source_type, source_config_json, is_active,
          auto_publish_new_products, sync_interval_minutes, price_factor,
          markup_percent, markup_fixed, stock_buffer, fallback_stock_quantity,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        safeUrl.toString(),
        sourceType,
        JSON.stringify(sourceConfig),
        body.autoPublishNewProducts === true ? 1 : 0,
        integer(body.syncIntervalMinutes, 120, 15, 1440),
        numeric(body.priceFactor, 1, 0.0001, 1000),
        numeric(body.markupPercent, 10, -99, 1000),
        integer(body.markupFixed, 0, 0, 1_000_000_000),
        integer(body.stockBuffer, 1, 0, 100_000),
        integer(body.fallbackStockQuantity, 1, 1, 100),
        timestamp,
        timestamp
      );

    const id = Number(result.lastInsertRowid);
    writeSupplierAudit(options.actor, 'create', id, 'ثبت تأمین‌کننده «' + name + '»');
    const created = db
      .prepare('SELECT * FROM suppliers WHERE id = ?')
      .get(id) as unknown as SupplierRow;
    return { status: 201, body: { supplier: mapSupplier(created) } };
  } catch (error) {
    if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return { status: 409, body: { error: 'این آدرس قبلاً به‌عنوان تأمین‌کننده ثبت شده است.' } };
    }
    return {
      status: 400,
      body: {
        error: error instanceof Error ? error.message : 'ثبت تأمین‌کننده ناموفق بود.',
      },
    };
  }
}

export async function updateAdminSupplier(options: {
  actor: UserProfile;
  supplierId: number;
  body: unknown;
}): Promise<ServiceJsonResult<{ supplier?: Supplier; error?: string }>> {
  if (!Number.isInteger(options.supplierId) || options.supplierId <= 0) {
    return { status: 400, body: { error: 'شناسه تأمین‌کننده معتبر نیست.' } };
  }

  const { db } = getServerContext();
  initializeSupplierSchema(db);
  const existing = db
    .prepare('SELECT * FROM suppliers WHERE id = ?')
    .get(options.supplierId) as unknown as SupplierRow | undefined;
  if (!existing) {
    return { status: 404, body: { error: 'تأمین‌کننده پیدا نشد.' } };
  }

  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const updates: string[] = [];
  const values: Array<string | number | null> = [];
  const add = (column: string, value: string | number | null) => {
    updates.push(`${column} = ?`);
    values.push(value);
  };

  try {
    if (body.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 150) : '';
      if (!name) return { status: 400, body: { error: 'نام تأمین‌کننده نمی‌تواند خالی باشد.' } };
      add('name', name);
    }
    if (body.websiteUrl !== undefined) {
      const safeUrl = await assertSafeExternalUrl(String(body.websiteUrl || '').trim());
      add('website_url', safeUrl.toString());
    }
    if (body.sourceType !== undefined) {
      if (!['website', 'telegram_public', 'manual'].includes(String(body.sourceType))) {
        return { status: 400, body: { error: 'نوع منبع نامعتبر است.' } };
      }
      add('source_type', String(body.sourceType));
    }
    if (body.sourceConfig !== undefined) {
      if (
        !body.sourceConfig ||
        typeof body.sourceConfig !== 'object' ||
        Array.isArray(body.sourceConfig)
      ) {
        return { status: 400, body: { error: 'تنظیمات منبع معتبر نیست.' } };
      }
      add('source_config_json', JSON.stringify(body.sourceConfig));
    }
    if (body.isActive !== undefined) add('is_active', body.isActive ? 1 : 0);
    if (body.autoPublishNewProducts !== undefined) {
      add('auto_publish_new_products', body.autoPublishNewProducts ? 1 : 0);
    }
    if (body.syncIntervalMinutes !== undefined) {
      const val = Number(body.syncIntervalMinutes);
      if (!Number.isInteger(val) || val < 15 || val > 1440) {
        return { status: 400, body: { error: 'فاصله همگام‌سازی باید بین ۱۵ تا ۱۴۴۰ دقیقه باشد.' } };
      }
      add('sync_interval_minutes', val);
    }
    if (body.priceFactor !== undefined) {
      const factor = Number(body.priceFactor);
      if (!Number.isFinite(factor) || factor <= 0 || factor > 1000) {
        return { status: 400, body: { error: 'ضریب تبدیل قیمت معتبر نیست.' } };
      }
      add('price_factor', factor);
    }
    if (body.markupPercent !== undefined) {
      const pct = Number(body.markupPercent);
      if (!Number.isFinite(pct) || pct < -99 || pct > 1000) {
        return { status: 400, body: { error: 'درصد تعدیل قیمت باید بین ۹۹- تا ۱۰۰۰ باشد.' } };
      }
      add('markup_percent', pct);
    }
    if (body.markupFixed !== undefined) {
      const fixed = Number(body.markupFixed);
      if (!Number.isInteger(fixed) || fixed < 0 || fixed > 1_000_000_000) {
        return { status: 400, body: { error: 'مبلغ ثابت افزایش قیمت معتبر نیست.' } };
      }
      add('markup_fixed', fixed);
    }
    if (body.stockBuffer !== undefined) {
      const buf = Number(body.stockBuffer);
      if (!Number.isInteger(buf) || buf < 0 || buf > 100_000) {
        return { status: 400, body: { error: 'حاشیه اطمینان موجودی معتبر نیست.' } };
      }
      add('stock_buffer', buf);
    }
    if (body.fallbackStockQuantity !== undefined) {
      const fb = Number(body.fallbackStockQuantity);
      if (!Number.isInteger(fb) || fb < 1 || fb > 100) {
        return { status: 400, body: { error: 'موجودی محافظه‌کارانه باید بین ۱ تا ۱۰۰ باشد.' } };
      }
      add('fallback_stock_quantity', fb);
    }

    if (!updates.length) {
      return { status: 400, body: { error: 'هیچ تغییری برای ذخیره ارسال نشده است.' } };
    }

    const timestamp = new Date().toISOString();
    updates.push('updated_at = ?');
    values.push(timestamp);
    values.push(options.supplierId);
    db.prepare('UPDATE suppliers SET ' + updates.join(', ') + ' WHERE id = ?').run(...values);

    const updated = db
      .prepare('SELECT * FROM suppliers WHERE id = ?')
      .get(options.supplierId) as unknown as SupplierRow;
    writeSupplierAudit(
      options.actor,
      'update',
      options.supplierId,
      'ویرایش تنظیمات تأمین‌کننده «' + updated.name + '»'
    );
    return { status: 200, body: { supplier: mapSupplier(updated) } };
  } catch (error) {
    if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return { status: 409, body: { error: 'این آدرس قبلاً ثبت شده است.' } };
    }
    return {
      status: 400,
      body: {
        error: error instanceof Error ? error.message : 'ویرایش تأمین‌کننده ناموفق بود.',
      },
    };
  }
}

export function deleteAdminSupplier(options: {
  actor: UserProfile;
  supplierId: number;
}): ServiceJsonResult<{ ok?: boolean; message?: string; error?: string }> {
  if (!Number.isInteger(options.supplierId) || options.supplierId <= 0) {
    return { status: 400, body: { error: 'شناسه تأمین‌کننده معتبر نیست.' } };
  }

  const { db } = getServerContext();
  initializeSupplierSchema(db);
  const existing = db.prepare('SELECT name FROM suppliers WHERE id = ?').get(options.supplierId) as
    { name: string } | undefined;
  if (!existing) {
    return { status: 404, body: { error: 'تأمین‌کننده پیدا نشد.' } };
  }

  db.prepare('DELETE FROM suppliers WHERE id = ?').run(options.supplierId);
  writeSupplierAudit(
    options.actor,
    'delete',
    options.supplierId,
    'حذف تأمین‌کننده «' + existing.name + '»'
  );
  return {
    status: 200,
    body: {
      ok: true,
      message: 'تأمین‌کننده حذف شد؛ محصولات کاتالوگ اصلی فروشگاه باقی می‌مانند.',
    },
  };
}

export async function syncAdminSupplier(options: {
  actor: UserProfile;
  supplierId: number;
}): Promise<ServiceJsonResult<{ result?: SyncResult; error?: string }>> {
  if (!Number.isInteger(options.supplierId) || options.supplierId <= 0) {
    return { status: 400, body: { error: 'شناسه تأمین‌کننده معتبر نیست.' } };
  }

  const { db, productRepo, taxonomyRepo } = getServerContext();
  try {
    const result = await runSupplierSync(db, options.supplierId, productRepo, taxonomyRepo);
    writeSupplierAudit(
      options.actor,
      'sync',
      options.supplierId,
      'همگام‌سازی دستی تأمین‌کننده ' +
        options.supplierId +
        '؛ ' +
        result.discoveredCount +
        ' کالا شناسایی شد'
    );
    return { status: 200, body: { result } };
  } catch (error) {
    const status = error instanceof SupplierSyncError ? error.status : 502;
    return {
      status,
      body: {
        error:
          error instanceof Error ? error.message : 'همگام‌سازی ناموفق بود؛ داده‌های قبلی حفظ شدند.',
      },
    };
  }
}

export function listAdminSupplierProducts(options: {
  supplierId: number;
  searchParams: URLSearchParams;
}): ServiceJsonResult<{
  products?: SupplierCatalogProduct[];
  page?: number;
  pageSize?: number;
  total?: number;
  totalPages?: number;
  error?: string;
}> {
  if (!Number.isInteger(options.supplierId) || options.supplierId <= 0) {
    return { status: 400, body: { error: 'شناسه تأمین‌کننده معتبر نیست.' } };
  }

  const { db } = getServerContext();
  initializeSupplierSchema(db);
  const rawStatus = options.searchParams.get('status') || '';
  const status = ['pending', 'linked', 'ignored'].includes(rawStatus) ? rawStatus : '';
  const page = integer(options.searchParams.get('page'), 1, 1, 100_000);
  const pageSize = integer(options.searchParams.get('pageSize'), 30, 1, 100);
  const where = status ? 'WHERE supplier_id = ? AND status = ?' : 'WHERE supplier_id = ?';
  const params = status ? [options.supplierId, status] : [options.supplierId];

  const total = (
    db.prepare('SELECT COUNT(*) AS count FROM supplier_products ' + where).get(...params) as {
      count: number;
    }
  ).count;

  const rows = db
    .prepare(
      'SELECT * FROM supplier_products ' +
        where +
        " ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'linked' THEN 1 ELSE 2 END, last_seen_at DESC LIMIT ? OFFSET ?"
    )
    .all(...params, pageSize, (page - 1) * pageSize) as unknown as SupplierProductRow[];

  return {
    status: 200,
    body: {
      products: rows.map(mapSupplierProduct),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function bulkReviewAdminSupplierProducts(options: {
  actor: UserProfile;
  supplierId: number;
  body: unknown;
}): Promise<
  ServiceJsonResult<{
    total?: number;
    succeeded?: number;
    failed?: number;
    errors?: Array<{ id: number; error: string }>;
    error?: string;
  }>
> {
  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const action = body.action;
  if (
    !Number.isInteger(options.supplierId) ||
    options.supplierId <= 0 ||
    (action !== 'create' && action !== 'ignore')
  ) {
    return { status: 400, body: { error: 'درخواست عملیات گروهی معتبر نیست.' } };
  }

  const { db, productRepo, taxonomyRepo } = getServerContext();
  initializeSupplierSchema(db);

  const supplier = db
    .prepare('SELECT id FROM suppliers WHERE id = ? LIMIT 1')
    .get(options.supplierId) as { id: number } | undefined;
  if (!supplier) {
    return { status: 404, body: { error: 'تأمین‌کننده پیدا نشد.' } };
  }

  const pending = db
    .prepare(
      "SELECT id FROM supplier_products WHERE supplier_id = ? AND status = 'pending' ORDER BY id"
    )
    .all(options.supplierId) as Array<{ id: number }>;

  if (!pending.length) {
    return { status: 200, body: { total: 0, succeeded: 0, failed: 0, errors: [] } };
  }

  if (action === 'ignore') {
    const result = db
      .prepare(
        "UPDATE supplier_products SET status = 'ignored', product_id = NULL, updated_at = ? WHERE supplier_id = ? AND status = 'pending'"
      )
      .run(new Date().toISOString(), options.supplierId);
    writeSupplierAudit(
      options.actor,
      'bulk_review',
      options.supplierId,
      'نادیده‌گرفتن گروهی محصولات تأمین‌کننده'
    );
    return {
      status: 200,
      body: { total: pending.length, succeeded: Number(result.changes), failed: 0, errors: [] },
    };
  }

  let succeeded = 0;
  const errors: Array<{ id: number; error: string }> = [];
  for (const item of pending) {
    try {
      await reviewSupplierProduct(db, item.id, 'create', {}, productRepo, taxonomyRepo);
      succeeded += 1;
    } catch (error) {
      errors.push({
        id: item.id,
        error: error instanceof Error ? error.message : 'واردسازی محصول ناموفق بود.',
      });
    }
  }

  writeSupplierAudit(
    options.actor,
    'bulk_review',
    options.supplierId,
    'پذیرش گروهی محصولات تأمین‌کننده'
  );
  return {
    status: 200,
    body: { total: pending.length, succeeded, failed: errors.length, errors },
  };
}

export async function reviewSingleAdminSupplierProduct(options: {
  actor: UserProfile;
  supplierProductId: number;
  body: unknown;
}): Promise<
  ServiceJsonResult<{
    result?: { product?: Product; supplierProductId: number };
    error?: string;
  }>
> {
  if (!Number.isInteger(options.supplierProductId) || options.supplierProductId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول تأمین‌کننده معتبر نیست.' } };
  }

  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const action = body.action;
  if (action !== 'create' && action !== 'link' && action !== 'ignore') {
    return { status: 400, body: { error: 'عملیات درخواستی معتبر نیست.' } };
  }

  const { db, productRepo, taxonomyRepo } = getServerContext();
  try {
    const result = await reviewSupplierProduct(
      db,
      options.supplierProductId,
      action,
      {
        productId: body.productId !== undefined ? Number(body.productId) : undefined,
        title: typeof body.title === 'string' ? body.title : undefined,
        description: typeof body.description === 'string' ? body.description : undefined,
      },
      productRepo,
      taxonomyRepo
    );
    writeSupplierAudit(
      options.actor,
      'review',
      options.supplierProductId,
      'بررسی محصول تأمین‌کننده: ' + action
    );
    return { status: 200, body: { result } };
  } catch (error) {
    return {
      status: 400,
      body: {
        error: error instanceof Error ? error.message : 'عملیات روی محصول ناموفق بود.',
      },
    };
  }
}

export function listAdminSupplierRuns(
  supplierId: number
): ServiceJsonResult<{ runs?: SupplierSyncRun[]; error?: string }> {
  if (!Number.isInteger(supplierId) || supplierId <= 0) {
    return { status: 400, body: { error: 'شناسه تأمین‌کننده معتبر نیست.' } };
  }

  const { db } = getServerContext();
  initializeSupplierSchema(db);
  const runs = db
    .prepare(
      'SELECT * FROM supplier_sync_runs WHERE supplier_id = ? ORDER BY started_at DESC LIMIT 20'
    )
    .all(supplierId) as unknown as SupplierSyncRun[];
  return { status: 200, body: { runs } };
}

export function exportAdminSupplierProductsCsv(
  supplierId: number
): ServiceJsonResult<{ csv?: string; error?: string }> {
  if (!Number.isInteger(supplierId) || supplierId <= 0) {
    return { status: 400, body: { error: 'شناسه تأمین‌کننده معتبر نیست.' } };
  }

  const { db } = getServerContext();
  initializeSupplierSchema(db);
  const rows = db
    .prepare(
      'SELECT * FROM supplier_products WHERE supplier_id = ? ORDER BY title COLLATE NOCASE ASC'
    )
    .all(supplierId) as unknown as SupplierProductRow[];

  const headers = [
    'external_id',
    'source_url',
    'title',
    'description',
    'supplier_price',
    'stock_quantity',
    'is_in_stock',
    'thumbnail_url',
    'status',
    'product_id',
    'last_seen_at',
  ];
  const lines = [headers.map(csvCell).join(',')];

  for (const row of rows) {
    lines.push(
      [
        row.external_id,
        row.source_url,
        row.title,
        row.description,
        row.supplier_price ?? '',
        row.stock_quantity ?? '',
        row.is_in_stock === null ? '' : row.is_in_stock === 1 ? 'true' : 'false',
        row.thumbnail_url,
        row.status,
        row.product_id ?? '',
        row.last_seen_at,
      ]
        .map(csvCell)
        .join(',')
    );
  }

  return { status: 200, body: { csv: '\uFEFF' + lines.join('\r\n') } };
}
