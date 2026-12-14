import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from './sqlite';

const SUPPLIERS_TABLE_DDL = `
  CREATE TABLE IF NOT EXISTS suppliers (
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
    markup_percent REAL NOT NULL DEFAULT 10 CHECK (markup_percent > -100 AND markup_percent <= 1000),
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
`;

function migrateNegativeMarkupConstraintIfNeeded(db: DatabaseSync): void {
  const tableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'suppliers' LIMIT 1")
    .get() as { sql?: string } | undefined;

  if (!tableRow?.sql) return;
  if (!/CHECK\s*\(\s*markup_percent\s*>=\s*0\s*\)/i.test(tableRow.sql)) {
    return;
  }

  const fkState = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys?: number } | undefined;
  const hadForeignKeys = Boolean(fkState?.foreign_keys);

  if (hadForeignKeys) {
    db.exec('PRAGMA foreign_keys = OFF;');
  }

  try {
    withTransaction(db, () => {
      db.exec(`
        CREATE TABLE suppliers_migrated (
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
          markup_percent REAL NOT NULL DEFAULT 10 CHECK (markup_percent > -100 AND markup_percent <= 1000),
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

        INSERT INTO suppliers_migrated (
          id, name, website_url, source_type, source_config_json, is_active,
          auto_publish_new_products, sync_interval_minutes, price_factor,
          markup_percent, markup_fixed, stock_buffer, fallback_stock_quantity,
          is_syncing, last_sync_started_at, last_sync_succeeded_at, last_sync_error,
          created_at, updated_at
        )
        SELECT
          id, name, website_url, source_type, source_config_json, is_active,
          auto_publish_new_products, sync_interval_minutes, price_factor,
          markup_percent, markup_fixed, stock_buffer, fallback_stock_quantity,
          is_syncing, last_sync_started_at, last_sync_succeeded_at, last_sync_error,
          created_at, updated_at
        FROM suppliers;

        DROP TABLE suppliers;
        ALTER TABLE suppliers_migrated RENAME TO suppliers;
      `);
    });
  } finally {
    if (hadForeignKeys) {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}

export function initializeSupplierSchema(db: DatabaseSync): void {
  db.exec(SUPPLIERS_TABLE_DDL);
  migrateNegativeMarkupConstraintIfNeeded(db);

  db.exec(`
    CREATE TABLE IF NOT EXISTS supplier_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL,
      external_id TEXT NOT NULL,
      source_url TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      supplier_price INTEGER,
      stock_quantity INTEGER,
      is_in_stock INTEGER,
      thumbnail_url TEXT NOT NULL DEFAULT '',
      currency TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'linked', 'ignored')),
      product_id INTEGER,
      raw_data_json TEXT NOT NULL DEFAULT '{}',
      last_seen_at TEXT NOT NULL,
      last_synced_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (supplier_id, external_id),
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS supplier_sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
      discovered_count INTEGER NOT NULL DEFAULT 0,
      updated_count INTEGER NOT NULL DEFAULT 0,
      pending_count INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      message TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      finished_at TEXT,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_supplier_products_status
      ON supplier_products(supplier_id, status, last_seen_at DESC);
    CREATE INDEX IF NOT EXISTS idx_supplier_products_product
      ON supplier_products(product_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_products_single_linked_product
      ON supplier_products(product_id)
      WHERE status = 'linked' AND product_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_supplier_runs_supplier
      ON supplier_sync_runs(supplier_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_suppliers_due
      ON suppliers(is_active, is_syncing, last_sync_started_at);
  `);
}
