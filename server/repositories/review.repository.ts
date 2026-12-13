import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type {
  AdminReviewsQuery,
  AdminReviewSortOption,
  PaginatedResult,
  Review,
  ReviewModerationStatus,
} from '../../src/shared/types';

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
  moderation_status?: ReviewModerationStatus;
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
  const status: ReviewModerationStatus =
    row.moderation_status === 'approved' ||
    row.moderation_status === 'rejected' ||
    row.moderation_status === 'pending'
      ? row.moderation_status
      : row.is_approved === 1
        ? 'approved'
        : 'pending';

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
    isApproved: status === 'approved',
    moderationStatus: status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const REVIEW_ORDER_MAP: Record<AdminReviewSortOption, string> = {
  newest: 'r.created_at DESC, r.id DESC',
  oldest: 'r.created_at ASC, r.id ASC',
  rating_desc: 'r.rating DESC, r.created_at DESC, r.id DESC',
  rating_asc: 'r.rating ASC, r.created_at DESC, r.id DESC',
};

export class SqliteReviewRepository {
  constructor(private readonly db: DatabaseSync) {}

  listByProduct(productId: number, includeHidden = false): Review[] {
    const filter = includeHidden ? '' : "AND r.moderation_status = 'approved'";
    const rows = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.product_id = ? ${filter}
         ORDER BY r.created_at DESC, r.id DESC`
      )
      .all(productId) as unknown as RawReviewRow[];
    return rows.map(mapReview);
  }

  listPaginatedByProduct(
    productId: number,
    query: {
      page?: number;
      pageSize?: number;
      rating?: number | null;
      sort?: AdminReviewSortOption;
      includeHidden?: boolean;
    } = {}
  ): PaginatedResult<Review> {
    const pageSize = Math.min(30, Math.max(1, Math.round(Number(query.pageSize) || 5)));
    const whereClauses: string[] = ['r.product_id = ?'];
    const params: SQLInputValue[] = [productId];

    if (!query.includeHidden) {
      whereClauses.push("r.moderation_status = 'approved'");
    }

    if (
      typeof query.rating === 'number' &&
      Number.isInteger(query.rating) &&
      query.rating >= 1 &&
      query.rating <= 5
    ) {
      whereClauses.push('ROUND(r.rating) = ?');
      params.push(query.rating);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM reviews r ${whereSql}`)
      .get(...params) as { cnt: number };

    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Math.round(Number(query.page) || 1)));
    const offset = (page - 1) * pageSize;

    const orderBy =
      query.sort && query.sort in REVIEW_ORDER_MAP
        ? REVIEW_ORDER_MAP[query.sort]
        : REVIEW_ORDER_MAP.newest;

    const rows = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawReviewRow[];

    return {
      items: rows.map(mapReview),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  listAllForAdmin(): Review[] {
    const rows = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username, p.title as product_title
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN products p ON p.id = r.product_id
         ORDER BY r.created_at DESC, r.id DESC`
      )
      .all() as unknown as RawReviewRow[];
    return rows.map(mapReview);
  }

  listPaginatedForAdmin(query: AdminReviewsQuery = {}): PaginatedResult<Review> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    const status = query.status ?? 'pending';
    if (status !== 'all') {
      whereClauses.push('r.moderation_status = ?');
      params.push(status);
    }

    if (query.ratingBand === '1-2') {
      whereClauses.push('r.rating >= 1 AND r.rating <= 2');
    } else if (query.ratingBand === '2-3') {
      whereClauses.push('r.rating >= 2 AND r.rating <= 3');
    } else if (query.ratingBand === '3-4') {
      whereClauses.push('r.rating >= 3 AND r.rating <= 4');
    } else if (query.ratingBand === '4-5') {
      whereClauses.push('r.rating >= 4 AND r.rating <= 5');
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(
        '(p.title LIKE ? OR u.full_name LIKE ? OR u.username LIKE ? OR r.title LIKE ? OR r.comment LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN products p ON p.id = r.product_id
         ${whereSql}`
      )
      .get(...params) as { cnt: number };

    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const orderBy =
      query.sort && query.sort in REVIEW_ORDER_MAP
        ? REVIEW_ORDER_MAP[query.sort]
        : REVIEW_ORDER_MAP.newest;

    const rows = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username, p.title as product_title
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN products p ON p.id = r.product_id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawReviewRow[];

    return {
      items: rows.map(mapReview),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  findById(id: number): Review | null {
    const row = this.db
      .prepare(
        `SELECT r.*, u.full_name as author_name, u.username as author_username, p.title as product_title
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN products p ON p.id = r.product_id
         WHERE r.id = ? LIMIT 1`
      )
      .get(id) as unknown as RawReviewRow | undefined;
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
      .get(productId, userId) as unknown as RawReviewRow | undefined;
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
    moderationStatus?: ReviewModerationStatus;
  }): Review {
    const now = new Date().toISOString();
    const status: ReviewModerationStatus = input.moderationStatus ?? 'pending';
    const isApproved = status === 'approved' ? 1 : 0;

    const res = this.db
      .prepare(
        `INSERT INTO reviews (
          product_id, user_id, rating, title, comment, pros_json, cons_json,
          is_approved, moderation_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.productId,
        input.userId,
        input.rating,
        input.title,
        input.comment,
        JSON.stringify(input.pros),
        JSON.stringify(input.cons),
        isApproved,
        status,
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
         SET rating = ?, title = ?, comment = ?, pros_json = ?, cons_json = ?,
             is_approved = 0, moderation_status = 'pending', updated_at = ?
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

  setModerationStatus(id: number, status: ReviewModerationStatus): Review | null {
    const isApproved = status === 'approved' ? 1 : 0;
    this.db
      .prepare('UPDATE reviews SET moderation_status = ?, is_approved = ? WHERE id = ?')
      .run(status, isApproved, id);
    return this.findById(id);
  }

  setApproval(id: number, isApproved: boolean): Review | null {
    return this.setModerationStatus(id, isApproved ? 'approved' : 'rejected');
  }

  delete(id: number): boolean {
    const res = this.db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM reviews').get() as { cnt: number };
    return row.cnt;
  }

  countPending(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) as cnt FROM reviews WHERE moderation_status = 'pending'")
      .get() as { cnt: number };
    return row.cnt;
  }
}
