import type { DatabaseSync } from 'node:sqlite';
import type { HeroBanner } from '../../src/shared/types';

interface RawBannerRow {
  id: number;
  title: string;
  subtitle: string;
  kicker: string;
  cta_label: string;
  cta_path: string;
  image_url: string;
  sort_order: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

function mapBanner(row: RawBannerRow): HeroBanner {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    kicker: row.kicker,
    ctaLabel: row.cta_label,
    ctaPath: row.cta_path,
    imageUrl: row.image_url,
    sortOrder: row.sort_order,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteBannerRepository {
  constructor(private readonly db: DatabaseSync) {}

  listActive(): HeroBanner[] {
    const rows = this.db
      .prepare('SELECT * FROM hero_banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as unknown as RawBannerRow[];
    return rows.map(mapBanner);
  }

  listAll(): HeroBanner[] {
    const rows = this.db
      .prepare('SELECT * FROM hero_banners ORDER BY sort_order ASC, id ASC')
      .all() as unknown as RawBannerRow[];
    return rows.map(mapBanner);
  }

  findById(id: number): HeroBanner | null {
    const row = this.db
      .prepare('SELECT * FROM hero_banners WHERE id = ? LIMIT 1')
      .get(id) as unknown as RawBannerRow | undefined;
    return row ? mapBanner(row) : null;
  }

  create(input: {
    title: string;
    subtitle?: string;
    kicker?: string;
    ctaLabel?: string;
    ctaPath?: string;
    imageUrl: string;
    sortOrder?: number;
    isActive?: boolean;
  }): HeroBanner {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO hero_banners (
          title, subtitle, kicker, cta_label, cta_path, image_url, sort_order, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.title.trim(),
        (input.subtitle || '').trim(),
        (input.kicker || '').trim(),
        (input.ctaLabel || '').trim() || 'مشاهده پیشنهادها',
        (input.ctaPath || '').trim() || '/shop',
        input.imageUrl.trim(),
        Math.round(Number(input.sortOrder) || 0),
        input.isActive === false ? 0 : 1,
        now,
        now
      );

    const created = this.findById(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to load created banner');
    return created;
  }

  update(
    id: number,
    updates: Partial<{
      title: string;
      subtitle: string;
      kicker: string;
      ctaLabel: string;
      ctaPath: string;
      imageUrl: string;
      sortOrder: number;
      isActive: boolean;
    }>
  ): HeroBanner | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE hero_banners SET
          title = ?, subtitle = ?, kicker = ?, cta_label = ?, cta_path = ?,
          image_url = ?, sort_order = ?, is_active = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        updates.title !== undefined ? updates.title.trim() : existing.title,
        updates.subtitle !== undefined ? updates.subtitle.trim() : existing.subtitle,
        updates.kicker !== undefined ? updates.kicker.trim() : existing.kicker,
        updates.ctaLabel !== undefined ? updates.ctaLabel.trim() : existing.ctaLabel,
        updates.ctaPath !== undefined ? updates.ctaPath.trim() : existing.ctaPath,
        updates.imageUrl !== undefined ? updates.imageUrl.trim() : existing.imageUrl,
        updates.sortOrder !== undefined
          ? Math.round(Number(updates.sortOrder) || 0)
          : existing.sortOrder,
        updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.isActive ? 1 : 0,
        now,
        id
      );

    return this.findById(id);
  }

  delete(id: number): boolean {
    const res = this.db.prepare('DELETE FROM hero_banners WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }
}
