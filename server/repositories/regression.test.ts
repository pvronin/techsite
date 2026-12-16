import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { initializeSchema } from '../db/sqlite';
import { seedInitialData } from '../db/seed';
import { SqliteUserRepository } from './user.repository';
import { SqliteProductRepository } from './product.repository';
import { getEffectivePrice } from '../../src/shared/catalog';

function createMemoryDatabase(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  return db;
}

test('only one first administrator can be created', () => {
  const db = createMemoryDatabase();
  const users = new SqliteUserRepository(db);

  const input = {
    username: 'first_admin_test',
    email: 'first-admin-test@example.com',
    fullName: 'First Admin Test',
    passwordHash: 'test-password-hash',
  };

  const first = users.createFirstAdmin(input);
  const second = users.createFirstAdmin({
    ...input,
    username: 'second_admin_test',
    email: 'second-admin-test@example.com',
  });

  assert.ok(first);
  assert.equal(first.role, 'admin');
  assert.equal(second, null);
  assert.equal(users.countAdmins(), 1);
  db.close();
});

test('production seed mode keeps configuration but does not insert demo users, products, or categories', () => {
  const db = createMemoryDatabase();
  seedInitialData(db, { includeDemoData: false });

  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get() as { total: number }).total;

  assert.equal(count('store_settings'), 1);
  assert.equal(count('users'), 0);
  assert.equal(count('products'), 0);
  assert.equal(count('categories'), 0);
  db.close();
});

test('storefront repository applies server-side pagination, stock filters, search, and price sorting', () => {
  const db = createMemoryDatabase();
  seedInitialData(db);
  const products = new SqliteProductRepository(db);
  const allActive = products.listAll(false);

  const firstPage = products.listPaginatedForStorefront({ page: 1, pageSize: 5 });
  const secondPage = products.listPaginatedForStorefront({ page: 2, pageSize: 5 });
  assert.equal(firstPage.total, allActive.length);
  assert.equal(firstPage.items.length, 5);
  assert.equal(secondPage.items.length, 5);
  assert.notDeepEqual(
    firstPage.items.map((item) => item.id),
    secondPage.items.map((item) => item.id)
  );

  const inStock = products.listPaginatedForStorefront({
    inStockOnly: true,
    page: 1,
    pageSize: 48,
  });
  assert.ok(inStock.items.every((item) => item.stock > 0));

  const target = allActive[0];
  const search = products.listPaginatedForStorefront({
    search: target.title,
    page: 1,
    pageSize: 12,
  });
  assert.ok(search.items.some((item) => item.id === target.id));

  const sorted = products.listPaginatedForStorefront({ sort: 'price_asc', pageSize: 48 });
  const prices = sorted.items.map(getEffectivePrice);
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b)
  );
  db.close();
});

test('findManyByIds returns only active products in requested order without duplicate rows', () => {
  const db = createMemoryDatabase();
  seedInitialData(db);
  const products = new SqliteProductRepository(db);
  const active = products.listAll(false);
  assert.ok(active.length >= 3);

  const [first, second, third] = active;
  const result = products.findManyByIds([third.id, first.id, third.id, -1, 0]);
  assert.deepEqual(
    result.map((product) => product.id),
    [third.id, first.id]
  );

  products.update(second.id, { isActive: false });
  assert.deepEqual(products.findManyByIds([second.id]), []);
  assert.deepEqual(
    products.findManyByIds([second.id], true).map((product) => product.id),
    [second.id]
  );
  db.close();
});

test('database initializes storefront, bookmark, order-item and campaign lookup indexes', () => {
  const db = createMemoryDatabase();
  const indexes = new Set(
    (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as Array<{
        name: string;
      }>
    ).map((row) => row.name)
  );

  for (const indexName of [
    'idx_products_storefront_featured',
    'idx_products_storefront_category',
    'idx_products_active_stock',
    'idx_products_spec_ram',
    'idx_products_spec_storage',
    'idx_products_spec_os',
    'idx_bookmarks_user_created',
    'idx_order_items_order',
    'idx_flash_campaign_items_product',
  ]) {
    assert.ok(indexes.has(indexName), `Missing index: ${indexName}`);
  }
  db.close();
});

test('FTS5 trigram search matches Persian titles, SKUs, short tokens and stays synced with triggers', () => {
  const db = createMemoryDatabase();
  seedInitialData(db);
  const products = new SqliteProductRepository(db);

  // Confirm JSON expression index is actually chosen by SQLite query planner
  const planRows = db
    .prepare(
      `EXPLAIN QUERY PLAN
       SELECT id FROM products
       WHERE is_active = 1 AND category = 'laptop'
         AND json_extract(specs_json, '$.ram') = '16GB'`
    )
    .all() as Array<{ detail: string }>;
  assert.ok(
    planRows.some((row) => row.detail.includes('idx_products_spec_ram')),
    `Expected idx_products_spec_ram in plan, got: ${JSON.stringify(planRows)}`
  );

  // Create a product with distinct Persian title, SKU, and short 2-char token 'M4'
  const created = products.create({
    sku: 'LAP-TST-M4-UNIQUE99',
    slug: 'test-laptop-m4-unique99',
    title: 'لپ‌تاپ آزمایشی فرابنفش نسل جدید',
    subtitle: 'مدل M4 با بدنه تیتانیوم',
    description: 'توضیح آزمایشی مخصوص تست FTS5',
    category: 'laptop',
    brand: 'Apple',
    price: 95000000,
    discountPrice: null,
    stock: 4,
    lowStockThreshold: 2,
    warehouseLocation: 'Z-99',
    images: ['/img/a.jpg', '/img/b.jpg'],
    specs: { ram: '16GB', storage: '1TB SSD' },
    isFeatured: false,
    isActive: true,
  });

  // >= 3-char Persian multi-word query via FTS5
  const persianMatch = products.listPaginatedForStorefront({ search: 'فرابنفش جدید' });
  assert.deepEqual(
    persianMatch.items.map((p) => p.id),
    [created.id]
  );

  // SKU match via FTS5
  const skuMatch = products.listPaginatedForAdmin({ search: 'UNIQUE99' });
  assert.deepEqual(
    skuMatch.items.map((p) => p.id),
    [created.id]
  );

  // < 3-char short token fallback ('M4')
  const shortTokenMatch = products.listPaginatedForStorefront({ search: 'M4' });
  assert.ok(shortTokenMatch.items.some((p) => p.id === created.id));

  // Update syncs FTS5 trigger
  products.update(created.id, { title: 'لپ‌تاپ بروزرسانی‌شده کیهانی' });
  assert.equal(products.listPaginatedForStorefront({ search: 'فرابنفش' }).items.length, 0);
  assert.deepEqual(
    products.listPaginatedForStorefront({ search: 'کیهانی' }).items.map((p) => p.id),
    [created.id]
  );

  // Delete removes from FTS5 via trigger
  products.delete(created.id);
  assert.equal(products.listPaginatedForStorefront({ search: 'کیهانی' }).items.length, 0);
  db.close();
});
