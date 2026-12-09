import type { DatabaseSync } from 'node:sqlite';
import type { Review } from '../../src/shared/types';

interface RawReviewRow {
  id: number;
  product_id: number;
  product_title?: string;
  user_id: number;
  author_name: string;
  author_username: string;
  rating: number;
  title: string;
  comment: string;
  pros_json: string;
  cons_json: string;
  is_approved: number;
  created_at: string;
  updated_at: string;
}

function safeParseList(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function mapReview(row: RawReviewRow): Review {
  return {
    id: row.id,
    productId: row.product_id,
    productTitle: row.product_title,
    userId: row.user_id,
    authorName: row.author_name,
    authorUsername: row.author_username,
    rating: Number(row.rating),
    title: row.title,
    comment: row.comment,
    pros: safeParseList(row.pros_json),
    cons: safeParseList(row.cons_json),
    isApproved: row.is_approved === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteReviewRepository {
  constructor(private readonly db: DatabaseSync) {}

  listByProduct(productId: number, includeHidden = false): Review[] {
    const filter = includeHidden ? '' : 'AND r.is_approved = 1';
    const rows = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.product_id = ? ${filter}
         ORDER BY r.created_at DESC`
      )
      .all(productId) as unknown as RawReviewRow[];
    return rows.map(mapReview);
  }

  listAllForAdmin(): Review[] {
    const rows = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username, p.title as product_title
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN products p ON p.id = r.product_id
         ORDER BY r.created_at DESC`
      )
      .all() as unknown as RawReviewRow[];
    return rows.map(mapReview);
  }

  findById(id: number): Review | null {
    const row = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.id = ? LIMIT 1`
      )
      .get(id) as RawReviewRow | undefined;
    return row ? mapReview(row) : null;
  }

  findByProductAndUser(productId: number, userId: number): Review | null {
    const row = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.product_id = ? AND r.user_id = ? LIMIT 1`
      )
      .get(productId, userId) as RawReviewRow | undefined;
    return row ? mapReview(row) : null;
  }

  create(input: {
    productId: number;
    userId: number;
    rating: number;
    title: string;
    comment: string;
    pros: string[];
    cons: string[];
  }): Review {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO reviews (product_id, user_id, rating, title, comment, pros_json, cons_json, is_approved, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .run(
        input.productId,
        input.userId,
        input.rating,
        input.title,
        input.comment,
        JSON.stringify(input.pros),
        JSON.stringify(input.cons),
        now,
        now
      );

    const created = this.findById(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to load created review');
    return created;
  }

  update(
    id: number,
    input: { rating: number; title: string; comment: string; pros: string[]; cons: string[] }
  ): Review | null {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE reviews
         SET rating = ?, title = ?, comment = ?, pros_json = ?, cons_json = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.rating,
        input.title,
        input.comment,
        JSON.stringify(input.pros),
        JSON.stringify(input.cons),
        now,
        id
      );

    return this.findById(id);
  }

  setApproval(id: number, isApproved: boolean): Review | null {
    this.db
      .prepare('UPDATE reviews SET is_approved = ? WHERE id = ?')
      .run(isApproved ? 1 : 0, id);
    return this.findById(id);
  }

  delete(id: number): boolean {
    const res = this.db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM reviews').get() as { cnt: number };
    return row.cnt;
  }
}
