import type { DatabaseSync } from 'node:sqlite';
import { Router } from '../next/mini-router';
import type { AuthenticatedRequest } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/auth.middleware';
import type { SqliteProductRepository } from '../repositories/product.repository';
import type { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import type { SqliteAuditRepository } from '../repositories/audit.repository';
import { initializeSupplierSchema } from '../db/supplier-schema';
import { assertSafeExternalUrl } from '../services/supplier-fetchers';
import {
  calculateSupplierAvailableStock,
  calculateSupplierSalePrice,
  reviewSupplierProduct,
  runSupplierSync,
} from '../services/supplier-sync';

interface SupplierRow {
  id: number;
  name: string;
  website_url: string;
  source_type: 'website' | 'telegram_public' | 'manual';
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
) {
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

function mapSupplierProduct(row: SupplierProductRow) {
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
  const number = Number(value);
  if (!Number.isInteger(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function numeric(value: unknown, fallback: number, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function writeAudit(
  auditRepo: SqliteAuditRepository | undefined,
  req: AuthenticatedRequest,
  action: string,
  entityId: number | string,
  summary: string
): void {
  if (!auditRepo || !req.user) return;
  auditRepo.record({
    actorId: req.user.id,
    actorName: req.user.fullName || req.user.username,
    actorUsername: req.user.username,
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

export function createSuppliersRouter(
  db: DatabaseSync,
  productRepo: SqliteProductRepository,
  taxonomyRepo: SqliteTaxonomyRepository,
  auditRepo?: SqliteAuditRepository
) {
  initializeSupplierSchema(db);
  const router = Router();
  router.use(requireRole(['admin']));

  router.get('/', (_req, res) => {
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

    res.json({
      suppliers: rows.map((row) =>
        mapSupplier(row, {
          products: row.product_count,
          pending: row.pending_count,
          runs: row.run_count,
        })
      ),
    });
  });

  router.post('/seed-defaults', (req: AuthenticatedRequest, res) => {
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

    writeAudit(auditRepo, req, 'seed', 'defaults', 'افزودن منابع تأمین‌کننده اولیه');
    const suppliers = db
      .prepare('SELECT * FROM suppliers ORDER BY id ASC')
      .all() as unknown as SupplierRow[];

    res.json({
      success: true,
      added,
      suppliers: suppliers.map((row) => mapSupplier(row)),
    });
  });

  router.post('/', async (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 150) : '';
    const websiteUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : '';
    const sourceType = ['website', 'telegram_public', 'manual'].includes(body.sourceType)
      ? (body.sourceType as SupplierRow['source_type'])
      : 'website';

    if (!name || !websiteUrl) {
      res.status(400).json({ error: 'نام و آدرس منبع الزامی هستند.' });
      return;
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
      writeAudit(auditRepo, req, 'create', id, 'ثبت تأمین‌کننده «' + name + '»');
      const created = db
        .prepare('SELECT * FROM suppliers WHERE id = ?')
        .get(id) as unknown as SupplierRow;
      res.status(201).json({ supplier: mapSupplier(created) });
    } catch (error) {
      if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(409).json({ error: 'این آدرس قبلاً به‌عنوان تأمین‌کننده ثبت شده است.' });
        return;
      }
      res.status(400).json({
        error: error instanceof Error ? error.message : 'ثبت تأمین‌کننده ناموفق بود.',
      });
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه تأمین‌کننده معتبر نیست.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id) as unknown as
      SupplierRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'تأمین‌کننده پیدا نشد.' });
      return;
    }

    const body = req.body || {};
    const updates: string[] = [];
    const values: Array<string | number | null> = [];
    const add = (column: string, value: string | number | null) => {
      updates.push(column + ' = ?');
      values.push(value);
    };

    try {
      if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name) {
          res.status(400).json({ error: 'نام تأمین‌کننده نمی‌تواند خالی باشد.' });
          return;
        }
        add('name', name.slice(0, 150));
      }
      if (body.websiteUrl !== undefined) {
        const safeUrl = await assertSafeExternalUrl(String(body.websiteUrl));
        add('website_url', safeUrl.toString());
      }
      if (body.sourceType !== undefined) {
        if (!['website', 'telegram_public', 'manual'].includes(body.sourceType)) {
          res.status(400).json({ error: 'نوع منبع معتبر نیست.' });
          return;
        }
        add('source_type', body.sourceType);
      }
      if (body.sourceConfig !== undefined) {
        if (
          !body.sourceConfig ||
          typeof body.sourceConfig !== 'object' ||
          Array.isArray(body.sourceConfig)
        ) {
          res.status(400).json({ error: 'تنظیمات منبع معتبر نیست.' });
          return;
        }
        add('source_config_json', JSON.stringify(body.sourceConfig));
      }
      if (body.isActive !== undefined) add('is_active', body.isActive ? 1 : 0);
      if (body.autoPublishNewProducts !== undefined) {
        add('auto_publish_new_products', body.autoPublishNewProducts ? 1 : 0);
      }
      if (body.syncIntervalMinutes !== undefined) {
        add('sync_interval_minutes', integer(body.syncIntervalMinutes, 120, 15, 1440));
      }
      if (body.priceFactor !== undefined) {
        const factor = Number(body.priceFactor);
        if (!Number.isFinite(factor) || factor <= 0 || factor > 1000) {
          res.status(400).json({ error: 'ضریب تبدیل قیمت معتبر نیست.' });
          return;
        }
        add('price_factor', factor);
      }
      if (body.markupPercent !== undefined) {
        add('markup_percent', numeric(body.markupPercent, 10, -99, 1000));
      }
      if (body.markupFixed !== undefined) {
        add('markup_fixed', integer(body.markupFixed, 0, 0, 1_000_000_000));
      }
      if (body.stockBuffer !== undefined) {
        add('stock_buffer', integer(body.stockBuffer, 1, 0, 100_000));
      }
      if (body.fallbackStockQuantity !== undefined) {
        add('fallback_stock_quantity', integer(body.fallbackStockQuantity, 1, 1, 100));
      }

      if (!updates.length) {
        res.status(400).json({ error: 'هیچ تغییری برای ذخیره ارسال نشده است.' });
        return;
      }

      const timestamp = new Date().toISOString();
      updates.push('updated_at = ?');
      values.push(timestamp);
      values.push(id);
      db.prepare('UPDATE suppliers SET ' + updates.join(', ') + ' WHERE id = ?').run(...values);

      const updated = db
        .prepare('SELECT * FROM suppliers WHERE id = ?')
        .get(id) as unknown as SupplierRow;
      writeAudit(auditRepo, req, 'update', id, 'ویرایش تنظیمات تأمین‌کننده «' + updated.name + '»');
      res.json({ supplier: mapSupplier(updated) });
    } catch (error) {
      if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(409).json({ error: 'این آدرس قبلاً ثبت شده است.' });
        return;
      }
      res.status(400).json({
        error: error instanceof Error ? error.message : 'ویرایش تأمین‌کننده ناموفق بود.',
      });
    }
  });

  router.delete('/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT name FROM suppliers WHERE id = ?').get(id) as
      { name: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'تأمین‌کننده پیدا نشد.' });
      return;
    }

    db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
    writeAudit(auditRepo, req, 'delete', id, 'حذف تأمین‌کننده «' + existing.name + '»');
    res.json({
      ok: true,
      message: 'تأمین‌کننده حذف شد؛ محصولات کاتالوگ اصلی فروشگاه باقی می‌مانند.',
    });
  });

  router.post('/:id/sync', async (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    try {
      const result = await runSupplierSync(db, id, productRepo, taxonomyRepo);
      writeAudit(
        auditRepo,
        req,
        'sync',
        id,
        'همگام‌سازی دستی تأمین‌کننده ' + id + '؛ ' + result.discoveredCount + ' کالا شناسایی شد'
      );
      res.json({ result });
    } catch (error) {
      res.status(502).json({
        error:
          error instanceof Error ? error.message : 'همگام‌سازی ناموفق بود؛ داده‌های قبلی حفظ شدند.',
      });
    }
  });

  router.get('/:id/products', (req, res) => {
    const supplierId = Number(req.params.id);
    const status = ['pending', 'linked', 'ignored'].includes(String(req.query.status))
      ? String(req.query.status)
      : '';
    const page = integer(req.query.page, 1, 1, 100_000);
    const pageSize = integer(req.query.pageSize, 30, 1, 100);
    const where = status ? 'WHERE supplier_id = ? AND status = ?' : 'WHERE supplier_id = ?';
    const params = status ? [supplierId, status] : [supplierId];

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

    res.json({
      products: rows.map(mapSupplierProduct),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  });

  router.post('/:id/products/bulk-review', async (req: AuthenticatedRequest, res) => {
    const supplierId = Number(req.params.id);
    const action = req.body?.action;
    if (!Number.isInteger(supplierId) || supplierId <= 0 || !['create', 'ignore'].includes(action)) {
      res.status(400).json({ error: 'درخواست عملیات گروهی معتبر نیست.' });
      return;
    }

    const pending = db.prepare(
      "SELECT id FROM supplier_products WHERE supplier_id = ? AND status = 'pending' ORDER BY id"
    ).all(supplierId) as Array<{ id: number }>;
    if (!pending.length) {
      res.json({ total: 0, succeeded: 0, failed: 0, errors: [] });
      return;
    }

    if (action === 'ignore') {
      const result = db.prepare(
        "UPDATE supplier_products SET status = 'ignored', product_id = NULL, updated_at = ? WHERE supplier_id = ? AND status = 'pending'"
      ).run(new Date().toISOString(), supplierId);
      writeAudit(auditRepo, req, 'bulk_review', supplierId, 'نادیده‌گرفتن گروهی محصولات تأمین‌کننده');
      res.json({ total: pending.length, succeeded: Number(result.changes), failed: 0, errors: [] });
      return;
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

    writeAudit(auditRepo, req, 'bulk_review', supplierId, 'پذیرش گروهی محصولات تأمین‌کننده');
    res.json({ total: pending.length, succeeded, failed: errors.length, errors });
  });

  router.post('/products/:productId/review', async (req: AuthenticatedRequest, res) => {
    const supplierProductId = Number(req.params.productId);
    const body = req.body || {};
    const action = body.action;

    if (!['create', 'link', 'ignore'].includes(action)) {
      res.status(400).json({ error: 'عملیات درخواستی معتبر نیست.' });
      return;
    }

    try {
      const result = await reviewSupplierProduct(
        db,
        supplierProductId,
        action,
        {
          productId: Number(body.productId),
          title: typeof body.title === 'string' ? body.title : undefined,
          description: typeof body.description === 'string' ? body.description : undefined,
        },
        productRepo,
        taxonomyRepo
      );
      writeAudit(auditRepo, req, 'review', supplierProductId, 'بررسی محصول تأمین‌کننده: ' + action);
      res.json({ result });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'عملیات روی محصول ناموفق بود.',
      });
    }
  });

  router.get('/:id/runs', (req, res) => {
    const supplierId = Number(req.params.id);
    const runs = db
      .prepare(
        'SELECT * FROM supplier_sync_runs WHERE supplier_id = ? ORDER BY started_at DESC LIMIT 20'
      )
      .all(supplierId);
    res.json({ runs });
  });

  router.get('/:id/export', (req, res) => {
    const supplierId = Number(req.params.id);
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

    res.json({ csv: '\uFEFF' + lines.join('\r\n') });
  });

  return router;
}
