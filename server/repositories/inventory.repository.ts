import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type {
  AdminLogsQuery,
  InventoryLog,
  PaginatedResult,
  UserRole,
} from '../../src/shared/types';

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

function mapLogRow(row: RawInventoryLogRow): InventoryLog {
  return {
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
  };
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
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT ?`
      )
      .all(limit) as unknown as RawInventoryLogRow[];

    return rows.map(mapLogRow);
  }

  listLogsPaginated(query: AdminLogsQuery = {}): PaginatedResult<InventoryLog> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    const exactDate =
      typeof query.exactDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.exactDate.trim())
        ? query.exactDate.trim()
        : '';
    const fromDate =
      typeof query.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.fromDate.trim())
        ? query.fromDate.trim()
        : '';
    const toDate =
      typeof query.toDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.toDate.trim())
        ? query.toDate.trim()
        : '';

    if (exactDate) {
      whereClauses.push('substr(l.created_at, 1, 10) = ?');
      params.push(exactDate);
    } else {
      if (fromDate) {
        whereClauses.push('substr(l.created_at, 1, 10) >= ?');
        params.push(fromDate);
      }
      if (toDate) {
        whereClauses.push('substr(l.created_at, 1, 10) <= ?');
        params.push(toDate);
      }
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(
        '(p.title LIKE ? OR p.sku LIKE ? OR u.full_name LIKE ? OR l.reason LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM inventory_logs l
         JOIN products p ON p.id = l.product_id
         JOIN users u ON u.id = l.actor_id
         ${whereSql}`
      )
      .get(...params) as { cnt: number };

    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const rows = this.db
      .prepare(
        `SELECT l.*, p.title as product_title, p.sku as product_sku, u.full_name as actor_name, u.role as actor_role
         FROM inventory_logs l
         JOIN products p ON p.id = l.product_id
         JOIN users u ON u.id = l.actor_id
         ${whereSql}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawInventoryLogRow[];

    return {
      items: rows.map(mapLogRow),
      total,
      page,
      pageSize,
      totalPages,
    };
  }
}
