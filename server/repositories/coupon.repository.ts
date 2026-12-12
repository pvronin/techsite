import type { DatabaseSync } from 'node:sqlite';
import type { Coupon } from '../../src/shared/types';

interface RawCouponRow {
  id: number;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  usage_limit: number | null;
  per_user_limit: number | null;
  used_count: number;
  expires_at: string | null;
  is_active: number;
  created_at: string;
}

function mapCoupon(row: RawCouponRow): Coupon {
  return {
    id: row.id,
    code: row.code,
    discountType: row.discount_type,
    discountValue: row.discount_value,
    minOrderAmount: row.min_order_amount,
    maxDiscountAmount: row.max_discount_amount,
    usageLimit: row.usage_limit,
    perUserLimit: row.per_user_limit ?? null,
    usedCount: row.used_count,
    expiresAt: row.expires_at,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

export class SqliteCouponRepository {
  constructor(private readonly db: DatabaseSync) {}

  listAll(): Coupon[] {
    const rows = this.db
      .prepare('SELECT * FROM coupons ORDER BY created_at DESC')
      .all() as unknown as RawCouponRow[];
    return rows.map(mapCoupon);
  }

  findByCode(code: string): Coupon | null {
    const row = this.db
      .prepare('SELECT * FROM coupons WHERE code = ? LIMIT 1')
      .get(code.trim().toUpperCase()) as unknown as RawCouponRow | undefined;
    return row ? mapCoupon(row) : null;
  }

  create(input: {
    code: string;
    discountType: 'percent' | 'fixed';
    discountValue: number;
    minOrderAmount: number;
    maxDiscountAmount: number | null;
    usageLimit: number | null;
    perUserLimit?: number | null;
    expiresAt: string | null;
  }): Coupon {
    const now = new Date().toISOString();
    const cleanCode = input.code.trim().toUpperCase();
    const res = this.db
      .prepare(
        `INSERT INTO coupons (
          code, discount_type, discount_value, min_order_amount,
          max_discount_amount, usage_limit, per_user_limit, used_count, expires_at, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?)`
      )
      .run(
        cleanCode,
        input.discountType,
        Math.round(input.discountValue),
        Math.max(0, Math.round(input.minOrderAmount)),
        input.maxDiscountAmount !== null ? Math.round(input.maxDiscountAmount) : null,
        input.usageLimit !== null ? Math.max(1, Math.round(input.usageLimit)) : null,
        input.perUserLimit !== undefined && input.perUserLimit !== null
          ? Math.max(1, Math.round(input.perUserLimit))
          : null,
        input.expiresAt,
        now
      );

    const created = this.db
      .prepare('SELECT * FROM coupons WHERE id = ? LIMIT 1')
      .get(Number(res.lastInsertRowid)) as unknown as RawCouponRow;
    return mapCoupon(created);
  }

  countUserRedemptions(couponId: number, userId: number): number {
    const row = this.db
      .prepare(
        'SELECT COUNT(*) as cnt FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?'
      )
      .get(couponId, userId) as { cnt: number };
    return row?.cnt || 0;
  }

  recordRedemption(couponId: number, userId: number, orderId: number): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO coupon_redemptions (coupon_id, user_id, order_id, created_at) VALUES (?, ?, ?, ?)'
      )
      .run(couponId, userId, orderId, now);
  }

  incrementUsage(id: number): void {
    this.db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(id);
  }

  toggleActive(id: number, isActive: boolean): void {
    this.db.prepare('UPDATE coupons SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
  }

  delete(id: number): boolean {
    const res = this.db.prepare('DELETE FROM coupons WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }
}
