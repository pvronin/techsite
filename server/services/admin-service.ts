import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ENV, getPublicOrigin } from '../config/env';
import { getServerContext } from '../db/bootstrap';
import { asyncSqliteBatch } from '../db/async-sqlite';
import { withTransaction } from '../db/sqlite';
import { hashPassword } from '../utils/crypto';
import {
  isSafeAssetUrl,
  validateEmail,
  validatePasswordStrength,
  validateUsername,
} from '../../src/shared/validators';
import { calculateMarginPercentFromPrices, resolveProductPricing } from '../../src/shared/catalog';
import { escapeTelegramHtml } from '../../src/shared/telegram';
import type {
  AdminOverviewStats,
  AdminProductSortField,
  AdminReviewRatingBand,
  AdminReviewSortOption,
  AdminStockFilter,
  AuditLog,
  BrandItem,
  CategoryItem,
  ContactMessage,
  Coupon,
  FlashCampaign,
  HeroBanner,
  InventoryLog,
  Order,
  OrderStatus,
  PaginatedResult,
  Product,
  ProductCategory,
  ProductSpecs,
  Review,
  ReviewModerationStatus,
  SalesAnalytics,
  SpecOption,
  SpecOptionType,
  StoreSettings,
  SupportTicket,
  UserProfile,
  UserRole,
} from '../../src/shared/types';
import type { ServiceJsonResult } from './auth-service';
import {
  describeAdminProductChange,
  formatFaNumber,
  formatFaSignedNumber,
  formatToman,
  ROLE_FA,
} from './telegram-formatters';
import {
  notifyTelegramChannelCampaign,
  notifyTelegramChannelCoupon,
  notifyTelegramDangerousChange,
  notifyTelegramLowStock,
  notifyTelegramOrderStatusChanged,
  notifyTelegramRestockedToUsers,
} from './telegram-notifications';

const VALID_ROLES: UserRole[] = ['customer', 'warehouse_keeper', 'admin'];
const VALID_SPEC_TYPES: SpecOptionType[] = ['processor', 'ram', 'storage', 'display', 'gpu'];
const VALID_ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
];

const UPLOADS_DIR = path.resolve(process.cwd(), 'data/uploads');

function writeAudit(
  actor: UserProfile,
  action: string,
  entityType: string,
  entityId: string | number | null,
  summary: string
): void {
  const { auditRepo } = getServerContext();
  auditRepo.record({
    actorId: actor.id,
    actorName: actor.fullName || actor.username,
    actorUsername: actor.username,
    action,
    entityType,
    entityId,
    summary,
  });
}

function buildSalesAnalyticsFromRows(
  validOrders: Array<{ total_amount: number; status: OrderStatus; created_at: string }>,
  topProducts: SalesAnalytics['topProducts'],
  categoryBreakdown: SalesAnalytics['categoryBreakdown'],
  statusBreakdown: SalesAnalytics['statusBreakdown']
): SalesAnalytics {
  const totalRevenue = validOrders.reduce((acc, o) => acc + (o.total_amount || 0), 0);
  const averageOrderValue =
    validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
  const deliveredOrders = validOrders.filter((o) => o.status === 'delivered').length;

  const dailyMap = new Map<string, { revenue: number; orders: number }>();
  const today = new Date();
  const dailyKeys: string[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86400_000);
    const key = d.toISOString().slice(0, 10);
    dailyKeys.push(key);
    dailyMap.set(key, { revenue: 0, orders: 0 });
  }
  for (const o of validOrders) {
    const dayKey = (o.created_at || '').slice(0, 10);
    const bucket = dailyMap.get(dayKey);
    if (bucket) {
      bucket.revenue += o.total_amount || 0;
      bucket.orders += 1;
    }
  }
  const dailySales = dailyKeys.map((date) => {
    const bucket = dailyMap.get(date) || { revenue: 0, orders: 0 };
    let label = date.slice(5);
    try {
      label = new Intl.DateTimeFormat('fa-IR', { month: 'numeric', day: 'numeric' }).format(
        new Date(date)
      );
    } catch {
      // fallback
    }
    return { date, label, revenue: bucket.revenue, orders: bucket.orders };
  });

  const monthKeys: string[] = [];
  const monthlyMap = new Map<string, { revenue: number; orders: number }>();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    monthKeys.push(key);
    monthlyMap.set(key, { revenue: 0, orders: 0 });
  }
  for (const o of validOrders) {
    const mKey = (o.created_at || '').slice(0, 7);
    const bucket = monthlyMap.get(mKey);
    if (bucket) {
      bucket.revenue += o.total_amount || 0;
      bucket.orders += 1;
    }
  }
  const monthlySales = monthKeys.map((month) => {
    const bucket = monthlyMap.get(month) || { revenue: 0, orders: 0 };
    let label = month;
    try {
      label = new Intl.DateTimeFormat('fa-IR', { year: '2-digit', month: 'short' }).format(
        new Date(`${month}-15T00:00:00Z`)
      );
    } catch {
      // fallback
    }
    return { month, label, revenue: bucket.revenue, orders: bucket.orders };
  });

  return {
    averageOrderValue,
    deliveredOrders,
    dailySales,
    monthlySales,
    topProducts,
    categoryBreakdown,
    statusBreakdown,
  };
}

export async function getAdminOverviewStats(): Promise<{ stats: AdminOverviewStats }> {
  if (ENV.SQLITE_DB_PATH !== ':memory:') {
    getServerContext();
    const [
      productCounts,
      orderCounts,
      userCount,
      reviewStats,
      supportCount,
      contactCount,
      returnsCount,
      validOrders,
      topProducts,
      categoryBreakdown,
      statusBreakdown,
    ] = await asyncSqliteBatch<
      [
        { totalProducts: number; lowStockProducts: number; outOfStockProducts: number } | null,
        { totalRevenue: number; totalOrders: number; pendingOrders: number } | null,
        { cnt: number } | null,
        { totalReviews: number; pendingReviews: number } | null,
        { cnt: number } | null,
        { cnt: number } | null,
        { cnt: number } | null,
        Array<{ total_amount: number; status: OrderStatus; created_at: string }>,
        SalesAnalytics['topProducts'],
        SalesAnalytics['categoryBreakdown'],
        SalesAnalytics['statusBreakdown'],
      ]
    >([
      {
        op: 'get',
        sql: `SELECT COUNT(*) AS totalProducts,
                COALESCE(SUM(CASE WHEN stock > 0 AND stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS lowStockProducts,
                COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS outOfStockProducts
              FROM products`,
      },
      {
        op: 'get',
        sql: `SELECT COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS totalRevenue,
                COUNT(*) AS totalOrders,
                COALESCE(SUM(CASE WHEN status IN ('pending', 'processing') THEN 1 ELSE 0 END), 0) AS pendingOrders
              FROM orders`,
      },
      { op: 'get', sql: 'SELECT COUNT(*) AS cnt FROM users' },
      {
        op: 'get',
        sql: `SELECT COUNT(*) AS totalReviews,
                COALESCE(SUM(CASE WHEN moderation_status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingReviews
              FROM reviews`,
      },
      {
        op: 'get',
        sql: "SELECT COUNT(*) AS cnt FROM support_messages WHERE status = 'open'",
      },
      {
        op: 'get',
        sql: "SELECT COUNT(*) AS cnt FROM contact_messages WHERE status = 'new'",
      },
      {
        op: 'get',
        sql: "SELECT COUNT(*) AS cnt FROM return_requests WHERE status NOT IN ('refunded', 'resolved', 'rejected', 'cancelled')",
      },
      {
        op: 'all',
        sql: "SELECT total_amount, status, created_at FROM orders WHERE status != 'cancelled'",
      },
      {
        op: 'all',
        sql: `SELECT oi.product_id AS productId,
                MAX(oi.product_title) AS title,
                MAX(oi.product_sku) AS sku,
                COALESCE(MAX(p.category), 'other') AS category,
                SUM(oi.quantity) AS unitsSold,
                SUM(oi.unit_price * oi.quantity) AS revenue
              FROM order_items oi
              JOIN orders o ON o.id = oi.order_id
              LEFT JOIN products p ON p.id = oi.product_id
              WHERE o.status != 'cancelled'
              GROUP BY oi.product_id
              ORDER BY revenue DESC, unitsSold DESC
              LIMIT 6`,
      },
      {
        op: 'all',
        sql: `SELECT COALESCE(p.category, 'other') AS category,
                SUM(oi.quantity) AS unitsSold,
                SUM(oi.unit_price * oi.quantity) AS revenue
              FROM order_items oi
              JOIN orders o ON o.id = oi.order_id
              LEFT JOIN products p ON p.id = oi.product_id
              WHERE o.status != 'cancelled'
              GROUP BY COALESCE(p.category, 'other')
              ORDER BY revenue DESC`,
      },
      {
        op: 'all',
        sql: 'SELECT status, COUNT(*) AS count FROM orders GROUP BY status ORDER BY count DESC',
      },
    ]);

    return {
      stats: {
        totalRevenue: orderCounts?.totalRevenue || 0,
        totalOrders: orderCounts?.totalOrders || 0,
        pendingOrders: orderCounts?.pendingOrders || 0,
        totalProducts: productCounts?.totalProducts || 0,
        lowStockProducts: productCounts?.lowStockProducts || 0,
        outOfStockProducts: productCounts?.outOfStockProducts || 0,
        totalUsers: userCount?.cnt || 0,
        totalReviews: reviewStats?.totalReviews || 0,
        pendingReviews: reviewStats?.pendingReviews || 0,
        openSupportTickets: supportCount?.cnt || 0,
        unreadContactMessages: contactCount?.cnt || 0,
        openReturnsCount: returnsCount?.cnt || 0,
        analytics: buildSalesAnalyticsFromRows(
          validOrders || [],
          topProducts || [],
          categoryBreakdown || [],
          statusBreakdown || []
        ),
      },
    };
  }

  const { productRepo, orderRepo, userRepo, reviewRepo, supportRepo, contactRepo, returnRepo } =
    getServerContext();
  const productCounts = productRepo.getOverviewCounts();
  const orderCounts = orderRepo.getOverviewCounts();

  return {
    stats: {
      totalRevenue: orderCounts.totalRevenue,
      totalOrders: orderCounts.totalOrders,
      pendingOrders: orderCounts.pendingOrders,
      totalProducts: productCounts.totalProducts,
      lowStockProducts: productCounts.lowStockProducts,
      outOfStockProducts: productCounts.outOfStockProducts,
      totalUsers: userRepo.countAll(),
      totalReviews: reviewRepo.countAll(),
      pendingReviews: reviewRepo.countPending(),
      openSupportTickets: supportRepo.countOpen(),
      unreadContactMessages: contactRepo.countUnread(),
      openReturnsCount: returnRepo.countOpen(),
      analytics: orderRepo.getSalesAnalytics(),
    },
  };
}

export async function uploadAdminProductImage(
  body: unknown
): Promise<ServiceJsonResult<{ url?: string; error?: string }>> {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const { dataUrl } = raw;
  if (typeof dataUrl !== 'string') {
    return { status: 400, body: { error: 'فایل تصویر ارسال نشده است' } };
  }

  const match = /^data:(image\/(?:jpeg|jpg|png|webp|avif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    return { status: 400, body: { error: 'فقط فرمت‌های JPG، PNG، WebP و AVIF مجاز هستند' } };
  }

  const mime = match[1];
  const rawBuffer = Buffer.from(match[2], 'base64');
  if (rawBuffer.length > 2.5 * 1024 * 1024) {
    return { status: 400, body: { error: 'حجم تصویر نباید بیشتر از ۲.۵ مگابایت باشد' } };
  }

  let outputBuffer: Buffer = rawBuffer;
  let ext =
    mime === 'image/png'
      ? 'png'
      : mime === 'image/webp'
        ? 'webp'
        : mime === 'image/avif'
          ? 'avif'
          : 'jpg';

  if (mime !== 'image/avif') {
    try {
      const converted = await sharp(rawBuffer)
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer();
      if (converted.length > 0 && (mime !== 'image/webp' || converted.length <= rawBuffer.length)) {
        outputBuffer = converted;
        ext = 'webp';
      }
    } catch {
      // Keep original validated buffer if conversion fails
    }
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const filename = `prod_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return { status: 400, body: { error: 'مسیر ذخیره نامعتبر است' } };
  }

  await fs.writeFile(targetPath, outputBuffer);
  return { status: 201, body: { url: `/uploads/${filename}` } };
}

export function listAdminProducts(params: URLSearchParams): PaginatedResult<Product> {
  const allowedSorts: AdminProductSortField[] = [
    'title',
    'sku',
    'category',
    'price',
    'stock',
    'rating',
    'createdAt',
  ];
  const allowedStock: AdminStockFilter[] = ['all', 'in_stock', 'low', 'out'];
  const rawSortBy = (params.get('sortBy') || 'createdAt') as AdminProductSortField;
  const rawStockFilter = (params.get('stockFilter') || 'all') as AdminStockFilter;

  const { productRepo } = getServerContext();
  return productRepo.listPaginatedForAdmin({
    search: params.get('search') || '',
    stockFilter: allowedStock.includes(rawStockFilter) ? rawStockFilter : 'all',
    sortBy: allowedSorts.includes(rawSortBy) ? rawSortBy : 'createdAt',
    sortDir: params.get('sortDir') === 'asc' ? 'asc' : 'desc',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export function createAdminProduct(options: {
  actor: UserProfile;
  body: unknown;
}): ServiceJsonResult<{ product?: Product; error?: string }> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const {
    sku,
    title,
    subtitle,
    description,
    category,
    brand,
    pricingMode,
    price,
    costPrice,
    profitMarginPercent,
    discountPrice,
    stock,
    lowStockThreshold,
    warehouseLocation,
    images,
    imageUrl,
    specs,
    isFeatured,
    isActive,
  } = raw;

  if (typeof sku !== 'string' || !sku.trim() || typeof title !== 'string' || !title.trim()) {
    return { status: 400, body: { error: 'کد کالا (SKU) و عنوان محصول الزامی است' } };
  }

  const { taxonomyRepo, productRepo, inventoryRepo } = getServerContext();
  const validCategories = taxonomyRepo.listCategories(true).map((c) => c.slug);
  if (typeof category !== 'string' || !validCategories.includes(category)) {
    return { status: 400, body: { error: 'دسته‌بندی انتخاب‌شده معتبر نیست' } };
  }

  if (typeof brand !== 'string' || !brand.trim()) {
    return { status: 400, body: { error: 'انتخاب برند محصول الزامی است' } };
  }

  const pricing = resolveProductPricing({
    pricingMode,
    price,
    costPrice,
    profitMarginPercent,
  });
  if (!pricing.ok) {
    return { status: 400, body: { error: pricing.error } };
  }

  if (productRepo.findBySku(sku)) {
    return { status: 409, body: { error: 'کد کالا (SKU) تکراری است' } };
  }

  const candidateImages = Array.isArray(images)
    ? images.filter((u): u is string => typeof u === 'string' && isSafeAssetUrl(u))
    : typeof imageUrl === 'string' && isSafeAssetUrl(imageUrl)
      ? [imageUrl]
      : [];

  if (candidateImages.length < 2) {
    return { status: 400, body: { error: 'هر محصول باید حداقل ۲ تصویر معتبر داشته باشد' } };
  }

  const slugBase = title
    .trim()
    .toLowerCase()
    .replace(/[^\w\u0600-\u06FF-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const slug = `${slugBase || sku.trim().toLowerCase()}-${Date.now().toString(36)}`;

  let parsedDiscount: number | null = null;
  if (discountPrice !== undefined && discountPrice !== null && discountPrice !== '') {
    const discountNum = Number(discountPrice);
    if (!Number.isFinite(discountNum) || discountNum < 0) {
      return { status: 400, body: { error: 'قیمت با تخفیف معتبر نیست' } };
    }
    if (discountNum > 0) {
      if (Math.round(discountNum) >= pricing.price) {
        return {
          status: 400,
          body: { error: 'قیمت با تخفیف باید کمتر از قیمت نهایی فروش باشد' },
        };
      }
      parsedDiscount = Math.round(discountNum);
    }
  }

  const created = productRepo.create({
    sku,
    slug,
    title,
    subtitle: typeof subtitle === 'string' ? subtitle : '',
    description: typeof description === 'string' ? description : '',
    category: category as ProductCategory,
    brand,
    price: pricing.price,
    discountPrice: parsedDiscount,
    costPrice: pricing.costPrice,
    profitMarginPercent: pricing.profitMarginPercent,
    stock: Number.isFinite(Number(stock)) ? Number(stock) : 0,
    lowStockThreshold: Number.isFinite(Number(lowStockThreshold)) ? Number(lowStockThreshold) : 5,
    warehouseLocation: typeof warehouseLocation === 'string' ? warehouseLocation : 'A-01',
    images: candidateImages,
    specs: specs && typeof specs === 'object' ? (specs as ProductSpecs) : {},
    isFeatured: Boolean(isFeatured),
    isActive: isActive !== false,
  });

  inventoryRepo.recordLog({
    productId: created.id,
    actorId: options.actor.id,
    previousStock: 0,
    newStock: created.stock,
    reason: 'تعریف محصول جدید در پنل مدیریت',
  });

  writeAudit(
    options.actor,
    'create',
    'product',
    created.id,
    `ایجاد محصول جدید «${created.title}» (${created.sku})`
  );

  return { status: 201, body: { product: created } };
}

export function updateAdminProduct(options: {
  actor: UserProfile;
  productId: number;
  body: unknown;
}): ServiceJsonResult<{ product?: Product | null; error?: string }> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { db, productRepo, taxonomyRepo, inventoryRepo, alertRepo } = getServerContext();
  const existing = productRepo.findByIdForAdmin(options.productId);
  if (!existing) {
    return { status: 404, body: { error: 'محصول یافت نشد' } };
  }

  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  if (body.category !== undefined) {
    const validCategories = taxonomyRepo.listCategories(true).map((c) => c.slug);
    if (typeof body.category !== 'string' || !validCategories.includes(body.category)) {
      return { status: 400, body: { error: 'دسته‌بندی نامعتبر است' } };
    }
  }

  let nextImages: string[] | undefined;
  if (body.images !== undefined) {
    if (!Array.isArray(body.images)) {
      return { status: 400, body: { error: 'لیست تصاویر نامعتبر است' } };
    }
    const clean = body.images.filter(
      (u: unknown): u is string => typeof u === 'string' && isSafeAssetUrl(u)
    );
    if (clean.length < 2) {
      return { status: 400, body: { error: 'هر محصول باید حداقل ۲ تصویر معتبر داشته باشد' } };
    }
    nextImages = clean;
  }

  const pricingTouched =
    'pricingMode' in body ||
    'price' in body ||
    'costPrice' in body ||
    'profitMarginPercent' in body;

  let nextPrice: number | undefined;
  let nextCostPrice: number | null | undefined;
  let nextProfitMarginPercent: number | null | undefined;

  if (pricingTouched) {
    const modeInput =
      body.pricingMode === 'cost_plus' || body.pricingMode === 'direct'
        ? body.pricingMode
        : existing.costPrice && existing.profitMarginPercent !== null && body.price === undefined
          ? 'cost_plus'
          : 'direct';

    const pricing = resolveProductPricing({
      pricingMode: modeInput,
      price: body.price !== undefined ? body.price : existing.price,
      costPrice:
        'costPrice' in body
          ? body.costPrice
          : modeInput === 'cost_plus'
            ? existing.costPrice
            : null,
      profitMarginPercent:
        'profitMarginPercent' in body
          ? body.profitMarginPercent
          : modeInput === 'cost_plus'
            ? existing.profitMarginPercent
            : null,
    });
    if (!pricing.ok) {
      return { status: 400, body: { error: pricing.error } };
    }
    nextPrice = pricing.price;
    nextCostPrice = pricing.costPrice;
    nextProfitMarginPercent = pricing.profitMarginPercent;
  }

  const effectiveFinalPrice = nextPrice ?? existing.price;
  let nextDiscountPrice: number | null | undefined;
  if (body.discountPrice !== undefined) {
    if (body.discountPrice === null || body.discountPrice === '') {
      nextDiscountPrice = null;
    } else {
      const discountNum = Number(body.discountPrice);
      if (!Number.isFinite(discountNum) || discountNum < 0) {
        return { status: 400, body: { error: 'قیمت با تخفیف معتبر نیست' } };
      }
      if (discountNum === 0) {
        nextDiscountPrice = null;
      } else if (Math.round(discountNum) >= effectiveFinalPrice) {
        return {
          status: 400,
          body: { error: 'قیمت با تخفیف باید کمتر از قیمت نهایی فروش باشد' },
        };
      } else {
        nextDiscountPrice = Math.round(discountNum);
      }
    }
  } else if (
    nextPrice !== undefined &&
    existing.discountPrice !== null &&
    existing.discountPrice >= nextPrice
  ) {
    return {
      status: 400,
      body: {
        error:
          'قیمت با تخفیف فعلی از قیمت جدید کمتر نیست؛ لطفاً قیمت با تخفیف را نیز اصلاح یا حذف کنید',
      },
    };
  }

  const updated = productRepo.update(options.productId, {
    sku: typeof body.sku === 'string' ? body.sku : undefined,
    title: typeof body.title === 'string' ? body.title : undefined,
    subtitle: typeof body.subtitle === 'string' ? body.subtitle : undefined,
    description: typeof body.description === 'string' ? body.description : undefined,
    category: typeof body.category === 'string' ? (body.category as ProductCategory) : undefined,
    brand: typeof body.brand === 'string' ? body.brand : undefined,
    price: nextPrice,
    discountPrice: nextDiscountPrice,
    costPrice: nextCostPrice,
    profitMarginPercent: nextProfitMarginPercent,
    stock: body.stock !== undefined ? Number(body.stock) : undefined,
    lowStockThreshold:
      body.lowStockThreshold !== undefined ? Number(body.lowStockThreshold) : undefined,
    warehouseLocation:
      typeof body.warehouseLocation === 'string' ? body.warehouseLocation : undefined,
    images: nextImages,
    specs: body.specs && typeof body.specs === 'object' ? (body.specs as ProductSpecs) : undefined,
    isFeatured: typeof body.isFeatured === 'boolean' ? body.isFeatured : undefined,
    isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
  });

  if (updated && updated.stock !== existing.stock) {
    inventoryRepo.recordLog({
      productId: options.productId,
      actorId: options.actor.id,
      previousStock: existing.stock,
      newStock: updated.stock,
      reason: 'ویرایش موجودی از پنل مدیریت',
    });
    if (existing.stock <= 0 && updated.stock > 0) {
      const restockedUserIds = alertRepo.listPendingUserIdsByProduct(options.productId);
      alertRepo.notifyProductRestocked(options.productId);
      notifyTelegramRestockedToUsers(db, { product: updated, userIds: restockedUserIds });
    }
    notifyTelegramLowStock(db, { product: updated, previousStock: existing.stock });
  }

  if (updated) {
    const changeInfo = describeAdminProductChange(existing, updated);
    writeAudit(options.actor, 'update', 'product', updated.id, changeInfo.auditSummary);
    if (changeInfo.changed) {
      notifyTelegramDangerousChange(db, {
        actor: options.actor,
        actionTitle: changeInfo.actionTitle,
        subject: updated.title,
        sku: updated.sku,
        details: changeInfo.details,
        summary: changeInfo.telegramSummary,
        linkUrl: `${getPublicOrigin()}/product/${encodeURIComponent(updated.slug)}`,
      });
    }
  }

  return { status: 200, body: { product: updated } };
}

export function bulkAdjustAdminProductPrices(options: {
  actor: UserProfile;
  body: unknown;
}): ServiceJsonResult<{
  updatedCount?: number;
  percent?: number;
  scope?: 'all' | 'selected';
  message?: string;
  error?: string;
}> {
  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const percent = Number(body.percent);
  if (!Number.isFinite(percent) || percent < -99 || percent > 1000 || percent === 0) {
    return {
      status: 400,
      body: { error: 'درصد تعدیل باید عددی غیرصفر بین ۹۹- تا ۱۰۰۰ باشد' },
    };
  }

  const productIds = body.productIds;
  if (
    productIds !== undefined &&
    (!Array.isArray(productIds) ||
      productIds.length === 0 ||
      productIds.length > 1000 ||
      productIds.some((id: unknown) => !Number.isSafeInteger(id) || Number(id) <= 0))
  ) {
    return { status: 400, body: { error: 'فهرست محصولات انتخاب‌شده معتبر نیست' } };
  }

  const { db } = getServerContext();
  const selectedIds = productIds ? Array.from(new Set(productIds as number[])) : null;
  const rows = selectedIds
    ? (() => {
        const found: Array<{
          id: number;
          title: string;
          price: number;
          discount_price: number | null;
          cost_price: number | null;
          profit_margin_percent: number | null;
        }> = [];
        for (let offset = 0; offset < selectedIds.length; offset += 800) {
          const batch = selectedIds.slice(offset, offset + 800);
          const placeholders = batch.map(() => '?').join(', ');
          found.push(
            ...(db
              .prepare(
                `SELECT id, title, price, discount_price, cost_price, profit_margin_percent FROM products WHERE id IN (${placeholders})`
              )
              .all(...batch) as unknown as typeof found)
          );
        }
        return found;
      })()
    : (db
        .prepare(
          'SELECT id, title, price, discount_price, cost_price, profit_margin_percent FROM products'
        )
        .all() as unknown as Array<{
        id: number;
        title: string;
        price: number;
        discount_price: number | null;
        cost_price: number | null;
        profit_margin_percent: number | null;
      }>);

  if (selectedIds && rows.length !== selectedIds.length) {
    return { status: 404, body: { error: 'یک یا چند محصول انتخاب‌شده پیدا نشد' } };
  }
  if (rows.length === 0) {
    return { status: 400, body: { error: 'هیچ محصولی برای تغییر قیمت وجود ندارد' } };
  }

  const multiplier = 1 + percent / 100;
  const updates = rows.map((row) => {
    const nextPrice = Math.round(row.price * multiplier);
    let nextDiscountPrice: number | null =
      row.discount_price !== null ? Math.round(row.discount_price * multiplier) : null;
    if (nextDiscountPrice !== null && nextDiscountPrice >= nextPrice) {
      nextDiscountPrice = nextPrice > 1 ? nextPrice - 1 : null;
    }
    const nextProfitMarginPercent =
      row.cost_price !== null && row.cost_price > 0
        ? calculateMarginPercentFromPrices(row.cost_price, nextPrice)
        : row.profit_margin_percent;
    return {
      ...row,
      nextPrice,
      nextDiscountPrice,
      nextProfitMarginPercent,
    };
  });

  if (
    updates.some(
      (row) => row.nextPrice <= 0 || (row.nextDiscountPrice !== null && row.nextDiscountPrice <= 0)
    )
  ) {
    return {
      status: 400,
      body: {
        error:
          'این درصد باعث صفر یا منفی شدن قیمت حداقل یکی از محصولات می‌شود؛ درصد کمتری انتخاب کنید',
      },
    };
  }

  withTransaction(db, () => {
    const update = db.prepare(
      'UPDATE products SET price = ?, discount_price = ?, profit_margin_percent = ?, updated_at = ? WHERE id = ?'
    );
    const now = new Date().toISOString();
    for (const row of updates) {
      update.run(row.nextPrice, row.nextDiscountPrice, row.nextProfitMarginPercent, now, row.id);
    }
  });

  writeAudit(
    options.actor,
    'bulk_update',
    'product',
    null,
    `تعدیل گروهی قیمت ${updates.length} محصول به میزان ${percent > 0 ? '+' : ''}${percent}%`
  );
  const sampleLines = updates
    .slice(0, 4)
    .map(
      (item) =>
        `${escapeTelegramHtml(item.title)}: <s>${formatToman(item.price)}</s> ⬅️ <b>${formatToman(item.nextPrice)}</b>`
    );
  if (updates.length > 4) {
    sampleLines.push(`<i>و ${formatFaNumber(updates.length - 4)} محصول دیگر...</i>`);
  }
  notifyTelegramDangerousChange(db, {
    actor: options.actor,
    actionTitle: percent > 0 ? '📈 افزایش قیمت گروهی محصولات' : '📉 کاهش قیمت گروهی محصولات',
    details: [
      `محدوده تغییر: <b>${selectedIds ? 'کالاهای انتخاب‌شده' : 'همه محصولات فروشگاه'}</b>`,
      `تعداد کالاها: <b>${formatFaNumber(updates.length)} محصول</b>`,
      `درصد تعدیل: <b>${formatFaSignedNumber(percent)}٪</b>`,
      ...sampleLines,
    ],
    summary: `تعدیل قیمت ${updates.length} محصول (${percent > 0 ? '+' : ''}${percent}%)`,
  });

  return {
    status: 200,
    body: {
      updatedCount: updates.length,
      percent,
      scope: selectedIds ? 'selected' : 'all',
      message: `قیمت ${updates.length} محصول با موفقیت به‌روزرسانی شد`,
    },
  };
}

export function deleteAdminProduct(options: {
  actor: UserProfile;
  productId: number;
}): ServiceJsonResult<{ ok?: boolean; error?: string }> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const { db, productRepo } = getServerContext();
  const existing = productRepo.findById(options.productId);
  try {
    const deleted = productRepo.delete(options.productId);
    if (!deleted) {
      return { status: 404, body: { error: 'محصول یافت نشد' } };
    }
    writeAudit(
      options.actor,
      'delete',
      'product',
      options.productId,
      `حذف محصول «${existing?.title || options.productId}» (${existing?.sku || ''})`
    );
    notifyTelegramDangerousChange(db, {
      actor: options.actor,
      actionTitle: '🗑 حذف محصول از کاتالوگ فروشگاه',
      subject: existing?.title || `محصول #${options.productId}`,
      sku: existing?.sku,
      details: ['این محصول به‌طور کامل از فهرست محصولات حذف شد.'],
      summary: `حذف محصول «${existing?.title || options.productId}» (${existing?.sku || ''})`,
    });
    return { status: 200, body: { ok: true } };
  } catch {
    return {
      status: 409,
      body: {
        error:
          'این محصول در سفارش‌های ثبت‌شده وجود دارد و قابل حذف کامل نیست. می‌توانید آن را غیرفعال کنید.',
      },
    };
  }
}

export function getAdminTaxonomyPayload(): {
  categories: CategoryItem[];
  brands: BrandItem[];
  specOptions: SpecOption[];
} {
  const { taxonomyRepo } = getServerContext();
  return {
    categories: taxonomyRepo.listCategories(true),
    brands: taxonomyRepo.listBrands(true),
    specOptions: taxonomyRepo.listSpecOptions(),
  };
}

export function createAdminCategory(
  body: unknown
): ServiceJsonResult<{ category?: CategoryItem; error?: string }> {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const { slug, name, skuPrefix, description } = raw;
  if (
    typeof slug !== 'string' ||
    !/^[a-z0-9-]+$/i.test(slug.trim()) ||
    typeof name !== 'string' ||
    !name.trim() ||
    typeof skuPrefix !== 'string' ||
    !skuPrefix.trim()
  ) {
    return { status: 400, body: { error: 'اسلاگ انگلیسی، نام دسته‌بندی و پیشوند SKU الزامی است' } };
  }
  const { taxonomyRepo } = getServerContext();
  try {
    const category = taxonomyRepo.createCategory({
      slug,
      name,
      skuPrefix,
      description: typeof description === 'string' ? description : '',
    });
    return { status: 201, body: { category } };
  } catch {
    return { status: 409, body: { error: 'این دسته‌بندی قبلاً ثبت شده است' } };
  }
}

export function toggleAdminCategory(id: number, body: unknown): { ok: boolean } {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  getServerContext().taxonomyRepo.toggleCategoryActive(id, Boolean(raw.isActive));
  return { ok: true };
}

export function deleteAdminCategory(id: number): { ok: boolean } {
  getServerContext().taxonomyRepo.deleteCategory(id);
  return { ok: true };
}

export function createAdminBrand(
  body: unknown
): ServiceJsonResult<{ brand?: BrandItem; error?: string }> {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const { name, skuCode } = raw;
  if (typeof name !== 'string' || !name.trim() || typeof skuCode !== 'string' || !skuCode.trim()) {
    return { status: 400, body: { error: 'نام برند و کد کوتاه SKU برند الزامی است' } };
  }
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  try {
    const brand = getServerContext().taxonomyRepo.createBrand({
      slug: slug || skuCode.toLowerCase(),
      name,
      skuCode,
    });
    return { status: 201, body: { brand } };
  } catch {
    return { status: 409, body: { error: 'این برند قبلاً تعریف شده است' } };
  }
}

export function toggleAdminBrand(id: number, body: unknown): { ok: boolean } {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  getServerContext().taxonomyRepo.toggleBrandActive(id, Boolean(raw.isActive));
  return { ok: true };
}

export function deleteAdminBrand(id: number): { ok: boolean } {
  getServerContext().taxonomyRepo.deleteBrand(id);
  return { ok: true };
}

export function createAdminSpecOption(
  body: unknown
): ServiceJsonResult<{ option?: SpecOption; error?: string }> {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const { specType, value } = raw;
  if (
    typeof specType !== 'string' ||
    !VALID_SPEC_TYPES.includes(specType as SpecOptionType) ||
    typeof value !== 'string' ||
    !value.trim()
  ) {
    return { status: 400, body: { error: 'نوع ویژگی و مقدار معتبر الزامی است' } };
  }
  try {
    const option = getServerContext().taxonomyRepo.createSpecOption(
      specType as SpecOptionType,
      value
    );
    return { status: 201, body: { option } };
  } catch {
    return { status: 409, body: { error: 'این مقدار قبلاً در لیست ثبت شده است' } };
  }
}

export function deleteAdminSpecOption(id: number): { ok: boolean } {
  getServerContext().taxonomyRepo.deleteSpecOption(id);
  return { ok: true };
}

export function listAdminCoupons(): { coupons: Coupon[] } {
  return { coupons: getServerContext().couponRepo.listAll() };
}

export function createAdminCoupon(options: {
  actor: UserProfile;
  body: unknown;
}): ServiceJsonResult<{ coupon?: Coupon; error?: string }> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const {
    code,
    discountType,
    discountValue,
    minOrderAmount,
    maxDiscountAmount,
    usageLimit,
    perUserLimit,
    expiresAt,
  } = raw;

  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{3,24}$/.test(code.trim())) {
    return { status: 400, body: { error: 'کد تخفیف باید ۳ تا ۲۴ کاراکتر انگلیسی/عدد باشد' } };
  }
  const type = discountType === 'fixed' ? 'fixed' : 'percent';
  const val = Number(discountValue);
  if (!Number.isFinite(val) || val <= 0 || (type === 'percent' && val > 95)) {
    return { status: 400, body: { error: 'مقدار تخفیف نامعتبر است' } };
  }

  try {
    const { db, couponRepo } = getServerContext();
    const coupon = couponRepo.create({
      code,
      discountType: type,
      discountValue: val,
      minOrderAmount: Number.isFinite(Number(minOrderAmount)) ? Number(minOrderAmount) : 0,
      maxDiscountAmount:
        maxDiscountAmount !== null && maxDiscountAmount !== '' && Number(maxDiscountAmount) > 0
          ? Number(maxDiscountAmount)
          : null,
      usageLimit:
        usageLimit !== null && usageLimit !== '' && Number(usageLimit) > 0
          ? Number(usageLimit)
          : null,
      perUserLimit:
        perUserLimit !== null &&
        perUserLimit !== undefined &&
        perUserLimit !== '' &&
        Number(perUserLimit) > 0
          ? Number(perUserLimit)
          : null,
      expiresAt: typeof expiresAt === 'string' && expiresAt.trim() ? expiresAt.trim() : null,
    });
    writeAudit(options.actor, 'create', 'coupon', coupon.id, `ایجاد کد تخفیف «${coupon.code}»`);
    notifyTelegramDangerousChange(db, {
      actor: options.actor,
      actionTitle: '🎁 ایجاد کد تخفیف جدید',
      details: [
        `کد تخفیف: <code>${escapeTelegramHtml(coupon.code)}</code>`,
        `میزان تخفیف: <b>${coupon.discountType === 'percent' ? `${formatFaNumber(coupon.discountValue)}٪` : formatToman(coupon.discountValue)}</b>`,
        coupon.minOrderAmount > 0
          ? `حداقل سبد خرید: ${formatToman(coupon.minOrderAmount)}`
          : 'حداقل سبد خرید: بدون محدودیت',
      ],
      summary: `ساخت کد تخفیف «${coupon.code}»`,
    });
    if (coupon.isActive) {
      notifyTelegramChannelCoupon(db, coupon);
    }
    return { status: 201, body: { coupon } };
  } catch {
    return { status: 409, body: { error: 'این کد تخفیف قبلاً ثبت شده است' } };
  }
}

export function toggleAdminCoupon(id: number, body: unknown): { ok: boolean } {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  getServerContext().couponRepo.toggleActive(id, Boolean(raw.isActive));
  return { ok: true };
}

export function deleteAdminCoupon(id: number): { ok: boolean } {
  getServerContext().couponRepo.delete(id);
  return { ok: true };
}

export function listAdminCampaigns(): { campaigns: FlashCampaign[] } {
  return { campaigns: getServerContext().campaignRepo.listAll() };
}

export function createAdminCampaign(options: {
  actor: UserProfile;
  body: unknown;
}): ServiceJsonResult<{ campaign?: FlashCampaign; error?: string }> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { title, description, startsAt, endsAt, isActive, items } = raw;
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (cleanTitle.length < 3) {
    return { status: 400, body: { error: 'عنوان جشنواره تخفیف باید حداقل ۳ کاراکتر باشد' } };
  }

  const startMs = new Date(
    typeof startsAt === 'string' && startsAt ? startsAt : Date.now()
  ).getTime();
  const endMs = new Date(typeof endsAt === 'string' ? endsAt : '').getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { status: 400, body: { error: 'تاریخ پایان باید بعد از تاریخ شروع جشنواره باشد' } };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { status: 400, body: { error: 'حداقل یک محصول با قیمت تخفیف‌خورده انتخاب کنید' } };
  }

  const { db, productRepo, campaignRepo } = getServerContext();
  const cleanItems: Array<{ productId: number; flashPrice: number }> = [];
  const campaignProducts: Array<{
    title: string;
    slug: string;
    price: number;
    flashPrice: number;
  }> = [];
  for (const row of items) {
    const pid = Number((row as Record<string, unknown>)?.productId);
    const price = Number((row as Record<string, unknown>)?.flashPrice);
    const prod = Number.isInteger(pid) && pid > 0 ? productRepo.findById(pid) : null;
    if (!prod || !Number.isFinite(price) || price <= 0 || price >= prod.price) {
      return {
        status: 400,
        body: {
          error: prod
            ? `قیمت جشنواره برای «${prod.title}» باید کمتر از قیمت اصلی محصول باشد`
            : 'یک یا چند محصول انتخاب‌شده نامعتبر است',
        },
      };
    }
    const roundedFlash = Math.round(price);
    cleanItems.push({ productId: pid, flashPrice: roundedFlash });
    campaignProducts.push({
      title: prod.title,
      slug: prod.slug,
      price: prod.price,
      flashPrice: roundedFlash,
    });
  }

  const slugBase = cleanTitle
    .toLowerCase()
    .replace(/[^\w\u0600-\u06FF-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const slug = `${slugBase || 'flash-deal'}-${Date.now().toString(36)}`;

  const campaign = campaignRepo.create({
    title: cleanTitle,
    slug,
    description: typeof description === 'string' ? description : '',
    startsAt: new Date(startMs).toISOString(),
    endsAt: new Date(endMs).toISOString(),
    isActive: isActive !== false,
    items: cleanItems,
  });

  writeAudit(
    options.actor,
    'create',
    'campaign',
    campaign.id,
    `ایجاد جشنواره تخفیف «${campaign.title}»`
  );
  if (campaign.isActive) {
    notifyTelegramChannelCampaign(db, campaign, campaignProducts);
  }
  return { status: 201, body: { campaign } };
}

export function toggleAdminCampaign(options: {
  actor: UserProfile;
  campaignId: number;
  body: unknown;
}): ServiceJsonResult<{ ok?: boolean; error?: string }> {
  if (!Number.isInteger(options.campaignId) || options.campaignId <= 0) {
    return { status: 400, body: { error: 'شناسه جشنواره نامعتبر است' } };
  }
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  getServerContext().campaignRepo.toggleActive(options.campaignId, Boolean(raw.isActive));
  writeAudit(
    options.actor,
    'toggle',
    'campaign',
    options.campaignId,
    `تغییر وضعیت جشنواره شناسه ${options.campaignId}`
  );
  return { status: 200, body: { ok: true } };
}

export function deleteAdminCampaign(options: { actor: UserProfile; campaignId: number }): {
  ok: boolean;
} {
  getServerContext().campaignRepo.delete(options.campaignId);
  writeAudit(
    options.actor,
    'delete',
    'campaign',
    options.campaignId,
    `حذف جشنواره شناسه ${options.campaignId}`
  );
  return { ok: true };
}

export function listAdminContactMessages(): { messages: ContactMessage[] } {
  return { messages: getServerContext().contactRepo.listAll() };
}

export function markAdminContactMessageRead(id: number): { ok: boolean } {
  getServerContext().contactRepo.markRead(id);
  return { ok: true };
}

export function listAdminSupportTickets(params: URLSearchParams): PaginatedResult<SupportTicket> {
  const rawStatus = params.get('status') || 'open';
  const status = rawStatus === 'answered' || rawStatus === 'all' ? rawStatus : 'open';
  return getServerContext().supportRepo.listPaginatedForAdmin({
    status,
    search: params.get('search') || '',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export function replyAdminSupportTicket(options: {
  actor: UserProfile;
  ticketId: number;
  body: unknown;
}): ServiceJsonResult<{ ticket?: SupportTicket; error?: string }> {
  if (!Number.isInteger(options.ticketId) || options.ticketId <= 0) {
    return { status: 400, body: { error: 'شناسه پیام نامعتبر است' } };
  }
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const cleanReply = typeof raw.adminReply === 'string' ? raw.adminReply.trim() : '';
  if (cleanReply.length < 2 || cleanReply.length > 2500) {
    return { status: 400, body: { error: 'متن پاسخ پشتیبانی باید حداقل ۲ کاراکتر باشد' } };
  }

  const updated = getServerContext().supportRepo.reply(options.ticketId, {
    adminId: options.actor.id,
    adminName: options.actor.fullName || options.actor.username,
    adminReply: cleanReply,
  });
  if (!updated) {
    return { status: 404, body: { error: 'پیام پشتیبانی یافت نشد' } };
  }

  writeAudit(
    options.actor,
    'reply',
    'support',
    options.ticketId,
    `ثبت پاسخ پشتیبانی برای تیکت «${updated.subject}»`
  );
  return { status: 200, body: { ticket: updated } };
}

export function listAdminUsers(params: URLSearchParams): PaginatedResult<UserProfile> {
  const rawRole = params.get('role') || 'all';
  const role = VALID_ROLES.includes(rawRole as UserRole) ? (rawRole as UserRole) : 'all';
  return getServerContext().userRepo.listPaginatedForAdmin({
    role,
    search: params.get('search') || '',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export async function createAdminUser(options: {
  actor: UserProfile;
  body: unknown;
}): Promise<ServiceJsonResult<{ user?: UserProfile; error?: string; passwordErrors?: string[] }>> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { username, email, fullName, password, role } = raw;

  const usernameCheck = validateUsername(typeof username === 'string' ? username : '');
  if (!usernameCheck.valid) {
    return { status: 400, body: { error: usernameCheck.error } };
  }
  const emailCheck = validateEmail(typeof email === 'string' ? email : '');
  if (!emailCheck.valid) {
    return { status: 400, body: { error: emailCheck.error } };
  }
  const pwCheck = validatePasswordStrength(typeof password === 'string' ? password : '');
  if (!pwCheck.valid) {
    return { status: 400, body: { error: pwCheck.errors[0], passwordErrors: pwCheck.errors } };
  }
  if (typeof role !== 'string' || !VALID_ROLES.includes(role as UserRole)) {
    return { status: 400, body: { error: 'نقش کاربری نامعتبر است' } };
  }

  const { userRepo } = getServerContext();
  if (userRepo.findByIdentifier(username as string) || userRepo.findByIdentifier(email as string)) {
    return { status: 409, body: { error: 'نام کاربری یا ایمیل تکراری است' } };
  }

  const passwordHash = await hashPassword(password as string);
  const created = userRepo.create({
    username: username as string,
    email: email as string,
    fullName:
      typeof fullName === 'string' && fullName.trim() ? fullName.trim() : (username as string),
    passwordHash,
    role: role as UserRole,
  });

  writeAudit(
    options.actor,
    'create',
    'user',
    created.id,
    `ایجاد کاربر «${created.username}» با نقش ${created.role}`
  );
  return { status: 201, body: { user: created } };
}

export function updateAdminUser(options: {
  actor: UserProfile;
  userId: number;
  body: unknown;
}): ServiceJsonResult<{ user?: UserProfile | null; error?: string }> {
  if (!Number.isInteger(options.userId) || options.userId <= 0) {
    return { status: 400, body: { error: 'شناسه کاربر نامعتبر است' } };
  }

  const { db, userRepo } = getServerContext();
  const target = userRepo.findById(options.userId);
  if (!target) {
    return { status: 404, body: { error: 'کاربر یافت نشد' } };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { role, isActive, fullName } = raw;
  if (role !== undefined && (typeof role !== 'string' || !VALID_ROLES.includes(role as UserRole))) {
    return { status: 400, body: { error: 'نقش نامعتبر است' } };
  }
  if (target.id === options.actor.id && ((role && role !== 'admin') || isActive === false)) {
    return {
      status: 400,
      body: { error: 'مدیر فعلی نمی‌تواند نقش یا وضعیت حساب خود را غیرفعال کند' },
    };
  }

  const updated = userRepo.updateRoleAndStatus(options.userId, {
    role: typeof role === 'string' ? (role as UserRole) : undefined,
    isActive: typeof isActive === 'boolean' ? isActive : undefined,
    fullName: typeof fullName === 'string' ? fullName : undefined,
  });
  writeAudit(
    options.actor,
    'update',
    'user',
    options.userId,
    `ویرایش حساب «${target.username}» (نقش: ${updated?.role}, فعال: ${updated?.isActive ? 'بله' : 'خیر'})`
  );
  if (updated && (updated.role !== target.role || updated.isActive !== target.isActive)) {
    const userChangeDetails: string[] = [
      `کاربر: <b>${escapeTelegramHtml(updated.fullName)}</b> (<code>${escapeTelegramHtml(target.username)}</code>)`,
    ];
    if (updated.role !== target.role) {
      userChangeDetails.push(
        `تغییر نقش: ${ROLE_FA[target.role] || target.role} ⬅️ <b>${ROLE_FA[updated.role] || updated.role}</b>`
      );
    }
    if (updated.isActive !== target.isActive) {
      userChangeDetails.push(
        `وضعیت حساب: ${target.isActive ? 'فعال' : 'غیرفعال'} ⬅️ <b>${updated.isActive ? '🟢 فعال' : '🔴 غیرفعال (مسدود)'}</b>`
      );
    }
    notifyTelegramDangerousChange(db, {
      actor: options.actor,
      actionTitle: '👤 تغییر نقش یا وضعیت حساب کاربر',
      details: userChangeDetails,
      summary: `تغییر حساب ${target.username}: نقش ${ROLE_FA[updated.role] || updated.role}، وضعیت ${updated.isActive ? 'فعال' : 'غیرفعال'}`,
    });
  }
  return { status: 200, body: { user: updated } };
}

export async function resetAdminUserPassword(options: {
  actor: UserProfile;
  userId: number;
  body: unknown;
}): Promise<ServiceJsonResult<{ ok?: boolean; error?: string; passwordErrors?: string[] }>> {
  if (!Number.isInteger(options.userId) || options.userId <= 0) {
    return { status: 400, body: { error: 'شناسه کاربر نامعتبر است' } };
  }

  const { db, userRepo } = getServerContext();
  const target = userRepo.findById(options.userId);
  if (!target) {
    return { status: 404, body: { error: 'کاربر یافت نشد' } };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { newPassword } = raw;
  const pwCheck = validatePasswordStrength(typeof newPassword === 'string' ? newPassword : '');
  if (!pwCheck.valid) {
    return { status: 400, body: { error: pwCheck.errors[0], passwordErrors: pwCheck.errors } };
  }

  const passwordHash = await hashPassword(newPassword as string);
  userRepo.updatePasswordHash(options.userId, passwordHash);
  writeAudit(
    options.actor,
    'reset_password',
    'user',
    options.userId,
    `بازنشانی رمز عبور کاربر «${target.username}»`
  );
  notifyTelegramDangerousChange(db, {
    actor: options.actor,
    actionTitle: '🔑 بازنشانی رمز عبور کاربر',
    details: [
      `کاربر هدف: <b>${escapeTelegramHtml(target.fullName)}</b> (<code>${escapeTelegramHtml(target.username)}</code>)`,
      `نقش حساب: ${ROLE_FA[target.role] || target.role}`,
    ],
    summary: `بازنشانی رمز عبور حساب «${target.username}»`,
  });
  return { status: 200, body: { ok: true } };
}

export function listAdminOrders(params: URLSearchParams): PaginatedResult<Order> {
  const rawStatus = params.get('status') || 'all';
  const status = VALID_ORDER_STATUSES.includes(rawStatus as OrderStatus)
    ? (rawStatus as OrderStatus)
    : 'all';
  return getServerContext().orderRepo.listPaginatedForAdmin({
    status,
    search: params.get('search') || '',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export function updateAdminOrder(options: {
  actor: UserProfile;
  orderId: number;
  body: unknown;
}): ServiceJsonResult<{ order?: Order; error?: string }> {
  const { db, orderRepo, productRepo, inventoryRepo } = getServerContext();
  const existing = orderRepo.findById(options.orderId);
  if (!existing) {
    return { status: 404, body: { error: 'سفارش یافت نشد' } };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { status, trackingCode } = raw;
  const nextStatus: OrderStatus = status !== undefined ? (status as OrderStatus) : existing.status;
  if (!VALID_ORDER_STATUSES.includes(nextStatus)) {
    return { status: 400, body: { error: 'وضعیت سفارش نامعتبر است' } };
  }

  const cleanTrackingCode =
    typeof trackingCode === 'string' ? trackingCode.trim().slice(0, 64) || null : undefined;

  let updated: Order | null = null;
  try {
    updated = withTransaction(db, () => {
      const current = orderRepo.findById(options.orderId);
      if (!current) return null;

      if (current.status === 'cancelled' && nextStatus !== 'cancelled') {
        throw new Error('ORDER_ALREADY_CANCELLED');
      }
      if (current.status === 'cancelled') return current;

      if (nextStatus === 'cancelled') {
        if (current.status === 'shipped' || current.status === 'delivered') {
          throw new Error('ORDER_ALREADY_SHIPPED');
        }

        const quantities = new Map<number, number>();
        for (const item of current.items) {
          quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
        }

        for (const [productId, quantity] of quantities) {
          const product = productRepo.findById(productId);
          if (!product) throw new Error('ORDER_PRODUCT_MISSING');
          const nextStock = product.stock + quantity;
          productRepo.updateInventoryFields(productId, nextStock);
          inventoryRepo.recordLog({
            productId,
            actorId: options.actor.id,
            previousStock: product.stock,
            newStock: nextStock,
            reason: `بازگشت موجودی بابت لغو سفارش ${current.orderNumber}`,
          });
        }
      }

      return orderRepo.updateStatus(options.orderId, nextStatus, cleanTrackingCode);
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    if (reason === 'ORDER_ALREADY_SHIPPED') {
      return {
        status: 409,
        body: {
          error:
            'سفارش ارسال‌شده یا تحویل‌شده را نمی‌توان مستقیماً لغو کرد؛ باید فرآیند مرجوعی ثبت شود',
        },
      };
    }
    if (reason === 'ORDER_ALREADY_CANCELLED') {
      return { status: 409, body: { error: 'سفارش لغوشده قابل بازگشت به چرخه ارسال نیست' } };
    }
    throw error;
  }

  if (!updated) {
    return { status: 404, body: { error: 'سفارش یافت نشد' } };
  }

  writeAudit(
    options.actor,
    'update_status',
    'order',
    updated.orderNumber,
    `تغییر وضعیت سفارش ${updated.orderNumber} از ${existing.status} به ${updated.status}`
  );
  notifyTelegramOrderStatusChanged(db, {
    order: updated,
    previousStatus: existing.status,
    previousTrackingCode: existing.trackingCode,
    actorName: options.actor.fullName || options.actor.username,
  });
  return { status: 200, body: { order: updated } };
}

export function listAdminReviews(params: URLSearchParams): PaginatedResult<Review> {
  const allowedStatuses: Array<ReviewModerationStatus | 'all'> = [
    'pending',
    'approved',
    'rejected',
    'all',
  ];
  const allowedBands: AdminReviewRatingBand[] = ['all', '1-2', '2-3', '3-4', '4-5'];
  const allowedSorts: AdminReviewSortOption[] = ['newest', 'oldest', 'rating_desc', 'rating_asc'];

  const rawStatus = params.get('status') || 'pending';
  const rawBand = params.get('ratingBand') || 'all';
  const rawSort = params.get('sort') || 'newest';

  return getServerContext().reviewRepo.listPaginatedForAdmin({
    status: allowedStatuses.includes(rawStatus as ReviewModerationStatus | 'all')
      ? (rawStatus as ReviewModerationStatus | 'all')
      : 'pending',
    ratingBand: allowedBands.includes(rawBand as AdminReviewRatingBand)
      ? (rawBand as AdminReviewRatingBand)
      : 'all',
    sort: allowedSorts.includes(rawSort as AdminReviewSortOption)
      ? (rawSort as AdminReviewSortOption)
      : 'newest',
    search: params.get('search') || '',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export function moderateAdminReview(options: {
  actor: UserProfile;
  reviewId: number;
  body: unknown;
}): ServiceJsonResult<{ review?: Review | null; error?: string }> {
  const { reviewRepo, productRepo } = getServerContext();
  const existing = reviewRepo.findById(options.reviewId);
  if (!existing) {
    return { status: 404, body: { error: 'نظر یافت نشد' } };
  }

  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  let nextStatus: ReviewModerationStatus;
  if (
    body.moderationStatus === 'pending' ||
    body.moderationStatus === 'approved' ||
    body.moderationStatus === 'rejected'
  ) {
    nextStatus = body.moderationStatus;
  } else if (typeof body.isApproved === 'boolean') {
    nextStatus = body.isApproved ? 'approved' : 'rejected';
  } else {
    return { status: 400, body: { error: 'وضعیت تایید نظر نامعتبر است' } };
  }

  const updated = reviewRepo.setModerationStatus(options.reviewId, nextStatus);
  productRepo.recalculateRating(existing.productId);
  writeAudit(
    options.actor,
    'moderate',
    'review',
    options.reviewId,
    `تغییر وضعیت دیدگاه #${options.reviewId} به ${nextStatus}`
  );
  return { status: 200, body: { review: updated } };
}

export function deleteAdminReview(options: {
  actor: UserProfile;
  reviewId: number;
}): ServiceJsonResult<{ ok?: boolean; error?: string }> {
  const { reviewRepo, productRepo } = getServerContext();
  const existing = reviewRepo.findById(options.reviewId);
  if (!existing) {
    return { status: 404, body: { error: 'نظر یافت نشد' } };
  }

  reviewRepo.delete(options.reviewId);
  productRepo.recalculateRating(existing.productId);
  writeAudit(
    options.actor,
    'delete',
    'review',
    options.reviewId,
    `حذف دیدگاه #${options.reviewId}`
  );
  return { status: 200, body: { ok: true } };
}

export function listAdminBanners(): { banners: HeroBanner[] } {
  return { banners: getServerContext().bannerRepo.listAll() };
}

export function createAdminBanner(options: {
  actor: UserProfile;
  body: unknown;
}): ServiceJsonResult<{ banner?: HeroBanner; error?: string }> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { title, subtitle, kicker, ctaLabel, ctaPath, imageUrl, sortOrder, isActive } = raw;
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (cleanTitle.length < 3) {
    return { status: 400, body: { error: 'عنوان بنر باید حداقل ۳ کاراکتر باشد' } };
  }
  if (typeof imageUrl !== 'string' || !isSafeAssetUrl(imageUrl)) {
    return { status: 400, body: { error: 'آدرس تصویر بنر معتبر نیست' } };
  }
  const cleanPath =
    typeof ctaPath === 'string' && ctaPath.trim().startsWith('/') ? ctaPath.trim() : '/shop';

  const banner = getServerContext().bannerRepo.create({
    title: cleanTitle,
    subtitle: typeof subtitle === 'string' ? subtitle : '',
    kicker: typeof kicker === 'string' ? kicker : '',
    ctaLabel: typeof ctaLabel === 'string' ? ctaLabel : 'مشاهده پیشنهادها',
    ctaPath: cleanPath,
    imageUrl: imageUrl.trim(),
    sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0,
    isActive: isActive !== false,
  });
  writeAudit(options.actor, 'create', 'banner', banner.id, `ایجاد بنر اسلایدر «${banner.title}»`);
  return { status: 201, body: { banner } };
}

export function updateAdminBanner(options: {
  actor: UserProfile;
  bannerId: number;
  body: unknown;
}): ServiceJsonResult<{ banner?: HeroBanner; error?: string }> {
  if (!Number.isInteger(options.bannerId) || options.bannerId <= 0) {
    return { status: 400, body: { error: 'شناسه بنر نامعتبر است' } };
  }
  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  if (
    body.imageUrl !== undefined &&
    (typeof body.imageUrl !== 'string' || !isSafeAssetUrl(body.imageUrl))
  ) {
    return { status: 400, body: { error: 'آدرس تصویر بنر معتبر نیست' } };
  }
  const updated = getServerContext().bannerRepo.update(options.bannerId, {
    title: typeof body.title === 'string' ? body.title : undefined,
    subtitle: typeof body.subtitle === 'string' ? body.subtitle : undefined,
    kicker: typeof body.kicker === 'string' ? body.kicker : undefined,
    ctaLabel: typeof body.ctaLabel === 'string' ? body.ctaLabel : undefined,
    ctaPath:
      typeof body.ctaPath === 'string' && body.ctaPath.trim().startsWith('/')
        ? body.ctaPath.trim()
        : undefined,
    imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : undefined,
    sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
    isActive: body.isActive !== undefined ? Boolean(body.isActive) : undefined,
  });
  if (!updated) {
    return { status: 404, body: { error: 'بنر یافت نشد' } };
  }
  writeAudit(
    options.actor,
    'update',
    'banner',
    updated.id,
    `ویرایش بنر اسلایدر «${updated.title}»`
  );
  return { status: 200, body: { banner: updated } };
}

export function deleteAdminBanner(options: {
  actor: UserProfile;
  bannerId: number;
}): ServiceJsonResult<{ ok?: boolean; error?: string }> {
  const { bannerRepo } = getServerContext();
  const existing = bannerRepo.findById(options.bannerId);
  if (!bannerRepo.delete(options.bannerId)) {
    return { status: 404, body: { error: 'بنر یافت نشد' } };
  }
  writeAudit(
    options.actor,
    'delete',
    'banner',
    options.bannerId,
    `حذف بنر اسلایدر «${existing?.title || options.bannerId}»`
  );
  return { status: 200, body: { ok: true } };
}

export function listAdminAuditLogs(params: URLSearchParams): PaginatedResult<AuditLog> {
  return getServerContext().auditRepo.listPaginated({
    entityType: params.get('entityType') || 'all',
    search: params.get('search') || '',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export function listAdminInventoryLogs(params: URLSearchParams): PaginatedResult<InventoryLog> {
  return getServerContext().inventoryRepo.listLogsPaginated({
    exactDate: params.get('exactDate') || '',
    fromDate: params.get('fromDate') || '',
    toDate: params.get('toDate') || '',
    search: params.get('search') || '',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export function getAdminSettings(): { settings: StoreSettings } {
  return { settings: getServerContext().settingsRepo.getSettings() };
}

export function updateAdminSettings(options: { actor: UserProfile; body: unknown }): {
  settings: StoreSettings;
} {
  const payload =
    options.body && typeof options.body === 'object'
      ? (options.body as Partial<StoreSettings>)
      : {};
  const updated = getServerContext().settingsRepo.updateSettings(payload);
  writeAudit(
    options.actor,
    'update',
    'settings',
    'store_config',
    `بروزرسانی تنظیمات فروشگاه («${updated.storeName}»)`
  );
  return { settings: updated };
}
