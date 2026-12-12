import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from '../db/sqlite';
import type { UserAddress } from '../../src/shared/types';

interface RawAddressRow {
  id: number;
  user_id: number;
  label: string;
  recipient_name: string;
  phone: string;
  city: string;
  address: string;
  postal_code: string;
  is_default: number;
  created_at: string;
}

function mapAddress(row: RawAddressRow): UserAddress {
  return {
    id: row.id,
    userId: row.user_id,
    label: row.label,
    recipientName: row.recipient_name,
    phone: row.phone,
    city: row.city,
    address: row.address,
    postalCode: row.postal_code,
    isDefault: row.is_default === 1,
    createdAt: row.created_at,
  };
}

export class SqliteAddressRepository {
  constructor(private readonly db: DatabaseSync) {}

  listByUser(userId: number): UserAddress[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC'
      )
      .all(userId) as unknown as RawAddressRow[];
    return rows.map(mapAddress);
  }

  findById(id: number): UserAddress | null {
    const row = this.db
      .prepare('SELECT * FROM user_addresses WHERE id = ? LIMIT 1')
      .get(id) as unknown as RawAddressRow | undefined;
    return row ? mapAddress(row) : null;
  }

  create(input: {
    userId: number;
    label: string;
    recipientName: string;
    phone: string;
    city: string;
    address: string;
    postalCode: string;
    isDefault?: boolean;
  }): UserAddress {
    const now = new Date().toISOString();

    return withTransaction(this.db, () => {
      const existingCount = (
        this.db
          .prepare('SELECT COUNT(*) as cnt FROM user_addresses WHERE user_id = ?')
          .get(input.userId) as { cnt: number }
      ).cnt;

      const makeDefault = input.isDefault || existingCount === 0;
      if (makeDefault) {
        this.db
          .prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?')
          .run(input.userId);
      }

      const res = this.db
        .prepare(
          `INSERT INTO user_addresses (
            user_id, label, recipient_name, phone, city, address, postal_code, is_default, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.userId,
          input.label.trim().slice(0, 40),
          input.recipientName.trim().slice(0, 80),
          input.phone.trim().slice(0, 24),
          input.city.trim().slice(0, 60),
          input.address.trim().slice(0, 300),
          input.postalCode.trim().slice(0, 20),
          makeDefault ? 1 : 0,
          now
        );

      const created = this.findById(Number(res.lastInsertRowid));
      if (!created) throw new Error('Failed to create address');
      return created;
    });
  }

  update(
    userId: number,
    id: number,
    updates: {
      label: string;
      recipientName: string;
      phone: string;
      city: string;
      address: string;
      postalCode: string;
      isDefault?: boolean;
    }
  ): UserAddress | null {
    const existing = this.findById(id);
    if (!existing || existing.userId !== userId) return null;

    return withTransaction(this.db, () => {
      const makeDefault = updates.isDefault ?? existing.isDefault;
      if (makeDefault) {
        this.db
          .prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?')
          .run(userId);
      }

      this.db
        .prepare(
          `UPDATE user_addresses
           SET label = ?, recipient_name = ?, phone = ?, city = ?, address = ?, postal_code = ?, is_default = ?
           WHERE id = ? AND user_id = ?`
        )
        .run(
          updates.label.trim().slice(0, 40),
          updates.recipientName.trim().slice(0, 80),
          updates.phone.trim().slice(0, 24),
          updates.city.trim().slice(0, 60),
          updates.address.trim().slice(0, 300),
          updates.postalCode.trim().slice(0, 20),
          makeDefault ? 1 : 0,
          id,
          userId
        );

      return this.findById(id);
    });
  }

  setDefault(userId: number, id: number): UserAddress | null {
    const existing = this.findById(id);
    if (!existing || existing.userId !== userId) return null;

    return withTransaction(this.db, () => {
      this.db
        .prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?')
        .run(userId);
      this.db
        .prepare('UPDATE user_addresses SET is_default = 1 WHERE id = ? AND user_id = ?')
        .run(id, userId);
      return this.findById(id);
    });
  }

  delete(userId: number, id: number): boolean {
    const existing = this.findById(id);
    if (!existing || existing.userId !== userId) return false;

    return withTransaction(this.db, () => {
      const res = this.db
        .prepare('DELETE FROM user_addresses WHERE id = ? AND user_id = ?')
        .run(id, userId);
      if (existing.isDefault) {
        const nextRow = this.db
          .prepare('SELECT id FROM user_addresses WHERE user_id = ? ORDER BY id DESC LIMIT 1')
          .get(userId) as { id: number } | undefined;
        if (nextRow) {
          this.db
            .prepare('UPDATE user_addresses SET is_default = 1 WHERE id = ?')
            .run(nextRow.id);
        }
      }
      return Number(res.changes) > 0;
    });
  }
}
