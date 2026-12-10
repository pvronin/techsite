import type { DatabaseSync } from 'node:sqlite';
import type { ContactMessage } from '../../src/shared/types';

interface RawContactRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'read';
  created_at: string;
}

export class SqliteContactRepository {
  constructor(private readonly db: DatabaseSync) {}

  create(input: {
    name: string;
    email: string;
    phone: string;
    subject: string;
    message: string;
  }): ContactMessage {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO contact_messages (name, email, phone, subject, message, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'new', ?)`
      )
      .run(
        input.name.trim(),
        input.email.trim(),
        input.phone.trim(),
        input.subject.trim(),
        input.message.trim(),
        now
      );

    const id = Number(res.lastInsertRowid);
    return {
      id,
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      subject: input.subject.trim(),
      message: input.message.trim(),
      status: 'new',
      createdAt: now,
    };
  }

  listAll(): ContactMessage[] {
    const rows = this.db
      .prepare('SELECT * FROM contact_messages ORDER BY created_at DESC')
      .all() as unknown as RawContactRow[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      subject: r.subject,
      message: r.message,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  markRead(id: number): void {
    this.db.prepare("UPDATE contact_messages SET status = 'read' WHERE id = ?").run(id);
  }

  countUnread(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) as cnt FROM contact_messages WHERE status = 'new'")
      .get() as { cnt: number };
    return row.cnt;
  }
}
