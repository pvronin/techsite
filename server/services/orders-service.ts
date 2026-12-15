import crypto from 'node:crypto';
import { getServerContext } from '../db/bootstrap';
import { withTransaction } from '../db/sqlite';
import { invalidateStoreCache } from '../utils/cache';
import { revalidateStorefrontCache } from '../utils/revalidate';
import { normalizeOrderItems } from '../utils/order-items';
import {
  calculateCouponDiscount,
  calculateShippingCost,
  getEffectivePrice,
} from '../../src/shared/catalog';
import { validateNationalCode } from '../../src/shared/validators';
import type {
  DeliveryMethod,
  Order,
  PaginatedResult,
  PaymentMethod,
  UserProfile,
} from '../../src/shared/types';
import { notifyTelegramLowStock, notifyTelegramOrderCreated } from './telegram-notifications';

export function listCustomerOrders(options: {
  userId: number;
  page?: number;
  pageSize?: number;
}): PaginatedResult<Order> {
  const { orderRepo } = getServerContext();
  return orderRepo.listPaginatedByUser(options.userId, {
    page: Number.isFinite(options.page) ? options.page : 1,
    pageSize: Number.isFinite(options.pageSize) ? options.pageSize : 10,
  });
}

export function createCustomerOrder(options: { user: UserProfile; body: unknown }): {
  status: number;
  body: { order?: Order; error?: string };
} {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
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
  } = raw;

  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return {
      status: 400,
      body: { error: 'سبد خرید خالی است یا تعداد ردیف‌های آن بیش از حد مجاز است' },
    };
  }

  const normalizedItems = normalizeOrderItems(items);
  if (!normalizedItems) {
    return { status: 400, body: { error: 'یک یا چند ردیف سبد خرید نامعتبر است' } };
  }

  const resolvedDelivery: DeliveryMethod =
    deliveryMethod === 'in_person' ? 'in_person' : 'delivery';
  const cleanName = typeof customerName === 'string' ? customerName.trim() : '';
  const cleanPhone = typeof customerPhone === 'string' ? customerPhone.trim() : '';
  const rawNationalInput =
    typeof customerNationalCode === 'string' && customerNationalCode.trim()
      ? customerNationalCode
      : options.user.nationalCode || '';
  const nationalCheck = validateNationalCode(rawNationalInput, { required: false });
  if (!nationalCheck.valid) {
    return { status: 400, body: { error: nationalCheck.error } };
  }

  const cleanCity =
    resolvedDelivery === 'in_person'
      ? (typeof shippingCity === 'string' && shippingCity.trim()) || 'مشهد (تحویل حضوری)'
      : typeof shippingCity === 'string'
        ? shippingCity.trim()
        : '';
  const cleanAddress =
    resolvedDelivery === 'in_person'
      ? (typeof shippingAddress === 'string' && shippingAddress.trim()) ||
        'تحویل حضوری در فروشگاه آواتک'
      : typeof shippingAddress === 'string'
        ? shippingAddress.trim()
        : '';
  const cleanPostal = typeof postalCode === 'string' ? postalCode.trim() : '';

  if (
    typeof paymentMethod !== 'string' ||
    !['online', 'cod', 'in_person'].includes(paymentMethod)
  ) {
    return { status: 400, body: { error: 'روش پرداخت انتخاب‌شده معتبر نیست' } };
  }
  if (paymentMethod === 'in_person' && resolvedDelivery !== 'in_person') {
    return { status: 400, body: { error: 'پرداخت حضوری فقط برای تحویل حضوری قابل انتخاب است' } };
  }
  const method = paymentMethod as PaymentMethod;

  if (cleanName.length < 2 || cleanPhone.length < 8) {
    return { status: 400, body: { error: 'لطفاً نام و شماره تماس معتبر وارد کنید' } };
  }

  if (resolvedDelivery === 'delivery' && (cleanCity.length < 2 || cleanAddress.length < 6)) {
    return { status: 400, body: { error: 'لطفاً شهر و نشانی کامل ارسال را وارد کنید' } };
  }

  const { db, orderRepo, productRepo, inventoryRepo, settingsRepo, couponRepo } =
    getServerContext();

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

      for (const { productId, quantity } of normalizedItems) {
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
        const userUsedCount = couponRepo.countUserRedemptions(coupon.id, options.user.id);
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
          actorId: options.user.id,
          previousStock: item.previousStock,
          newStock: nextStock,
          reason: `کسر موجودی بابت ثبت سفارش ${orderNumber}`,
        });
      }

      const order = orderRepo.createOrder({
        orderNumber,
        userId: options.user.id,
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
        couponRepo.recordRedemption(appliedCouponId, options.user.id, order.id);
      }

      return order;
    });

    invalidateStoreCache();
    revalidateStorefrontCache();

    notifyTelegramOrderCreated(db, createdOrder);
    for (const item of normalizedItems) {
      const updatedProd = productRepo.findById(item.productId);
      if (updatedProd) {
        notifyTelegramLowStock(db, {
          product: updatedProd,
          previousStock: updatedProd.stock + item.quantity,
        });
      }
    }

    return { status: 201, body: { order: createdOrder } };
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.startsWith('OUT_OF_STOCK:')) {
      return {
        status: 409,
        body: { error: `موجودی کالای «${message.split(':')[1]}» کافی نیست` },
      };
    }
    if (message.startsWith('COUPON_INVALID:')) {
      return { status: 400, body: { error: message.slice('COUPON_INVALID:'.length) } };
    }
    if (message === 'INVALID_ITEM' || message.startsWith('PRODUCT_NOT_FOUND:')) {
      return { status: 400, body: { error: 'یک یا چند کالای سبد خرید نامعتبر است' } };
    }
    return { status: 500, body: { error: 'خطا در ثبت سفارش' } };
  }
}
