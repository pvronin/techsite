import type { DatabaseSync } from 'node:sqlite';

export function initializeTelegramSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS telegram_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      enabled INTEGER NOT NULL DEFAULT 0,
      connection_mode TEXT NOT NULL DEFAULT 'direct' CHECK (connection_mode IN ('direct', 'cloudflare_worker')),
      receive_mode TEXT NOT NULL DEFAULT 'polling' CHECK (receive_mode IN ('polling', 'webhook')),
      bot_token_enc TEXT NOT NULL DEFAULT '',
      bot_username TEXT NOT NULL DEFAULT '',
      proxy_url TEXT NOT NULL DEFAULT '',
      proxy_secret_enc TEXT NOT NULL DEFAULT '',
      webhook_secret_enc TEXT NOT NULL DEFAULT '',
      store_channel_id TEXT NOT NULL DEFAULT '',
      nightly_report_hour INTEGER NOT NULL DEFAULT 22 CHECK (nightly_report_hour >= 0 AND nightly_report_hour <= 23),
      nightly_report_minute INTEGER NOT NULL DEFAULT 0 CHECK (nightly_report_minute >= 0 AND nightly_report_minute <= 59),
      last_nightly_report_date TEXT,
      last_update_offset INTEGER NOT NULL DEFAULT 0,
      channel_auto_post_campaigns INTEGER NOT NULL DEFAULT 1,
      channel_auto_post_coupons INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      chat_id TEXT NOT NULL UNIQUE,
      telegram_username TEXT NOT NULL DEFAULT '',
      display_label TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      preferences_json TEXT NOT NULL DEFAULT '{}',
      pending_action TEXT,
      linked_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS telegram_link_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS telegram_delivery_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      chat_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
      summary TEXT NOT NULL DEFAULT '',
      error_message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_processed_updates (
      update_id INTEGER PRIMARY KEY,
      source TEXT NOT NULL CHECK (source IN ('webhook', 'polling')),
      status TEXT NOT NULL CHECK (status IN ('processing', 'completed')),
      created_at TEXT NOT NULL,
      processed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS telegram_poller_lease (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      owner_id TEXT NOT NULL,
      lease_until_ms INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_telegram_subscribers_chat ON telegram_subscribers(chat_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_telegram_subscribers_user ON telegram_subscribers(user_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_telegram_link_tokens_exp ON telegram_link_tokens(expires_at);
    CREATE INDEX IF NOT EXISTS idx_telegram_delivery_logs_created ON telegram_delivery_logs(created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_telegram_processed_updates_created ON telegram_processed_updates(created_at);
  `);

  const configCols = db.prepare('PRAGMA table_info(telegram_config)').all() as Array<{
    name: string;
  }>;
  if (!configCols.some((c) => c.name === 'receive_mode')) {
    db.exec("ALTER TABLE telegram_config ADD COLUMN receive_mode TEXT NOT NULL DEFAULT 'polling'");
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO telegram_config (
      id, enabled, connection_mode, receive_mode, updated_at
    ) VALUES (1, 0, 'direct', 'polling', ?)`
  ).run(now);
}
