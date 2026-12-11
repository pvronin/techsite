import crypto from 'node:crypto';
import { Router } from 'express';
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
import type { DeliveryMethod, PaymentMethod } from '../../src/shared/types';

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
    const orders = orderRepo.listByUser(req.user!.id);
    res.json({ orders });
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
    const result = calculateCouponDiscount(Number(subtotal) || 0, coupon, Date.now(), userUsedCount);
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
    const {
      customerName,
      customerPhone,
      customerNationalCode,
      shippingCity,
      shippingAddress,
      postalCode,
      paymentMethod,
      deliveryMethod,
      couponCode,
      notes,
      items,
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      res.status(400).json({ error: 'سبد خرید خالی است یا تعداد ردیف‌های آن بیش از حد مجاز است' });
      return;
    }

    // Merge repeated product IDs before checking stock. Otherwise duplicate rows
    // could each pass against the same original stock value.
    const requestedQuantities = new Map<number, number>();
    for (const rawItem of items) {
      const productId = Number(rawItem?.productId);
      const quantity = Number(rawItem?.quantity);
      if (!Number.isSafeInteger(productId) || productId <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0) {
        res.status(400).json({ error: 'یک یا چند ردیف سبد خرید نامعتبر است' });
        return;
      }
      const combined = (requestedQuantities.get(productId) || 0) + quantity;
      if (!Number.isSafeInteger(combined)) {
        res.status(400).json({ error: 'تعداد کالای درخواستی بیش از حد مجاز است' });
        return;
      }
      requestedQuantities.set(productId, combined);
    }

    const resolvedDelivery: DeliveryMethod = deliveryMethod === 'in_person' ? 'in_person' : 'delivery';
    const cleanName = typeof customerName === 'string' ? customerName.trim() : '';
    const cleanPhone = typeof customerPhone === 'string' ? customerPhone.trim() : '';
    const rawNationalInput =
      typeof customerNationalCode === 'string' && customerNationalCode.trim()
        ? customerNationalCode
        : req.user!.nationalCode || '';
    const nationalCheck = validateNationalCode(rawNationalInput, { required: false });
    if (!nationalCheck.valid) {
      res.status(400).json({ error: nationalCheck.error });
      return;
    }

    const cleanCity =
      resolvedDelivery === 'in_person'
        ? (typeof shippingCity === 'string' && shippingCity.trim()) || 'مشهد (تحویل حضوری)'
        : typeof shippingCity === 'string'
        ? shippingCity.trim()
        : '';
    const cleanAddress =
      resolvedDelivery === 'in_person'
        ? (typeof shippingAddress === 'string' && shippingAddress.trim()) || 'تحویل حضوری در فروشگاه آواتک'
        : typeof shippingAddress === 'string'
        ? shippingAddress.trim()
        : '';
    const cleanPostal = typeof postalCode === 'string' ? postalCode.trim() : '';

    if (!['online', 'cod', 'in_person'].includes(paymentMethod)) {
      res.status(400).json({ error: 'روش پرداخت انتخاب‌شده معتبر نیست' });
      return;
    }
    if (paymentMethod === 'in_person' && resolvedDelivery !== 'in_person') {
      res.status(400).json({ error: 'پرداخت حضوری فقط برای تحویل حضوری قابل انتخاب است' });
      return;
    }
    const method: PaymentMethod = paymentMethod as PaymentMethod;

    if (cleanName.length < 2 || cleanPhone.length < 8) {
      res.status(400).json({ error: 'لطفاً نام و شماره تماس معتبر وارد کنید' });
      return;
    }

    if (resolvedDelivery === 'delivery' && (cleanCity.length < 2 || cleanAddress.length < 6)) {
      res.status(400).json({ error: 'لطفاً شهر و نشانی کامل ارسال را وارد کنید' });
      return;
    }

    try {
      const createdOrder = withTransaction(db, () => {
        let subtotal = 0;
        const resolvedItems: Array<{
          productId: number;
          productTitle: string;
          productSku: string;
          unitPrice: number;
          quantity: number;
          previousStock: number;
        }> = [];

        for (const [productId, quantity] of requestedQuantities) {
          const product = productRepo.findById(productId);
          if (!product || !product.isActive) {
            throw new Error(`PRODUCT_NOT_FOUND:${productId}`);
          }
          if (product.stock < quantity) {
            throw new Error(`OUT_OF_STOCK:${product.title}`);
          }

          const unitPrice = getEffectivePrice(product);
          subtotal += unitPrice * quantity;
          resolvedItems.push({
            productId: product.id,
            productTitle: product.title,
            productSku: product.sku,
            unitPrice,
            quantity,
            previousStock: product.stock,
          });
        }

        let appliedCouponId: number | null = null;
        let appliedCouponCode: string | null = null;
        let discountAmount = 0;
        if (typeof couponCode === 'string' && couponCode.trim()) {
          const coupon = couponRepo.findByCode(couponCode);
          if (!coupon) {
            throw new Error('COUPON_INVALID:کد تخفیف معتبر نیست');
          }
          const userUsedCount = couponRepo.countUserRedemptions(coupon.id, req.user!.id);
          const check = calculateCouponDiscount(subtotal, coupon, Date.now(), userUsedCount);
          if (!check.valid) {
            throw new Error(`COUPON_INVALID:${check.error}`);
          }
          appliedCouponId = coupon.id;
          appliedCouponCode = coupon.code;
          discountAmount = check.discountAmount;
          couponRepo.incrementUsage(coupon.id);
        }

        const discountedSubtotal = Math.max(0, subtotal - discountAmount);
        const settings = settingsRepo.getSettings();
        const shippingCost = calculateShippingCost(
          discountedSubtotal,
          settings.freeShippingThreshold,
          settings.shippingFee,
          cleanCity,
          resolvedDelivery
        );
        const totalAmount = discountedSubtotal + shippingCost;
        const orderNumber = `AVA-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;

        for (const item of resolvedItems) {
          const nextStock = item.previousStock - item.quantity;
          productRepo.updateInventoryFields(item.productId, nextStock);
          inventoryRepo.recordLog({
            productId: item.productId,
            actorId: req.user!.id,
            previousStock: item.previousStock,
            newStock: nextStock,
            reason: `کسر موجودی بابت ثبت سفارش ${orderNumber}`,
          });
        }

        const order = orderRepo.createOrder({
          orderNumber,
          userId: req.user!.id,
          customerName: cleanName,
          customerPhone: cleanPhone,
          customerNationalCode: nationalCheck.normalized,
          shippingCity: cleanCity,
          shippingAddress: cleanAddress,
          postalCode: cleanPostal,
          paymentMethod: method,
          deliveryMethod: resolvedDelivery,
          couponCode: appliedCouponCode,
          discountAmount,
          shippingCost,
          totalAmount,
          notes: typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 400) : null,
          items: resolvedItems,
        });

        if (appliedCouponId !== null) {
          couponRepo.recordRedemption(appliedCouponId, req.user!.id, order.id);
        }

        return order;
      });

      res.status(201).json({ order: createdOrder });
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.startsWith('OUT_OF_STOCK:')) {
        res.status(409).json({ error: `موجودی کالای «${message.split(':')[1]}» کافی نیست` });
        return;
      }
      if (message.startsWith('COUPON_INVALID:')) {
        res.status(400).json({ error: message.slice('COUPON_INVALID:'.length) });
        return;
      }
      if (message === 'INVALID_ITEM' || message.startsWith('PRODUCT_NOT_FOUND:')) {
        res.status(400).json({ error: 'یک یا چند کالای سبد خرید نامعتبر است' });
        return;
      }
      res.status(500).json({ error: 'خطا در ثبت سفارش' });
    }
  });

  return router;
}
