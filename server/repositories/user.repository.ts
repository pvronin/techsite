import type { DatabaseSync } from 'node:sqlite';
import type { UserProfile, UserRole } from '../../src/shared/types';

export interface UserRecord extends UserProfile {
  passwordHash: string;
}

interface RawUserRow {
  id: number;
  username: string;
  email: string;
  full_name: string;
  phone: string;
  city: string;
  address: string;
  postal_code: string;
  password_hash: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

function mapRow(row: RawUserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone || '',
    city: row.city || '',
    address: row.address || '',
    postalCode: row.postal_code || '',
    passwordHash: row.password_hash,
    role: row.role,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

export function toPublicUser(user: UserRecord): UserProfile {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    city: user.city,
    address: user.address,
    postalCode: user.postalCode,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

export class SqliteUserRepository {
  constructor(private readonly db: DatabaseSync) {}

  findById(id: number): UserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(id) as RawUserRow | undefined;
    return row ? mapRow(row) : null;
  }

  findByIdentifier(identifier: string): UserRecord | null {
    const clean = identifier.trim();
    const row = this.db
      .prepare('SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1')
      .get(clean, clean.toLowerCase()) as RawUserRow | undefined;
    return row ? mapRow(row) : null;
  }

  countAdmins(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
      .get() as { cnt: number };
    return row.cnt;
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
    return row.cnt;
  }

  listAll(): UserProfile[] {
    const rows = this.db
      .prepare('SELECT * FROM users ORDER BY created_at DESC')
      .all() as unknown as RawUserRow[];
    return rows.map((r) => toPublicUser(mapRow(r)));
  }

  create(input: {
    username: string;
    email: string;
    fullName: string;
    passwordHash: string;
    role: UserRole;
  }): UserProfile {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `INSERT INTO users (username, email, full_name, phone, city, address, postal_code, password_hash, role, is_active, created_at)
         VALUES (?, ?, ?, '', '', '', '', ?, ?, 1, ?)`
      )
      .run(
        input.username.trim(),
        input.email.trim().toLowerCase(),
        input.fullName.trim(),
        input.passwordHash,
        input.role,
        now
      );

    const created = this.findById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error('Failed to retrieve created user');
    }
    return toPublicUser(created);
  }

  updateProfile(
    id: number,
    updates: {
      fullName?: string;
      phone?: string;
      city?: string;
      address?: string;
      postalCode?: string;
      passwordHash?: string;
    }
  ): UserProfile | null {
    const existing = this.findById(id);
    if (!existing) return null;

    this.db
      .prepare(
        `UPDATE users
         SET full_name = ?, phone = ?, city = ?, address = ?, postal_code = ?, password_hash = ?
         WHERE id = ?`
      )
      .run(
        updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName,
        updates.phone !== undefined ? updates.phone.trim() : existing.phone,
        updates.city !== undefined ? updates.city.trim() : existing.city,
        updates.address !== undefined ? updates.address.trim() : existing.address,
        updates.postalCode !== undefined ? updates.postalCode.trim() : existing.postalCode,
        updates.passwordHash ?? existing.passwordHash,
        id
      );

    const updated = this.findById(id);
    return updated ? toPublicUser(updated) : null;
  }

  updateRoleAndStatus(
    id: number,
    updates: { role?: UserRole; isActive?: boolean; fullName?: string }
  ): UserProfile | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const nextRole = updates.role ?? existing.role;
    const nextActive =
      updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.isActive ? 1 : 0;
    const nextFullName = updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName;

    this.db
      .prepare('UPDATE users SET role = ?, is_active = ?, full_name = ? WHERE id = ?')
      .run(nextRole, nextActive, nextFullName, id);

    const updated = this.findById(id);
    return updated ? toPublicUser(updated) : null;
  }

  updatePasswordHash(id: number, passwordHash: string): boolean {
    const res = this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id);
    return res.changes > 0;
  }
}
