import crypto from 'node:crypto';
import { Router } from '../next/mini-router';
import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from '../db/sqlite';
import { SqliteOrderRepository } from '../repositories/order.repository';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteInventoryRepository } from '../repositories/inventory.repository';
import { SqliteSettingsRepository } from '../repositories/settings.repository';
import { SqliteCouponRepository } from '../repositories/coupon.repository';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  calculateCouponDiscount,
  calculateShippingCost,
  getEffectivePrice,
} from '../../src/shared/catalog';
import { validateNationalCode } from '../../src/shared/validators';
import { createCustomerOrder, listCustomerOrders } from '../services/orders-service';

export function createOrdersRouter(
  db: DatabaseSync,
  orderRepo: SqliteOrderRepository,
  productRepo: SqliteProductRepository,
  inventoryRepo: SqliteInventoryRepository,
  settingsRepo: SqliteSettingsRepository,
  couponRepo: SqliteCouponRepository
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/my', (req: AuthenticatedRequest, res) => {
    const page = Number(req.query.page);
    const pageSize = Number(req.query.pageSize);
    res.json(
      listCustomerOrders({
        userId: req.user!.id,
        page: Number.isFinite(page) ? page : 1,
        pageSize: Number.isFinite(pageSize) ? pageSize : 10,
      })
    );
  });

  router.post('/validate-coupon', (req: AuthenticatedRequest, res) => {
    const { code, subtotal } = req.body || {};
    if (typeof code !== 'string' || !code.trim()) {
      res.status(400).json({ error: 'کد تخفیف را وارد کنید' });
      return;
    }

    const coupon = couponRepo.findByCode(code);
    if (!coupon) {
      res.status(404).json({ error: 'کد تخفیف معتبر نیست' });
      return;
    }

    const userUsedCount = couponRepo.countUserRedemptions(coupon.id, req.user!.id);
    const result = calculateCouponDiscount(
      Number(subtotal) || 0,
      coupon,
      Date.now(),
      userUsedCount
    );
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
      },
      discountAmount: result.discountAmount,
    });
  });

  router.post('/', (req: AuthenticatedRequest, res) => {
    const result = createCustomerOrder({ user: req.user!, body: req.body });
    res.status(result.status).json(result.body);
  });

  return router;
}
