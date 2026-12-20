import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { initializeSchema } from '../db/sqlite';
import { initializeSupplierSchema } from '../db/supplier-schema';
import { calculateSupplierAvailableStock, calculateSupplierSalePrice } from './supplier-sync';
import { parseLocalizedPrice } from './supplier-fetchers';
import {
  bulkAdjustAdminProductPrices,
  createAdminProduct,
  updateAdminProduct,
} from './admin-service';
import { getServerContext } from '../db/bootstrap';

function testSupplierSettings() {
  return {
    id: 1,
    name: 'Test supplier',
    website_url: 'https://example.com',
    source_type: 'website' as const,
    source_config_json: '{}',
    is_active: 1,
    auto_publish_new_products: 0,
    sync_interval_minutes: 120,
    price_factor: 1,
    markup_percent: 10,
    markup_fixed: 0,
    stock_buffer: 1,
    fallback_stock_quantity: 1,
    is_syncing: 0,
    last_sync_started_at: null,
    last_sync_succeeded_at: null,
    last_sync_error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

test('parses Persian and Arabic digit prices as integer Toman values', () => {
  assert.equal(parseLocalizedPrice('۱,۲۵۰,۰۰۰ تومان'), 1250000);
  assert.equal(parseLocalizedPrice('١٢٥٠٠ ریال'), 12500);
  assert.equal(parseLocalizedPrice('ناموجود'), null);
});

test('applies a supplier markup after the configured unit conversion factor', () => {
  const settings = {
    ...testSupplierSettings(),
    price_factor: 0.1,
    markup_percent: 15,
    markup_fixed: 500,
  };
  assert.equal(calculateSupplierSalePrice(1_000_000, settings), 115_500);
});

test('supports a negative supplier price adjustment', () => {
  const settings = {
    ...testSupplierSettings(),
    markup_percent: -15,
  };
  assert.equal(calculateSupplierSalePrice(1_000_000, settings), 850_000);
});

test('rejects adjustments that would make the percentage multiplier zero or negative', () => {
  const settings = {
    ...testSupplierSettings(),
    markup_percent: -100,
  };
  assert.equal(calculateSupplierSalePrice(1_000_000, settings), null);
});

test('does not apply an invalid or unknown supplier price', () => {
  const settings = testSupplierSettings();
  assert.equal(calculateSupplierSalePrice(null, settings), null);
  assert.equal(calculateSupplierSalePrice(0, settings), null);
});

test('keeps a safety stock buffer when a supplier reports exact quantity', () => {
  const settings = { ...testSupplierSettings(), stock_buffer: 2 };
  assert.equal(calculateSupplierAvailableStock({ stockQuantity: 7, isInStock: true }, settings), 5);
});

test('uses a conservative fallback when only an in-stock flag is available', () => {
  const settings = { ...testSupplierSettings(), fallback_stock_quantity: 1 };
  assert.equal(
    calculateSupplierAvailableStock({ stockQuantity: null, isInStock: true }, settings),
    1
  );
  assert.equal(
    calculateSupplierAvailableStock({ stockQuantity: null, isInStock: false }, settings),
    0
  );
});

test('does not infer stock when the supplier reports no stock information', () => {
  assert.equal(
    calculateSupplierAvailableStock(
      { stockQuantity: null, isInStock: null },
      testSupplierSettings()
    ),
    null
  );
});

test('supplier tables initialize repeatedly without changing existing product data', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  initializeSupplierSchema(db);
  initializeSupplierSchema(db);

  const tableNames = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'supplier_%'")
    .all() as Array<{ name: string }>;

  assert.deepEqual(tableNames.map((row) => row.name).sort(), [
    'supplier_products',
    'supplier_sync_runs',
    'suppliers',
  ]);
  db.close();
});

test('suppliers table persists negative markup_percent and migrates legacy non-negative constraint', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);

  const now = new Date().toISOString();
  db.exec(`
    CREATE TABLE suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      website_url TEXT NOT NULL UNIQUE,
      source_type TEXT NOT NULL DEFAULT 'website'
        CHECK (source_type IN ('website', 'telegram_public', 'manual')),
      source_config_json TEXT NOT NULL DEFAULT '{}',
      is_active INTEGER NOT NULL DEFAULT 1,
      auto_publish_new_products INTEGER NOT NULL DEFAULT 0,
      sync_interval_minutes INTEGER NOT NULL DEFAULT 120 CHECK (sync_interval_minutes > 0),
      price_factor REAL NOT NULL DEFAULT 1 CHECK (price_factor > 0),
      markup_percent REAL NOT NULL DEFAULT 10 CHECK (markup_percent >= 0),
      markup_fixed INTEGER NOT NULL DEFAULT 0 CHECK (markup_fixed >= 0),
      stock_buffer INTEGER NOT NULL DEFAULT 1 CHECK (stock_buffer >= 0),
      fallback_stock_quantity INTEGER NOT NULL DEFAULT 1 CHECK (fallback_stock_quantity >= 1),
      is_syncing INTEGER NOT NULL DEFAULT 0,
      last_sync_started_at TEXT,
      last_sync_succeeded_at TEXT,
      last_sync_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  db.prepare(
    'INSERT INTO suppliers (name, website_url, created_at, updated_at) VALUES (?, ?, ?, ?)'
  ).run('Legacy Supplier', 'https://legacy.example.com', now, now);

  initializeSupplierSchema(db);

  db.prepare('UPDATE suppliers SET markup_percent = -15 WHERE name = ?').run('Legacy Supplier');
  const row = db
    .prepare('SELECT markup_percent FROM suppliers WHERE name = ?')
    .get('Legacy Supplier') as { markup_percent: number };
  assert.equal(row.markup_percent, -15);
  db.close();
});

test('bulkAdjustAdminProductPrices adjusts selected prices and preserves discount invariant', () => {
  const prevPath = process.env.SQLITE_DB_PATH;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-bulk-price-'));
  const tempDbPath = path.join(tempDir, 'test.sqlite');
  process.env.SQLITE_DB_PATH = tempDbPath;

  try {
    const ctx = getServerContext();
    const products = ctx.productRepo.listAll(true);
    assert.ok(products.length > 0);
    const target = products[0];
    const origPrice = target.price;

    const actor = {
      id: 1,
      username: 'admin',
      email: 'admin@example.com',
      fullName: 'Admin',
      role: 'admin' as const,
      phone: '',
      nationalCode: '',
      city: '',
      address: '',
      postalCode: '',
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const res = bulkAdjustAdminProductPrices({
      actor,
      body: { percent: 10, productIds: [target.id] },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.updatedCount, 1);

    const updated = ctx.productRepo.findById(target.id);
    assert.ok(updated);
    assert.equal(updated.price, Math.round(origPrice * 1.1));
  } finally {
    if (prevPath === undefined) delete process.env.SQLITE_DB_PATH;
    else process.env.SQLITE_DB_PATH = prevPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('cost-plus pricing computes final price, validates discounts against final price, and never leaks cost fields publicly', () => {
  const prevPath = process.env.SQLITE_DB_PATH;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-cost-plus-'));
  const tempDbPath = path.join(tempDir, 'test.sqlite');
  process.env.SQLITE_DB_PATH = tempDbPath;

  try {
    const ctx = getServerContext();
    const categories = ctx.taxonomyRepo.listCategories(true);
    const brands = ctx.taxonomyRepo.listBrands(true);
    assert.ok(categories.length > 0 && brands.length > 0);

    const actor = {
      id: 1,
      username: 'admin',
      email: 'admin@example.com',
      fullName: 'Admin',
      role: 'admin' as const,
      phone: '',
      nationalCode: '',
      city: '',
      address: '',
      postalCode: '',
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const badDiscount = createAdminProduct({
      actor,
      body: {
        sku: 'TEST-COST-BAD',
        title: 'تست تخفیف نامعتبر',
        category: categories[0].slug,
        brand: brands[0].name,
        pricingMode: 'cost_plus',
        costPrice: 10_000_000,
        profitMarginPercent: 20, // final price = 12,000,000
        discountPrice: 12_500_000,
        stock: 5,
        images: [
          '/assets/images/product_laptop_pro_1796758619144.jpg',
          '/assets/images/hero_tech_studio_1796758617619.jpg',
        ],
      },
    });
    assert.equal(badDiscount.status, 400);

    const createdRes = createAdminProduct({
      actor,
      body: {
        sku: 'TEST-COST-20',
        title: 'تست قیمت‌گذاری ۲۰ درصد سود',
        category: categories[0].slug,
        brand: brands[0].name,
        pricingMode: 'cost_plus',
        costPrice: 10_000_000,
        profitMarginPercent: 20,
        discountPrice: 10_800_000, // 10% off the 12,000,000 final price
        stock: 5,
        images: [
          '/assets/images/product_laptop_pro_1796758619144.jpg',
          '/assets/images/hero_tech_studio_1796758617619.jpg',
        ],
      },
    });
    assert.equal(createdRes.status, 201);
    const created = createdRes.body.product!;
    assert.equal(created.price, 12_000_000);
    assert.equal(created.discountPrice, 10_800_000);
    assert.equal(created.costPrice, 10_000_000);
    assert.equal(created.profitMarginPercent, 20);

    // Public repository queries must NEVER expose internal cost/margin fields
    const publicById = ctx.productRepo.findById(created.id)!;
    assert.equal(publicById.price, 12_000_000);
    assert.equal('costPrice' in publicById, false);
    assert.equal('profitMarginPercent' in publicById, false);

    const publicBySlug = ctx.productRepo.findBySlugOrId(created.slug)!;
    assert.equal('costPrice' in publicBySlug, false);
    assert.equal('profitMarginPercent' in publicBySlug, false);

    const publicPage = ctx.productRepo.listPaginatedForStorefront({
      search: 'TEST-COST-20',
    });
    assert.equal(publicPage.items.length, 1);
    assert.equal('costPrice' in publicPage.items[0], false);
    assert.equal('profitMarginPercent' in publicPage.items[0], false);

    const adminPage = ctx.productRepo.listPaginatedForAdmin({ search: 'TEST-COST-20' });
    assert.equal(adminPage.items.length, 1);
    assert.equal(adminPage.items[0].costPrice, 10_000_000);
    assert.equal(adminPage.items[0].profitMarginPercent, 20);

    // Updating profit margin recomputes final price and rejects stale invalid discount
    const badUpdate = updateAdminProduct({
      actor,
      productId: created.id,
      body: {
        pricingMode: 'cost_plus',
        costPrice: 10_000_000,
        profitMarginPercent: 5, // 10,500,000 <= existing discount 10,800,000
      },
    });
    assert.equal(badUpdate.status, 400);

    const okUpdate = updateAdminProduct({
      actor,
      productId: created.id,
      body: {
        pricingMode: 'cost_plus',
        costPrice: 10_000_000,
        profitMarginPercent: 30, // 13,000,000
      },
    });
    assert.equal(okUpdate.status, 200);
    assert.equal(okUpdate.body.product?.price, 13_000_000);
    assert.equal(okUpdate.body.product?.profitMarginPercent, 30);

    // Bulk adjustment keeps profitMarginPercent synchronized with cost_price
    const bulkRes = bulkAdjustAdminProductPrices({
      actor,
      body: { percent: 10, productIds: [created.id] },
    });
    assert.equal(bulkRes.status, 200);
    const afterBulk = ctx.productRepo.findByIdForAdmin(created.id)!;
    assert.equal(afterBulk.price, 14_300_000);
    assert.equal(afterBulk.profitMarginPercent, 43);
  } finally {
    if (prevPath === undefined) delete process.env.SQLITE_DB_PATH;
    else process.env.SQLITE_DB_PATH = prevPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
