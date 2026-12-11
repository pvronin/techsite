import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { AdminAuditLogsQuery, AuditLog, PaginatedResult } from '../../src/shared/types';

interface RawAuditRow {
  id: number;
  actor_id: number;
  actor_name: string;
  actor_username: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
}

function mapAuditRow(row: RawAuditRow): AuditLog {
  return {
    id: row.id,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorUsername: row.actor_username,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
    createdAt: row.created_at,
  };
}

export class SqliteAuditRepository {
  constructor(private readonly db: DatabaseSync) {}

  record(input: {
    actorId: number;
    actorName: string;
    actorUsername: string;
    action: string;
    entityType: string;
    entityId?: string | number | null;
    summary: string;
  }): AuditLog {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO audit_logs (
          actor_id, actor_name, actor_username, action, entity_type, entity_id, summary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.actorId,
        input.actorName.trim() || input.actorUsername,
        input.actorUsername.trim(),
        input.action.trim(),
        input.entityType.trim(),
        input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
        input.summary.trim().slice(0, 400),
        now
      );

    const row = this.db
      .prepare('SELECT * FROM audit_logs WHERE id = ? LIMIT 1')
      .get(Number(res.lastInsertRowid)) as unknown as RawAuditRow;
    return mapAuditRow(row);
  }

  listPaginated(query: AdminAuditLogsQuery = {}): PaginatedResult<AuditLog> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    if (query.entityType && query.entityType !== 'all') {
      whereClauses.push('entity_type = ?');
      params.push(query.entityType.trim());
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(
        '(actor_name LIKE ? OR actor_username LIKE ? OR summary LIKE ? OR action LIKE ? OR COALESCE(entity_id, \'\') LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM audit_logs ${whereSql}`)
      .get(...params) as { cnt: number };

    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const rows = this.db
      .prepare(
        `SELECT * FROM audit_logs ${whereSql}
         ORDER BY created_at DESC, id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawAuditRow[];

    return {
      items: rows.map(mapAuditRow),
      total,
      page,
      pageSize,
      totalPages,
    };
  }
}
