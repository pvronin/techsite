import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from '../db/sqlite';
import type {
  FlashCampaign,
  FlashCampaignItem,
  ProductFlashSaleInfo,
} from '../../src/shared/types';

interface RawCampaignRow {
  id: number;
  title: string;
  slug: string;
  description: string;
  starts_at: string;
  ends_at: string;
  is_active: number;
  created_at: string;
}

interface RawCampaignItemJoinedRow {
  campaign_id: number;
  product_id: number;
  flash_price: number;
  product_title: string;
  product_slug: string;
  original_price: number;
}

function mapCampaignItem(row: RawCampaignItemJoinedRow): FlashCampaignItem {
  return {
    campaignId: row.campaign_id,
    productId: row.product_id,
    flashPrice: row.flash_price,
    productTitle: row.product_title,
    productSlug: row.product_slug,
    originalPrice: row.original_price,
  };
}

export class SqliteCampaignRepository {
  constructor(private readonly db: DatabaseSync) {}

  private hydrateCampaigns(rows: RawCampaignRow[]): FlashCampaign[] {
    if (!rows.length) return [];
    const itemsStmt = this.db.prepare(
      `SELECT fci.campaign_id, fci.product_id, fci.flash_price,
              p.title AS product_title, p.slug AS product_slug, p.price AS original_price
       FROM flash_campaign_items fci
       JOIN products p ON p.id = fci.product_id
       WHERE fci.campaign_id = ?
       ORDER BY p.title ASC`
    );

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      description: row.description,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      isActive: row.is_active === 1,
      items: (itemsStmt.all(row.id) as unknown as RawCampaignItemJoinedRow[]).map(mapCampaignItem),
      createdAt: row.created_at,
    }));
  }

  listAll(): FlashCampaign[] {
    const rows = this.db
      .prepare('SELECT * FROM flash_campaigns ORDER BY created_at DESC')
      .all() as unknown as RawCampaignRow[];
    return this.hydrateCampaigns(rows);
  }

  listActive(nowIso = new Date().toISOString()): FlashCampaign[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM flash_campaigns
         WHERE is_active = 1 AND starts_at <= ? AND ends_at > ?
         ORDER BY ends_at ASC`
      )
      .all(nowIso, nowIso) as unknown as RawCampaignRow[];
    return this.hydrateCampaigns(rows);
  }

  findById(id: number): FlashCampaign | null {
    const row = this.db
      .prepare('SELECT * FROM flash_campaigns WHERE id = ? LIMIT 1')
      .get(id) as unknown as RawCampaignRow | undefined;
    if (!row) return null;
    return this.hydrateCampaigns([row])[0];
  }

  getActiveFlashSaleMap(nowIso = new Date().toISOString()): Map<number, ProductFlashSaleInfo> {
    const active = this.listActive(nowIso);
    const map = new Map<number, ProductFlashSaleInfo>();

    for (const camp of active) {
      for (const item of camp.items) {
        const existing = map.get(item.productId);
        if (!existing || item.flashPrice < existing.flashPrice) {
          map.set(item.productId, {
            campaignId: camp.id,
            campaignTitle: camp.title,
            endsAt: camp.endsAt,
            flashPrice: item.flashPrice,
          });
        }
      }
    }

    return map;
  }

  create(input: {
    title: string;
    slug: string;
    description: string;
    startsAt: string;
    endsAt: string;
    isActive: boolean;
    items: Array<{ productId: number; flashPrice: number }>;
  }): FlashCampaign {
    const now = new Date().toISOString();

    return withTransaction(this.db, () => {
      const res = this.db
        .prepare(
          `INSERT INTO flash_campaigns (title, slug, description, starts_at, ends_at, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.title.trim(),
          input.slug.trim(),
          input.description.trim(),
          input.startsAt,
          input.endsAt,
          input.isActive ? 1 : 0,
          now
        );

      const campaignId = Number(res.lastInsertRowid);
      const itemStmt = this.db.prepare(
        `INSERT OR REPLACE INTO flash_campaign_items (campaign_id, product_id, flash_price)
         VALUES (?, ?, ?)`
      );
      for (const item of input.items) {
        itemStmt.run(campaignId, item.productId, Math.max(1000, Math.round(item.flashPrice)));
      }

      const created = this.findById(campaignId);
      if (!created) throw new Error('Failed to load created campaign');
      return created;
    });
  }

  update(
    id: number,
    input: {
      title?: string;
      description?: string;
      startsAt?: string;
      endsAt?: string;
      isActive?: boolean;
      items?: Array<{ productId: number; flashPrice: number }>;
    }
  ): FlashCampaign | null {
    const existing = this.findById(id);
    if (!existing) return null;

    return withTransaction(this.db, () => {
      this.db
        .prepare(
          `UPDATE flash_campaigns
           SET title = ?, description = ?, starts_at = ?, ends_at = ?, is_active = ?
           WHERE id = ?`
        )
        .run(
          input.title !== undefined ? input.title.trim() : existing.title,
          input.description !== undefined ? input.description.trim() : existing.description,
          input.startsAt ?? existing.startsAt,
          input.endsAt ?? existing.endsAt,
          input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.isActive ? 1 : 0,
          id
        );

      if (input.items !== undefined) {
        this.db.prepare('DELETE FROM flash_campaign_items WHERE campaign_id = ?').run(id);
        const itemStmt = this.db.prepare(
          `INSERT INTO flash_campaign_items (campaign_id, product_id, flash_price)
           VALUES (?, ?, ?)`
        );
        for (const item of input.items) {
          itemStmt.run(id, item.productId, Math.max(1000, Math.round(item.flashPrice)));
        }
      }

      return this.findById(id);
    });
  }

  toggleActive(id: number, isActive: boolean): void {
    this.db
      .prepare('UPDATE flash_campaigns SET is_active = ? WHERE id = ?')
      .run(isActive ? 1 : 0, id);
  }

  delete(id: number): boolean {
    const res = this.db.prepare('DELETE FROM flash_campaigns WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }
}
