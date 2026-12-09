import type { DatabaseSync } from 'node:sqlite';

export class SqliteBookmarkRepository {
  constructor(private readonly db: DatabaseSync) {}

  listProductIdsByUser(userId: number): number[] {
    const rows = this.db
      .prepare('SELECT product_id FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as unknown as Array<{ product_id: number }>;
    return rows.map((r) => r.product_id);
  }

  exists(userId: number, productId: number): boolean {
    const row = this.db
      .prepare('SELECT 1 as ok FROM bookmarks WHERE user_id = ? AND product_id = ? LIMIT 1')
      .get(userId, productId) as { ok: number } | undefined;
    return Boolean(row);
  }

  add(userId: number, productId: number): void {
    const now = new Date().toISOString();
    this.db
      .prepare('INSERT OR IGNORE INTO bookmarks (user_id, product_id, created_at) VALUES (?, ?, ?)')
      .run(userId, productId, now);
  }

  remove(userId: number, productId: number): void {
    this.db
      .prepare('DELETE FROM bookmarks WHERE user_id = ? AND product_id = ?')
      .run(userId, productId);
  }
}
