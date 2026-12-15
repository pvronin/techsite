import type { DatabaseSync } from 'node:sqlite';
import type { StockAlert } from '../../src/shared/types';

interface RawAlertJoinedRow {
  id: number;
  user_id: number;
  product_id: number;
  status: 'pending' | 'notified';
  is_read: number;
  created_at: string;
  notified_at: string | null;
  product_title: string;
  product_slug: string;
  product_image: string;
  product_price: number;
  stock: number;
}

function mapAlert(row: RawAlertJoinedRow): StockAlert {
  return {
    id: row.id,
    userId: row.user_id,
    productId: row.product_id,
    productTitle: row.product_title,
    productSlug: row.product_slug,
    productImage: row.product_image,
    productPrice: row.product_price,
    stock: row.stock,
    status: row.status,
    isRead: row.is_read === 1,
    createdAt: row.created_at,
    notifiedAt: row.notified_at,
  };
}

export class SqliteAlertRepository {
  constructor(private readonly db: DatabaseSync) {}

  listByUser(userId: number): StockAlert[] {
    const rows = this.db
      .prepare(
        `SELECT a.*, p.title AS product_title, p.slug AS product_slug,
                p.image_url AS product_image, COALESCE(p.discount_price, p.price) AS product_price,
                p.stock AS stock
         FROM stock_alerts a
         JOIN products p ON p.id = a.product_id
         WHERE a.user_id = ?
         ORDER BY CASE WHEN a.status = 'notified' AND a.is_read = 0 THEN 0 ELSE 1 END,
                  COALESCE(a.notified_at, a.created_at) DESC`
      )
      .all(userId) as unknown as RawAlertJoinedRow[];
    return rows.map(mapAlert);
  }

  hasPendingSubscription(userId: number, productId: number): boolean {
    const row = this.db
      .prepare(
        "SELECT id FROM stock_alerts WHERE user_id = ? AND product_id = ? AND status = 'pending' LIMIT 1"
      )
      .get(userId, productId) as { id: number } | undefined;
    return Boolean(row);
  }

  subscribe(userId: number, productId: number): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO stock_alerts (user_id, product_id, status, is_read, created_at, notified_at)
         VALUES (?, ?, 'pending', 0, ?, NULL)
         ON CONFLICT(user_id, product_id) DO UPDATE SET
           status = 'pending',
           is_read = 0,
           created_at = excluded.created_at,
           notified_at = NULL`
      )
      .run(userId, productId, now);
  }

  unsubscribe(userId: number, productId: number): boolean {
    const res = this.db
      .prepare('DELETE FROM stock_alerts WHERE user_id = ? AND product_id = ?')
      .run(userId, productId);
    return Number(res.changes) > 0;
  }

  listPendingUserIdsByProduct(productId: number): number[] {
    const rows = this.db
      .prepare("SELECT user_id FROM stock_alerts WHERE product_id = ? AND status = 'pending'")
      .all(productId) as Array<{ user_id: number }>;
    return rows.map((r) => r.user_id);
  }

  notifyProductRestocked(productId: number): number {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE stock_alerts
         SET status = 'notified', is_read = 0, notified_at = ?
         WHERE product_id = ? AND status = 'pending'`
      )
      .run(now, productId);
    return Number(res.changes);
  }

  markRead(userId: number, alertId?: number): void {
    if (alertId !== undefined) {
      this.db
        .prepare('UPDATE stock_alerts SET is_read = 1 WHERE id = ? AND user_id = ?')
        .run(alertId, userId);
    } else {
      this.db
        .prepare("UPDATE stock_alerts SET is_read = 1 WHERE user_id = ? AND status = 'notified'")
        .run(userId);
    }
  }
}
