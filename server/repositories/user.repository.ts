import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type {
  AdminUsersQuery,
  PaginatedResult,
  UserProfile,
  UserRole,
} from '../../src/shared/types';
import { normalizeNationalCode, normalizePhone } from '../../src/shared/validators';

export interface UserRecord extends UserProfile {
  passwordHash: string;
}

interface RawUserRow {
  id: number;
  username: string;
  email: string;
  full_name: string;
  phone: string;
  national_code: string;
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
    nationalCode: row.national_code || '',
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
    nationalCode: user.nationalCode,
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
    const row = this.db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(id) as unknown as
      RawUserRow | undefined;
    return row ? mapRow(row) : null;
  }

  findByIdentifier(identifier: string): UserRecord | null {
    const clean = identifier.trim();
    const normalizedPhone = normalizePhone(clean);
    const phoneLookup = /^09\d{9}$/.test(normalizedPhone) ? normalizedPhone : '__NO_PHONE__';
    const row = this.db
      .prepare(
        "SELECT * FROM users WHERE username = ? OR email = ? OR (phone != '' AND phone = ?) LIMIT 1"
      )
      .get(clean, clean.toLowerCase(), phoneLookup) as unknown as RawUserRow | undefined;
    return row ? mapRow(row) : null;
  }

  findByPhone(phone: string): UserRecord | null {
    const normalized = normalizePhone(phone);
    if (!normalized) return null;
    const row = this.db
      .prepare("SELECT * FROM users WHERE phone != '' AND phone = ? LIMIT 1")
      .get(normalized) as unknown as RawUserRow | undefined;
    return row ? mapRow(row) : null;
  }

  findByNationalCode(nationalCode: string): UserRecord | null {
    const normalized = normalizeNationalCode(nationalCode);
    if (!normalized) return null;
    const row = this.db
      .prepare("SELECT * FROM users WHERE national_code != '' AND national_code = ? LIMIT 1")
      .get(normalized) as unknown as RawUserRow | undefined;
    return row ? mapRow(row) : null;
  }

  countAdmins(): number {
    const row = this.db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as {
      cnt: number;
    };
    return row.cnt;
  }

  createFirstAdmin(input: {
    username: string;
    email: string;
    fullName: string;
    phone?: string;
    nationalCode?: string;
    passwordHash: string;
  }): UserProfile | null {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      if (this.countAdmins() > 0) {
        this.db.exec('COMMIT;');
        return null;
      }
      const created = this.create({ ...input, role: 'admin' });
      this.db.exec('COMMIT;');
      return created;
    } catch (error) {
      this.db.exec('ROLLBACK;');
      throw error;
    }
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
    return row.cnt;
  }

  listAll(): UserProfile[] {
    const rows = this.db
      .prepare('SELECT * FROM users ORDER BY created_at DESC, id DESC')
      .all() as unknown as RawUserRow[];
    return rows.map((r) => toPublicUser(mapRow(r)));
  }

  listPaginatedForAdmin(query: AdminUsersQuery = {}): PaginatedResult<UserProfile> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    if (query.role && query.role !== 'all') {
      whereClauses.push('role = ?');
      params.push(query.role);
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      const normPhone = normalizePhone(search);
      const normNc = normalizeNationalCode(search);
      const clauses = [
        'username LIKE ?',
        'email LIKE ?',
        'phone LIKE ?',
        'national_code LIKE ?',
        'full_name LIKE ?',
      ];
      params.push(pattern, pattern, pattern, pattern, pattern);
      if (normPhone && normPhone !== search) {
        clauses.push('phone LIKE ?');
        params.push(`%${normPhone}%`);
      }
      if (normNc && normNc !== search) {
        clauses.push('national_code LIKE ?');
        params.push(`%${normNc}%`);
      }
      whereClauses.push(`(${clauses.join(' OR ')})`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM users ${whereSql}`)
      .get(...params) as { cnt: number };
    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const rows = this.db
      .prepare(
        `SELECT * FROM users ${whereSql}
         ORDER BY created_at DESC, id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawUserRow[];

    return {
      items: rows.map((r) => toPublicUser(mapRow(r))),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  create(input: {
    username: string;
    email: string;
    fullName: string;
    phone?: string;
    nationalCode?: string;
    passwordHash: string;
    role: UserRole;
  }): UserProfile {
    const now = new Date().toISOString();
    const cleanPhone = input.phone ? normalizePhone(input.phone) : '';
    const cleanNationalCode = input.nationalCode ? normalizeNationalCode(input.nationalCode) : '';
    const result = this.db
      .prepare(
        `INSERT INTO users (username, email, full_name, phone, national_code, city, address, postal_code, password_hash, role, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, '', '', '', ?, ?, 1, ?)`
      )
      .run(
        input.username.trim(),
        input.email.trim().toLowerCase(),
        input.fullName.trim(),
        cleanPhone,
        cleanNationalCode,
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
      nationalCode?: string;
      city?: string;
      address?: string;
      postalCode?: string;
      passwordHash?: string;
    }
  ): UserProfile | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const nextNationalCode =
      updates.nationalCode !== undefined
        ? normalizeNationalCode(updates.nationalCode)
        : existing.nationalCode;

    this.db
      .prepare(
        `UPDATE users
         SET full_name = ?, phone = ?, national_code = ?, city = ?, address = ?, postal_code = ?, password_hash = ?
         WHERE id = ?`
      )
      .run(
        updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName,
        updates.phone !== undefined ? updates.phone.trim() : existing.phone,
        nextNationalCode,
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
    const nextFullName =
      updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName;

    this.db
      .prepare('UPDATE users SET role = ?, is_active = ?, full_name = ? WHERE id = ?')
      .run(nextRole, nextActive, nextFullName, id);

    const updated = this.findById(id);
    return updated ? toPublicUser(updated) : null;
  }

  updatePasswordHash(id: number, passwordHash: string): boolean {
    const res = this.db
      .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(passwordHash, id);
    return res.changes > 0;
  }
}
