import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ENV } from '../config/env';
import { initializeTelegramSchema } from './telegram-schema';

const globalForDb = globalThis as typeof globalThis & {
  __avatechSqliteDb?: DatabaseSync;
  __avatechSqlitePath?: string;
};

export function getDatabase(): DatabaseSync {
  if (globalForDb.__avatechSqliteDb && globalForDb.__avatechSqlitePath === ENV.SQLITE_DB_PATH) {
    return globalForDb.__avatechSqliteDb;
  }

  const dir = path.dirname(ENV.SQLITE_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(ENV.SQLITE_DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA temp_store = MEMORY;');
  db.exec('PRAGMA cache_size = -16000;');
  db.exec('PRAGMA mmap_size = 268435456;');
  db.exec('PRAGMA wal_autocheckpoint = 1000;');
  db.exec('PRAGMA foreign_keys = ON;');

  initializeSchema(db);
  globalForDb.__avatechSqliteDb = db;
  globalForDb.__avatechSqlitePath = ENV.SQLITE_DB_PATH;
  return db;
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{
    name: string;
  }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      national_code TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      postal_code TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'warehouse_keeper', 'admin')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      sku_prefix TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      sku_code TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS spec_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      spec_type TEXT NOT NULL CHECK (spec_type IN ('processor', 'ram', 'storage', 'display', 'gpu')),
      value TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE (spec_type, value)
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      brand TEXT NOT NULL,
      price INTEGER NOT NULL,
      discount_price INTEGER,
      cost_price INTEGER,
      profit_margin_percent REAL,
      stock INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER NOT NULL DEFAULT 5,
      warehouse_location TEXT NOT NULL DEFAULT 'A-01',
      image_url TEXT NOT NULL,
      images_json TEXT NOT NULL DEFAULT '[]',
      specs_json TEXT NOT NULL DEFAULT '{}',
      rating_avg REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      rating REAL NOT NULL CHECK (rating >= 0 AND rating <= 5),
      title TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      pros_json TEXT NOT NULL DEFAULT '[]',
      cons_json TEXT NOT NULL DEFAULT '[]',
      is_approved INTEGER NOT NULL DEFAULT 0,
      moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (product_id, user_id),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
      discount_value INTEGER NOT NULL,
      min_order_amount INTEGER NOT NULL DEFAULT 0,
      max_discount_amount INTEGER,
      usage_limit INTEGER,
      per_user_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupon_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coupon_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'online' CHECK (payment_method IN ('online', 'cod', 'in_person')),
      delivery_method TEXT NOT NULL DEFAULT 'delivery' CHECK (delivery_method IN ('delivery', 'in_person')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'packed', 'shipped', 'delivered', 'cancelled')),
      tracking_code TEXT,
      coupon_code TEXT,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      shipping_cost INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_title TEXT NOT NULL,
      product_sku TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS inventory_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      actor_id INTEGER NOT NULL,
      previous_stock INTEGER NOT NULL,
      new_stock INTEGER NOT NULL,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered')),
      admin_reply TEXT,
      replied_by_id INTEGER,
      replied_by_name TEXT,
      replied_at TEXT,
      user_has_unread_reply INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (replied_by_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      postal_code TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS stock_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'notified')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      notified_at TEXT,
      UNIQUE (user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS flash_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS flash_campaign_items (
      campaign_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      flash_price INTEGER NOT NULL CHECK (flash_price > 0),
      PRIMARY KEY (campaign_id, product_id),
      FOREIGN KEY (campaign_id) REFERENCES flash_campaigns(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS hero_banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      kicker TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT '',
      cta_path TEXT NOT NULL DEFAULT '/shop',
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER NOT NULL,
      actor_name TEXT NOT NULL,
      actor_username TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS return_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_number TEXT NOT NULL UNIQUE,
      order_id INTEGER NOT NULL,
      order_item_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price INTEGER NOT NULL,
      request_type TEXT NOT NULL CHECK (request_type IN ('return', 'warranty')),
      reason_category TEXT NOT NULL CHECK (reason_category IN ('defective', 'wrong_item', 'damaged_in_transit', 'not_as_described', 'warranty_claim', 'other')),
      preferred_resolution TEXT NOT NULL CHECK (preferred_resolution IN ('refund', 'replacement', 'repair')),
      issue_description TEXT NOT NULL,
      serial_number TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'approved_pickup', 'received_inspecting', 'warranty_repairing', 'refunded', 'resolved', 'rejected', 'cancelled')),
      warranty_status TEXT NOT NULL DEFAULT 'eligible' CHECK (warranty_status IN ('eligible', 'inspecting', 'covered', 'out_of_warranty')),
      inspection_notes TEXT NOT NULL DEFAULT '',
      refund_amount INTEGER NOT NULL DEFAULT 0,
      is_restocked INTEGER NOT NULL DEFAULT 0,
      restocked_at TEXT,
      refund_status TEXT NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'pending_payout', 'completed', 'failed')),
      refund_reference TEXT NOT NULL DEFAULT '',
      refunded_at TEXT,
      timeline_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
    CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand);
    CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
    CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_moderation_rating ON reviews(moderation_status, rating, created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_inventory_logs_product ON inventory_logs(product_id);
    CREATE INDEX IF NOT EXISTS idx_inventory_logs_created ON inventory_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_user_addresses_user ON user_addresses(user_id);
    CREATE INDEX IF NOT EXISTS idx_stock_alerts_product ON stock_alerts(product_id, status);
    CREATE INDEX IF NOT EXISTS idx_flash_campaigns_window ON flash_campaigns(is_active, starts_at, ends_at);
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_lookup ON coupon_redemptions(coupon_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_support_messages_user ON support_messages(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_support_messages_status_updated ON support_messages(status, updated_at);
    CREATE INDEX IF NOT EXISTS idx_hero_banners_active_order ON hero_banners(is_active, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_products_storefront_featured ON products(is_active, is_featured DESC, rating_avg DESC, created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_products_storefront_category ON products(is_active, category, is_featured DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_products_active_stock ON products(is_active, stock);
    CREATE INDEX IF NOT EXISTS idx_bookmarks_user_created ON bookmarks(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id, id);
    CREATE INDEX IF NOT EXISTS idx_flash_campaign_items_product ON flash_campaign_items(product_id, campaign_id);
    CREATE INDEX IF NOT EXISTS idx_return_requests_user ON return_requests(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_return_requests_order_item ON return_requests(order_item_id, status);
    CREATE INDEX IF NOT EXISTS idx_return_requests_status ON return_requests(status, created_at DESC);

    CREATE TABLE IF NOT EXISTS rate_limit_buckets (
      key TEXT PRIMARY KEY,
      timestamps_json TEXT NOT NULL DEFAULT '[]',
      expires_at_ms INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_backoff_buckets (
      key TEXT PRIMARY KEY,
      failures INTEGER NOT NULL DEFAULT 0,
      window_start_ms INTEGER NOT NULL,
      blocked_until_ms INTEGER NOT NULL,
      expires_at_ms INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_exp ON rate_limit_buckets(expires_at_ms);
    CREATE INDEX IF NOT EXISTS idx_account_backoff_buckets_exp ON account_backoff_buckets(expires_at_ms);
  `);

  // Safe migrations for existing databases
  ensureColumn(db, 'users', 'phone', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'national_code', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'city', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'address', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'users', 'postal_code', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'products', 'images_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'products', 'cost_price', 'INTEGER');
  ensureColumn(db, 'products', 'profit_margin_percent', 'REAL');
  ensureColumn(db, 'coupons', 'per_user_limit', 'INTEGER');
  ensureColumn(db, 'orders', 'coupon_code', 'TEXT');
  ensureColumn(db, 'orders', 'discount_amount', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'orders', 'delivery_method', "TEXT NOT NULL DEFAULT 'delivery'");
  ensureColumn(db, 'orders', 'shipping_cost', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'orders', 'customer_national_code', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'return_requests', 'is_restocked', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'return_requests', 'restocked_at', 'TEXT');
  ensureColumn(db, 'return_requests', 'refund_status', "TEXT NOT NULL DEFAULT 'none'");
  ensureColumn(db, 'return_requests', 'refund_reference', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'return_requests', 'refunded_at', 'TEXT');

  const reviewCols = db.prepare('PRAGMA table_info(reviews)').all() as unknown as Array<{
    name: string;
  }>;
  if (!reviewCols.some((c) => c.name === 'moderation_status')) {
    db.exec(
      "ALTER TABLE reviews ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected'));"
    );
    db.exec(
      "UPDATE reviews SET moderation_status = CASE WHEN is_approved = 1 THEN 'approved' ELSE 'rejected' END;"
    );
  }

  // Normalize legacy asset URLs in pre-existing databases after deduplication to /assets/images/
  db.exec(`
    UPDATE products
    SET image_url = REPLACE(image_url, '/src/assets/images/', '/assets/images/'),
        images_json = REPLACE(images_json, '/src/assets/images/', '/assets/images/')
    WHERE image_url LIKE '%/src/assets/images/%' OR images_json LIKE '%/src/assets/images/%';

    UPDATE hero_banners
    SET image_url = REPLACE(image_url, '/src/assets/images/', '/assets/images/')
    WHERE image_url LIKE '%/src/assets/images/%';

    UPDATE products
    SET specs_json = json_set(
      specs_json,
      '$.os',
      CASE
        WHEN LOWER(brand) = 'apple' AND LOWER(slug) LIKE '%ipad%' THEN 'iPadOS 18'
        WHEN LOWER(brand) = 'apple' THEN 'iOS 18'
        ELSE 'Android 15'
      END
    )
    WHERE category = 'mobile'
      AND (json_extract(specs_json, '$.os') IS NULL OR TRIM(json_extract(specs_json, '$.os')) = '');

    CREATE INDEX IF NOT EXISTS idx_products_spec_ram
      ON products(is_active, category, json_extract(specs_json, '$.ram'));
    CREATE INDEX IF NOT EXISTS idx_products_spec_storage
      ON products(is_active, category, json_extract(specs_json, '$.storage'));
    CREATE INDEX IF NOT EXISTS idx_products_spec_os
      ON products(is_active, category, json_extract(specs_json, '$.os'));

    CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
      title,
      subtitle,
      brand,
      sku,
      category,
      description,
      specs_json,
      warehouse_location,
      content='products',
      content_rowid='id',
      tokenize='trigram'
    );

    CREATE TRIGGER IF NOT EXISTS trg_products_fts_insert AFTER INSERT ON products BEGIN
      INSERT INTO products_fts(rowid, title, subtitle, brand, sku, category, description, specs_json, warehouse_location)
      VALUES (new.id, new.title, new.subtitle, new.brand, new.sku, new.category, new.description, new.specs_json, new.warehouse_location);
    END;

    CREATE TRIGGER IF NOT EXISTS trg_products_fts_delete AFTER DELETE ON products BEGIN
      INSERT INTO products_fts(products_fts, rowid, title, subtitle, brand, sku, category, description, specs_json, warehouse_location)
      VALUES ('delete', old.id, old.title, old.subtitle, old.brand, old.sku, old.category, old.description, old.specs_json, old.warehouse_location);
    END;

    CREATE TRIGGER IF NOT EXISTS trg_products_fts_update AFTER UPDATE ON products BEGIN
      INSERT INTO products_fts(products_fts, rowid, title, subtitle, brand, sku, category, description, specs_json, warehouse_location)
      VALUES ('delete', old.id, old.title, old.subtitle, old.brand, old.sku, old.category, old.description, old.specs_json, old.warehouse_location);
      INSERT INTO products_fts(rowid, title, subtitle, brand, sku, category, description, specs_json, warehouse_location)
      VALUES (new.id, new.title, new.subtitle, new.brand, new.sku, new.category, new.description, new.specs_json, new.warehouse_location);
    END;
  `);

  const ftsCounts = db
    .prepare(
      'SELECT (SELECT COUNT(*) FROM products) AS pCnt, (SELECT COUNT(*) FROM products_fts_docsize) AS ftsCnt'
    )
    .get() as { pCnt: number; ftsCnt: number };
  if (ftsCounts.pCnt > 0 && ftsCounts.ftsCnt !== ftsCounts.pCnt) {
    db.exec("INSERT INTO products_fts(products_fts) VALUES('rebuild');");
  }

  initializeTelegramSchema(db);
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
