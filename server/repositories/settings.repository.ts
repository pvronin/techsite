import type { DatabaseSync } from 'node:sqlite';
import type { StoreSettings } from '../../src/shared/types';
import { DEFAULT_STORE_SETTINGS } from '../db/seed';

export class SqliteSettingsRepository {
  constructor(private readonly db: DatabaseSync) {}

  getSettings(): StoreSettings {
    const row = this.db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_config' LIMIT 1")
      .get() as { value_json: string } | undefined;
    if (!row) return DEFAULT_STORE_SETTINGS;
    try {
      return { ...DEFAULT_STORE_SETTINGS, ...JSON.parse(row.value_json) };
    } catch {
      return DEFAULT_STORE_SETTINGS;
    }
  }

  updateSettings(partial: Partial<StoreSettings>): StoreSettings {
    const current = this.getSettings();
    const merged: StoreSettings = {
      ...current,
      ...partial,
      storeName:
        partial.storeName !== undefined
          ? partial.storeName.trim() || current.storeName
          : current.storeName,
      announcementText:
        partial.announcementText !== undefined
          ? partial.announcementText.trim()
          : current.announcementText,
      freeShippingThreshold:
        partial.freeShippingThreshold !== undefined
          ? Math.max(0, Number(partial.freeShippingThreshold))
          : current.freeShippingThreshold,
      shippingFee:
        partial.shippingFee !== undefined
          ? Math.max(0, Number(partial.shippingFee))
          : current.shippingFee,
    };

    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO store_settings (key, value_json, updated_at)
         VALUES ('store_config', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .run(JSON.stringify(merged), now);

    return merged;
  }
}
