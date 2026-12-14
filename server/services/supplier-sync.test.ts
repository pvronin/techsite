import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { initializeSchema } from '../db/sqlite';
import { initializeSupplierSchema } from '../db/supplier-schema';
import { calculateSupplierAvailableStock, calculateSupplierSalePrice } from './supplier-sync';
import { parseLocalizedPrice } from './supplier-fetchers';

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
