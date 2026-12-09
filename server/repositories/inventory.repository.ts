import type { DatabaseSync } from 'node:sqlite';
import type { InventoryLog, UserRole } from '../../src/shared/types';

interface RawInventoryLogRow {
  id: number;
  product_id: number;
  product_title: string;
  product_sku: string;
  actor_id: number;
  actor_name: string;
  actor_role: UserRole;
  previous_stock: number;
  new_stock: number;
  delta: number;
  reason: string;
  created_at: string;
}

export class SqliteInventoryRepository {
  constructor(private readonly db: DatabaseSync) {}

  recordLog(input: {
    productId: number;
    actorId: number;
    previousStock: number;
    newStock: number;
    reason: string;
  }): void {
    const now = new Date().toISOString();
    const delta = input.newStock - input.previousStock;
    this.db
      .prepare(
        `INSERT INTO inventory_logs (product_id, actor_id, previous_stock, new_stock, delta, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.productId,
        input.actorId,
        input.previousStock,
        input.newStock,
        delta,
        input.reason.trim() || 'تنظیم موجودی انبار',
        now
      );
  }

  listLogs(limit = 60): InventoryLog[] {
    const rows = this.db
      .prepare(
        `SELECT l.*, p.title as product_title, p.sku as product_sku, u.full_name as actor_name, u.role as actor_role
         FROM inventory_logs l
         JOIN products p ON p.id = l.product_id
         JOIN users u ON u.id = l.actor_id
         ORDER BY l.created_at DESC
         LIMIT ?`
      )
      .all(limit) as unknown as RawInventoryLogRow[];

    return rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      productTitle: row.product_title,
      productSku: row.product_sku,
      actorId: row.actor_id,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      previousStock: row.previous_stock,
      newStock: row.new_stock,
      delta: row.delta,
      reason: row.reason,
      createdAt: row.created_at,
    }));
  }
}
