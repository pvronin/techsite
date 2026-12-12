import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { AdminSupportQuery, PaginatedResult, SupportTicket } from '../../src/shared/types';

interface RawSupportRow {
  id: number;
  user_id: number;
  username: string;
  user_full_name: string;
  user_email: string;
  user_phone: string;
  subject: string;
  message: string;
  status: 'open' | 'answered';
  admin_reply: string | null;
  replied_by_name: string | null;
  replied_at: string | null;
  user_has_unread_reply: number;
  created_at: string;
  updated_at: string;
}

function mapSupportRow(row: RawSupportRow): SupportTicket {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    userFullName: row.user_full_name,
    userEmail: row.user_email,
    userPhone: row.user_phone,
    subject: row.subject,
    message: row.message,
    status: row.status,
    adminReply: row.admin_reply,
    repliedByName: row.replied_by_name,
    repliedAt: row.replied_at,
    userHasUnreadReply: Boolean(row.user_has_unread_reply),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const BASE_SELECT = `
  SELECT
    s.id,
    s.user_id,
    u.username AS username,
    u.full_name AS user_full_name,
    u.email AS user_email,
    u.phone AS user_phone,
    s.subject,
    s.message,
    s.status,
    s.admin_reply,
    s.replied_by_name,
    s.replied_at,
    s.user_has_unread_reply,
    s.created_at,
    s.updated_at
  FROM support_messages s
  JOIN users u ON u.id = s.user_id
`;

export class SqliteSupportRepository {
  constructor(private readonly db: DatabaseSync) {}

  findById(id: number): SupportTicket | null {
    const row = this.db
      .prepare(`${BASE_SELECT} WHERE s.id = ?`)
      .get(id) as unknown as RawSupportRow | undefined;
    return row ? mapSupportRow(row) : null;
  }

  create(input: { userId: number; subject: string; message: string }): SupportTicket {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO support_messages (
          user_id, subject, message, status, user_has_unread_reply, created_at, updated_at
        ) VALUES (?, ?, ?, 'open', 0, ?, ?)`
      )
      .run(input.userId, input.subject.trim(), input.message.trim(), now, now);

    return this.findById(Number(res.lastInsertRowid))!;
  }

  listByUser(userId: number): SupportTicket[] {
    const rows = this.db
      .prepare(`${BASE_SELECT} WHERE s.user_id = ? ORDER BY s.created_at DESC`)
      .all(userId) as unknown as RawSupportRow[];
    return rows.map(mapSupportRow);
  }

  listAll(): SupportTicket[] {
    const rows = this.db
      .prepare(
        `${BASE_SELECT}
         ORDER BY CASE WHEN s.status = 'open' THEN 0 ELSE 1 END, s.updated_at DESC`
      )
      .all() as unknown as RawSupportRow[];
    return rows.map(mapSupportRow);
  }

  countOpen(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) as cnt FROM support_messages WHERE status = 'open'")
      .get() as { cnt: number };
    return row.cnt;
  }

  listPaginatedForAdmin(query: AdminSupportQuery = {}): PaginatedResult<SupportTicket> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    const status = query.status ?? 'open';
    if (status !== 'all') {
      whereClauses.push('s.status = ?');
      params.push(status);
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(
        '(u.username LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR u.full_name LIKE ? OR s.subject LIKE ? OR s.message LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM support_messages s
         JOIN users u ON u.id = s.user_id
         ${whereSql}`
      )
      .get(...params) as { cnt: number };

    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const rows = this.db
      .prepare(
        `${BASE_SELECT}
         ${whereSql}
         ORDER BY CASE WHEN s.status = 'open' THEN 0 ELSE 1 END, s.updated_at DESC, s.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawSupportRow[];

    return {
      items: rows.map(mapSupportRow),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  reply(
    id: number,
    input: { adminId: number; adminName: string; adminReply: string }
  ): SupportTicket | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE support_messages
         SET status = 'answered',
             admin_reply = ?,
             replied_by_id = ?,
             replied_by_name = ?,
             replied_at = ?,
             user_has_unread_reply = 1,
             updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.adminReply.trim(),
        input.adminId,
        input.adminName.trim(),
        now,
        now,
        id
      );

    return this.findById(id);
  }

  markUserRepliesRead(userId: number): void {
    this.db
      .prepare('UPDATE support_messages SET user_has_unread_reply = 0 WHERE user_id = ?')
      .run(userId);
  }
}
