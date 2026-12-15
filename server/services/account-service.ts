import { getServerContext } from '../db/bootstrap';
import { calculateCouponDiscount } from '../../src/shared/catalog';
import { validateEmail, validateReviewInput } from '../../src/shared/validators';
import type {
  BrandItem,
  CategoryItem,
  ContactMessage,
  FlashCampaign,
  HeroBanner,
  Product,
  Review,
  SpecOption,
  StockAlert,
  StoreSettings,
  SupportTicket,
} from '../../src/shared/types';
import type { ServiceJsonResult } from './auth-service';
import {
  notifyTelegramContactMessage,
  notifyTelegramReviewPending,
  notifyTelegramSupportTicket,
} from './telegram-notifications';

export function getPublicTaxonomyPayload(): {
  categories: CategoryItem[];
  brands: BrandItem[];
  specOptions: SpecOption[];
} {
  const { taxonomyRepo } = getServerContext();
  return {
    categories: taxonomyRepo.listCategories(false),
    brands: taxonomyRepo.listBrands(false),
    specOptions: taxonomyRepo.listSpecOptions(),
  };
}

export function getPublicCampaignsPayload(): { campaigns: FlashCampaign[] } {
  const { campaignRepo } = getServerContext();
  return { campaigns: campaignRepo.listActive() };
}

export function getPublicBannersPayload(): { banners: HeroBanner[] } {
  const { bannerRepo } = getServerContext();
  return { banners: bannerRepo.listActive() };
}

export function getPublicSettingsPayload(): { settings: StoreSettings } {
  const { settingsRepo } = getServerContext();
  return { settings: settingsRepo.getSettings() };
}

export function submitPublicContactMessage(body: unknown): ServiceJsonResult<{
  message?: ContactMessage;
  error?: string;
}> {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const { name, email, phone, subject, message } = raw;

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
  const cleanMessage = typeof message === 'string' ? message.trim() : '';

  if (cleanName.length < 2) {
    return { status: 400, body: { error: 'لطفاً نام خود را وارد کنید' } };
  }
  const emailCheck = validateEmail(typeof email === 'string' ? email : '');
  if (!emailCheck.valid) {
    return { status: 400, body: { error: emailCheck.error } };
  }
  if (cleanSubject.length < 3 || cleanMessage.length < 10) {
    return { status: 400, body: { error: 'موضوع و متن پیام باید کامل نوشته شود' } };
  }

  const { db, contactRepo } = getServerContext();
  const saved = contactRepo.create({
    name: cleanName,
    email: email as string,
    phone: typeof phone === 'string' ? phone : '',
    subject: cleanSubject,
    message: cleanMessage,
  });

  notifyTelegramContactMessage(db, saved);
  return { status: 201, body: { message: saved } };
}

export function listUserAlerts(userId: number): { alerts: StockAlert[] } {
  const { alertRepo } = getServerContext();
  return { alerts: alertRepo.listByUser(userId) };
}

export function markUserAlertsRead(userId: number, body: unknown): { alerts: StockAlert[] } {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const rawId = raw.alertId;
  const alertId =
    rawId !== undefined && Number.isInteger(Number(rawId)) && Number(rawId) > 0
      ? Number(rawId)
      : undefined;
  const { alertRepo } = getServerContext();
  alertRepo.markRead(userId, alertId);
  return { alerts: alertRepo.listByUser(userId) };
}

export function subscribeProductStockAlert(options: {
  userId: number;
  productId: number;
}): ServiceJsonResult<{ subscribed?: boolean; alerts?: StockAlert[]; error?: string }> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { productRepo, alertRepo } = getServerContext();
  const product = productRepo.findById(options.productId);
  if (!product || !product.isActive) {
    return { status: 404, body: { error: 'محصول مورد نظر یافت نشد' } };
  }
  if (product.stock > 0) {
    return {
      status: 400,
      body: { error: 'این کالا هم‌اکنون موجود است و نیاز به اطلاع‌رسانی ندارد' },
    };
  }

  alertRepo.subscribe(options.userId, options.productId);
  return {
    status: 201,
    body: {
      subscribed: true,
      alerts: alertRepo.listByUser(options.userId),
    },
  };
}

export function unsubscribeProductStockAlert(options: {
  userId: number;
  productId: number;
}): ServiceJsonResult<{ subscribed?: boolean; alerts?: StockAlert[]; error?: string }> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { alertRepo } = getServerContext();
  alertRepo.unsubscribe(options.userId, options.productId);
  return {
    status: 200,
    body: {
      subscribed: false,
      alerts: alertRepo.listByUser(options.userId),
    },
  };
}

export function listUserBookmarks(userId: number): {
  productIds: number[];
  products: Product[];
} {
  const { bookmarkRepo, productRepo } = getServerContext();
  const productIds = bookmarkRepo.listProductIdsByUser(userId);
  const products = productRepo.findManyByIds(productIds, false);
  return { productIds, products };
}

export function addUserBookmark(options: {
  userId: number;
  productId: number;
}): ServiceJsonResult<{ productIds?: number[]; bookmarked?: boolean; error?: string }> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { productRepo, bookmarkRepo } = getServerContext();
  const product = productRepo.findById(options.productId);
  if (!product || !product.isActive) {
    return { status: 404, body: { error: 'محصول یافت نشد' } };
  }

  bookmarkRepo.add(options.userId, options.productId);
  const productIds = bookmarkRepo.listProductIdsByUser(options.userId);
  return { status: 201, body: { productIds, bookmarked: true } };
}

export function removeUserBookmark(options: {
  userId: number;
  productId: number;
}): ServiceJsonResult<{ productIds?: number[]; bookmarked?: boolean; error?: string }> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { bookmarkRepo } = getServerContext();
  bookmarkRepo.remove(options.userId, options.productId);
  const productIds = bookmarkRepo.listProductIdsByUser(options.userId);
  return { status: 200, body: { productIds, bookmarked: false } };
}

export function listUserSupportTickets(userId: number): { tickets: SupportTicket[] } {
  const { supportRepo } = getServerContext();
  return { tickets: supportRepo.listByUser(userId) };
}

export function createUserSupportTicket(options: {
  userId: number;
  body: unknown;
}): ServiceJsonResult<{ ticket?: SupportTicket; error?: string }> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { subject, message } = raw;
  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
  const cleanMessage = typeof message === 'string' ? message.trim() : '';

  if (cleanSubject.length < 3 || cleanSubject.length > 140) {
    return { status: 400, body: { error: 'موضوع پیام باید بین ۳ تا ۱۴۰ کاراکتر باشد' } };
  }
  if (cleanMessage.length < 5 || cleanMessage.length > 2500) {
    return { status: 400, body: { error: 'متن پیام باید حداقل ۵ کاراکتر باشد' } };
  }

  const { db, supportRepo } = getServerContext();
  const ticket = supportRepo.create({
    userId: options.userId,
    subject: cleanSubject,
    message: cleanMessage,
  });

  notifyTelegramSupportTicket(db, { ticket });
  return { status: 201, body: { ticket } };
}

export function markUserSupportRepliesRead(userId: number): { ok: boolean } {
  const { supportRepo } = getServerContext();
  supportRepo.markUserRepliesRead(userId);
  return { ok: true };
}

export function validateCouponForUser(options: {
  userId: number;
  body: unknown;
}): ServiceJsonResult<{
  coupon?: { code: string; discountType: 'percent' | 'fixed'; discountValue: number };
  discountAmount?: number;
  error?: string;
}> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { code, subtotal } = raw;
  if (typeof code !== 'string' || !code.trim()) {
    return { status: 400, body: { error: 'کد تخفیف را وارد کنید' } };
  }

  const { couponRepo } = getServerContext();
  const coupon = couponRepo.findByCode(code);
  if (!coupon) {
    return { status: 404, body: { error: 'کد تخفیف معتبر نیست' } };
  }

  const userUsedCount = couponRepo.countUserRedemptions(coupon.id, options.userId);
  const result = calculateCouponDiscount(Number(subtotal) || 0, coupon, Date.now(), userUsedCount);
  if (!result.valid) {
    return { status: 400, body: { error: result.error } };
  }

  return {
    status: 200,
    body: {
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
      },
      discountAmount: result.discountAmount,
    },
  };
}

export function createProductReview(options: {
  userId: number;
  productId: number;
  body: unknown;
}): ServiceJsonResult<{
  review?: Review;
  product?: Product | null;
  reviews?: Review[];
  message?: string;
  error?: string;
}> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { db, productRepo, reviewRepo } = getServerContext();
  const product = productRepo.findById(options.productId);
  if (!product || !product.isActive) {
    return { status: 404, body: { error: 'محصول یافت نشد' } };
  }

  const existing = reviewRepo.findByProductAndUser(options.productId, options.userId);
  if (existing) {
    return {
      status: 409,
      body: {
        error:
          'شما قبلاً برای این محصول نظر و امتیاز ثبت کرده‌اید. می‌توانید نظر فعلی خود را ویرایش کنید.',
      },
    };
  }

  const payload = (
    options.body && typeof options.body === 'object' ? options.body : {}
  ) as Parameters<typeof validateReviewInput>[0];
  const validation = validateReviewInput(payload);
  if (!validation.valid) {
    return { status: 400, body: { error: validation.error } };
  }

  const review = reviewRepo.create({
    productId: options.productId,
    userId: options.userId,
    ...validation.normalized,
  });

  productRepo.recalculateRating(options.productId);
  const updatedProduct = productRepo.findById(options.productId);
  const reviews = reviewRepo.listByProduct(options.productId, false);
  notifyTelegramReviewPending(db, { review, productTitle: product.title });

  return {
    status: 201,
    body: {
      review,
      product: updatedProduct,
      reviews,
      message: 'دیدگاه شما ثبت شد و پس از تایید مدیریت در سایت منتشر خواهد شد.',
    },
  };
}

export function updateProductReview(options: {
  userId: number;
  productId: number;
  body: unknown;
}): ServiceJsonResult<{
  review?: Review | null;
  product?: Product | null;
  reviews?: Review[];
  message?: string;
  error?: string;
}> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { db, productRepo, reviewRepo } = getServerContext();
  const existing = reviewRepo.findByProductAndUser(options.productId, options.userId);
  if (!existing) {
    return { status: 404, body: { error: 'نظری برای ویرایش یافت نشد' } };
  }

  const payload = (
    options.body && typeof options.body === 'object' ? options.body : {}
  ) as Parameters<typeof validateReviewInput>[0];
  const validation = validateReviewInput(payload);
  if (!validation.valid) {
    return { status: 400, body: { error: validation.error } };
  }

  const review = reviewRepo.update(existing.id, validation.normalized);
  productRepo.recalculateRating(options.productId);
  const updatedProduct = productRepo.findById(options.productId);
  const reviews = reviewRepo.listByProduct(options.productId, false);
  if (review && updatedProduct) {
    notifyTelegramReviewPending(db, { review, productTitle: updatedProduct.title });
  }

  return {
    status: 200,
    body: {
      review,
      product: updatedProduct,
      reviews,
      message: 'ویرایش دیدگاه شما ثبت شد و پس از بررسی مدیریت منتشر می‌شود.',
    },
  };
}

export function deleteProductReview(options: {
  userId: number;
  productId: number;
}): ServiceJsonResult<{
  ok?: boolean;
  product?: Product | null;
  reviews?: Review[];
  error?: string;
}> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { productRepo, reviewRepo } = getServerContext();
  const existing = reviewRepo.findByProductAndUser(options.productId, options.userId);
  if (!existing) {
    return { status: 404, body: { error: 'نظری یافت نشد' } };
  }

  reviewRepo.delete(existing.id);
  productRepo.recalculateRating(options.productId);
  const updatedProduct = productRepo.findById(options.productId);
  const reviews = reviewRepo.listByProduct(options.productId, false);

  return { status: 200, body: { ok: true, product: updatedProduct, reviews } };
}
