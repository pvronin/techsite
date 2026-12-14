import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { Router } from '../next/mini-router';
import type { DatabaseSync } from 'node:sqlite';
import { getServerContext } from '../db/bootstrap';
import { withTransaction } from '../db/sqlite';
import { SqliteUserRepository } from '../repositories/user.repository';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteReviewRepository } from '../repositories/review.repository';
import { SqliteOrderRepository } from '../repositories/order.repository';
import { SqliteInventoryRepository } from '../repositories/inventory.repository';
import { SqliteSettingsRepository } from '../repositories/settings.repository';
import { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import { SqliteCouponRepository } from '../repositories/coupon.repository';
import { SqliteContactRepository } from '../repositories/contact.repository';
import { SqliteAlertRepository } from '../repositories/alert.repository';
import { SqliteCampaignRepository } from '../repositories/campaign.repository';
import { SqliteSupportRepository } from '../repositories/support.repository';
import { SqliteBannerRepository } from '../repositories/banner.repository';
import { SqliteAuditRepository } from '../repositories/audit.repository';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { hashPassword } from '../utils/crypto';
import {
  isSafeAssetUrl,
  validateEmail,
  validatePasswordStrength,
  validateUsername,
} from '../../src/shared/validators';
import type {
  AdminOverviewStats,
  AdminProductSortField,
  AdminReviewRatingBand,
  AdminReviewSortOption,
  AdminStockFilter,
  OrderStatus,
  ReviewModerationStatus,
  SpecOptionType,
  UserRole,
} from '../../src/shared/types';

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

export function createAdminRouter(
  db: DatabaseSync,
  userRepo: SqliteUserRepository,
  productRepo: SqliteProductRepository,
  reviewRepo: SqliteReviewRepository,
  orderRepo: SqliteOrderRepository,
  inventoryRepo: SqliteInventoryRepository,
  settingsRepo: SqliteSettingsRepository,
  taxonomyRepo: SqliteTaxonomyRepository,
  couponRepo: SqliteCouponRepository,
  contactRepo: SqliteContactRepository,
  alertRepo: SqliteAlertRepository,
  campaignRepo: SqliteCampaignRepository,
  supportRepo?: SqliteSupportRepository,
  bannerRepo?: SqliteBannerRepository,
  auditRepo?: SqliteAuditRepository
): Router {
  const router = Router();
  router.use(requireRole(['admin']));

  const writeAudit = (
    req: AuthenticatedRequest,
    action: string,
    entityType: string,
    entityId: string | number | null,
    summary: string
  ) => {
    if (!auditRepo || !req.user) return;
    auditRepo.record({
      actorId: req.user.id,
      actorName: req.user.fullName || req.user.username,
      actorUsername: req.user.username,
      action,
      entityType,
      entityId,
      summary,
    });
  };

  router.get('/overview', (_req, res) => {
    const productCounts = productRepo.getOverviewCounts();
    const orderCounts = orderRepo.getOverviewCounts();

    const stats: AdminOverviewStats = {
      totalRevenue: orderCounts.totalRevenue,
      totalOrders: orderCounts.totalOrders,
      pendingOrders: orderCounts.pendingOrders,
      totalProducts: productCounts.totalProducts,
      lowStockProducts: productCounts.lowStockProducts,
      outOfStockProducts: productCounts.outOfStockProducts,
      totalUsers: userRepo.countAll(),
      totalReviews: reviewRepo.countAll(),
      pendingReviews: reviewRepo.countPending(),
      openSupportTickets: supportRepo ? supportRepo.countOpen() : 0,
      unreadContactMessages: contactRepo.countUnread(),
      openReturnsCount: getServerContext().returnRepo.countOpen(),
      analytics: orderRepo.getSalesAnalytics(),
    };

    res.json({ stats });
  });

  // Safe async image upload & WebP normalization for product photos (JPG/PNG/WEBP/AVIF <= 2.5MB)
  router.post('/upload', async (req, res) => {
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'فایل تصویر ارسال نشده است' });
      return;
    }

    const match = /^data:(image\/(?:jpeg|jpg|png|webp|avif));base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl
    );
    if (!match) {
      res.status(400).json({ error: 'فقط فرمت‌های JPG، PNG، WebP و AVIF مجاز هستند' });
      return;
    }

    const mime = match[1];
    const base64Data = match[2];
    const rawBuffer = Buffer.from(base64Data, 'base64');
    if (rawBuffer.length > 2.5 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم تصویر نباید بیشتر از ۲.۵ مگابایت باشد' });
      return;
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
        if (
          converted.length > 0 &&
          (mime !== 'image/webp' || converted.length <= rawBuffer.length)
        ) {
          outputBuffer = converted;
          ext = 'webp';
        }
      } catch {
        // Keep original validated buffer if conversion fails for an edge-case file
      }
    }

    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const filename = `prod_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'مسیر ذخیره نامعتبر است' });
      return;
    }

    await fs.writeFile(targetPath, outputBuffer);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  // Products CRUD
  router.get('/products', (req, res) => {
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
    const rawSortBy =
      typeof req.query.sortBy === 'string'
        ? (req.query.sortBy as AdminProductSortField)
        : 'createdAt';
    const rawStockFilter =
      typeof req.query.stockFilter === 'string'
        ? (req.query.stockFilter as AdminStockFilter)
        : 'all';

    const result = productRepo.listPaginatedForAdmin({
      search: typeof req.query.search === 'string' ? req.query.search : '',
      stockFilter: allowedStock.includes(rawStockFilter) ? rawStockFilter : 'all',
      sortBy: allowedSorts.includes(rawSortBy) ? rawSortBy : 'createdAt',
      sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  router.post('/products/bulk-price-adjustment', (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const percent = Number(body.percent);
    if (!Number.isFinite(percent) || percent < -99 || percent > 1000) {
      res.status(400).json({ error: 'درصد تعدیل باید بین ۹۹- تا ۱۰۰۰ باشد' });
      return;
    }

    const productIds = body.productIds;
    if (
      productIds !== undefined &&
      (!Array.isArray(productIds) ||
        productIds.length === 0 ||
        productIds.length > 1000 ||
        productIds.some((id: unknown) => !Number.isSafeInteger(id) || Number(id) <= 0))
    ) {
      res.status(400).json({ error: 'فهرست محصولات انتخاب‌شده معتبر نیست' });
      return;
    }

    const selectedIds = productIds ? Array.from(new Set(productIds as number[])) : null;
    const rows = selectedIds
      ? (() => {
          const found: Array<{ id: number; title: string; price: number; discount_price: number | null }> = [];
          for (let offset = 0; offset < selectedIds.length; offset += 800) {
            const batch = selectedIds.slice(offset, offset + 800);
            const placeholders = batch.map(() => '?').join(', ');
            found.push(...(db.prepare(
              `SELECT id, title, price, discount_price FROM products WHERE id IN (${placeholders})`
            ).all(...batch) as unknown as typeof found));
          }
          return found;
        })()
      : (db.prepare('SELECT id, title, price, discount_price FROM products').all() as unknown as Array<{
          id: number; title: string; price: number; discount_price: number | null;
        }>);

    if (selectedIds && rows.length !== selectedIds.length) {
      res.status(404).json({ error: 'یک یا چند محصول انتخاب‌شده پیدا نشد' });
      return;
    }
    if (rows.length === 0) {
      res.status(400).json({ error: 'هیچ محصولی برای تغییر قیمت وجود ندارد' });
      return;
    }

    const multiplier = 1 + percent / 100;
    const updates = rows.map((row) => ({
      ...row,
      nextPrice: Math.round(row.price * multiplier),
      nextDiscountPrice:
        row.discount_price !== null ? Math.round(row.discount_price * multiplier) : null,
    }));
    if (updates.some((row) => row.nextPrice <= 0 || (row.nextDiscountPrice !== null && row.nextDiscountPrice <= 0))) {
      res.status(400).json({ error: 'این درصد باعث صفر یا منفی شدن قیمت حداقل یکی از محصولات می‌شود؛ درصد کمتری انتخاب کنید' });
      return;
    }

    withTransaction(db, () => {
      const update = db.prepare(
        'UPDATE products SET price = ?, discount_price = ?, updated_at = ? WHERE id = ?'
      );
      const now = new Date().toISOString();
      for (const row of updates) {
        update.run(row.nextPrice, row.nextDiscountPrice, now, row.id);
      }
    });

    writeAudit(
      req,
      'bulk_update',
      'product',
      null,
      `تعدیل گروهی قیمت ${updates.length} محصول به میزان ${percent > 0 ? '+' : ''}${percent}%`
    );

    res.json({
      updatedCount: updates.length,
      percent,
      scope: selectedIds ? 'selected' : 'all',
      message: `قیمت ${updates.length} محصول با موفقیت به‌روزرسانی شد`,
    });
  });

  router.post('/products', (req: AuthenticatedRequest, res) => {
    const {
      sku,
      title,
      subtitle,
      description,
      category,
      brand,
      price,
      discountPrice,
      stock,
      lowStockThreshold,
      warehouseLocation,
      images,
      imageUrl,
      specs,
      isFeatured,
      isActive,
    } = req.body || {};

    if (typeof sku !== 'string' || !sku.trim() || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'کد کالا (SKU) و عنوان محصول الزامی است' });
      return;
    }

    const validCategories = taxonomyRepo.listCategories(true).map((c) => c.slug);
    if (typeof category !== 'string' || !validCategories.includes(category)) {
      res.status(400).json({ error: 'دسته‌بندی انتخاب‌شده معتبر نیست' });
      return;
    }

    if (typeof brand !== 'string' || !brand.trim()) {
      res.status(400).json({ error: 'انتخاب برند محصول الزامی است' });
      return;
    }

    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      res.status(400).json({ error: 'قیمت محصول باید بزرگ‌تر از صفر باشد' });
      return;
    }

    if (productRepo.findBySku(sku)) {
      res.status(409).json({ error: 'کد کالا (SKU) تکراری است' });
      return;
    }

    const candidateImages = Array.isArray(images)
      ? images.filter((u): u is string => typeof u === 'string' && isSafeAssetUrl(u))
      : typeof imageUrl === 'string' && isSafeAssetUrl(imageUrl)
        ? [imageUrl]
        : [];

    if (candidateImages.length < 2) {
      res.status(400).json({ error: 'هر محصول باید حداقل ۲ تصویر معتبر داشته باشد' });
      return;
    }

    const slugBase = title
      .trim()
      .toLowerCase()
      .replace(/[^\w\u0600-\u06FF-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    const slug = `${slugBase || sku.trim().toLowerCase()}-${Date.now().toString(36)}`;

    const parsedDiscount =
      discountPrice !== null && discountPrice !== '' && Number(discountPrice) > 0
        ? Number(discountPrice)
        : null;

    const created = productRepo.create({
      sku,
      slug,
      title,
      subtitle: typeof subtitle === 'string' ? subtitle : '',
      description: typeof description === 'string' ? description : '',
      category,
      brand,
      price: numPrice,
      discountPrice: parsedDiscount,
      stock: Number.isFinite(Number(stock)) ? Number(stock) : 0,
      lowStockThreshold: Number.isFinite(Number(lowStockThreshold)) ? Number(lowStockThreshold) : 5,
      warehouseLocation: typeof warehouseLocation === 'string' ? warehouseLocation : 'A-01',
      images: candidateImages,
      specs: specs && typeof specs === 'object' ? specs : {},
      isFeatured: Boolean(isFeatured),
      isActive: isActive !== false,
    });

    inventoryRepo.recordLog({
      productId: created.id,
      actorId: req.user!.id,
      previousStock: 0,
      newStock: created.stock,
      reason: 'تعریف محصول جدید در پنل مدیریت',
    });

    writeAudit(
      req,
      'create',
      'product',
      created.id,
      `ایجاد محصول جدید «${created.title}» (${created.sku})`
    );

    res.status(201).json({ product: created });
  });

  router.put('/products/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    const existing = productRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'محصول یافت نشد' });
      return;
    }

    const body = req.body || {};
    if (body.category !== undefined) {
      const validCategories = taxonomyRepo.listCategories(true).map((c) => c.slug);
      if (!validCategories.includes(body.category)) {
        res.status(400).json({ error: 'دسته‌بندی نامعتبر است' });
        return;
      }
    }

    let nextImages: string[] | undefined;
    if (body.images !== undefined) {
      if (!Array.isArray(body.images)) {
        res.status(400).json({ error: 'لیست تصاویر نامعتبر است' });
        return;
      }
      const clean = body.images.filter(
        (u: unknown): u is string => typeof u === 'string' && isSafeAssetUrl(u)
      );
      if (clean.length < 2) {
        res.status(400).json({ error: 'هر محصول باید حداقل ۲ تصویر معتبر داشته باشد' });
        return;
      }
      nextImages = clean;
    }

    const updated = productRepo.update(id, {
      sku: body.sku,
      title: body.title,
      subtitle: body.subtitle,
      description: body.description,
      category: body.category,
      brand: body.brand,
      price: body.price !== undefined ? Number(body.price) : undefined,
      discountPrice:
        body.discountPrice === null || body.discountPrice === ''
          ? null
          : body.discountPrice !== undefined
            ? Number(body.discountPrice)
            : undefined,
      stock: body.stock !== undefined ? Number(body.stock) : undefined,
      lowStockThreshold:
        body.lowStockThreshold !== undefined ? Number(body.lowStockThreshold) : undefined,
      warehouseLocation: body.warehouseLocation,
      images: nextImages,
      specs: body.specs,
      isFeatured: body.isFeatured,
      isActive: body.isActive,
    });

    if (updated && updated.stock !== existing.stock) {
      inventoryRepo.recordLog({
        productId: id,
        actorId: req.user!.id,
        previousStock: existing.stock,
        newStock: updated.stock,
        reason: 'ویرایش موجودی از پنل مدیریت',
      });
      if (existing.stock <= 0 && updated.stock > 0) {
        alertRepo.notifyProductRestocked(id);
      }
    }

    if (updated) {
      writeAudit(
        req,
        'update',
        'product',
        updated.id,
        `ویرایش محصول «${updated.title}» (موجودی: ${updated.stock})`
      );
    }

    res.json({ product: updated });
  });

  router.delete('/products/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    const existing = productRepo.findById(id);
    try {
      const deleted = productRepo.delete(id);
      if (!deleted) {
        res.status(404).json({ error: 'محصول یافت نشد' });
        return;
      }
      writeAudit(
        req,
        'delete',
        'product',
        id,
        `حذف محصول «${existing?.title || id}» (${existing?.sku || ''})`
      );
      res.json({ ok: true });
    } catch {
      res.status(409).json({
        error:
          'این محصول در سفارش‌های ثبت‌شده وجود دارد و قابل حذف کامل نیست. می‌توانید آن را غیرفعال کنید.',
      });
    }
  });

  // Taxonomy Management (Categories, Brands, Predefined Specs)
  router.get('/taxonomy', (_req, res) => {
    res.json({
      categories: taxonomyRepo.listCategories(true),
      brands: taxonomyRepo.listBrands(true),
      specOptions: taxonomyRepo.listSpecOptions(),
    });
  });

  router.post('/categories', (req, res) => {
    const { slug, name, skuPrefix, description } = req.body || {};
    if (
      typeof slug !== 'string' ||
      !/^[a-z0-9-]+$/i.test(slug.trim()) ||
      typeof name !== 'string' ||
      !name.trim() ||
      typeof skuPrefix !== 'string' ||
      !skuPrefix.trim()
    ) {
      res.status(400).json({ error: 'اسلاگ انگلیسی، نام دسته‌بندی و پیشوند SKU الزامی است' });
      return;
    }
    try {
      const category = taxonomyRepo.createCategory({
        slug,
        name,
        skuPrefix,
        description: typeof description === 'string' ? description : '',
      });
      res.status(201).json({ category });
    } catch {
      res.status(409).json({ error: 'این دسته‌بندی قبلاً ثبت شده است' });
    }
  });

  router.patch('/categories/:id', (req, res) => {
    taxonomyRepo.toggleCategoryActive(Number(req.params.id), Boolean(req.body?.isActive));
    res.json({ ok: true });
  });

  router.delete('/categories/:id', (req, res) => {
    taxonomyRepo.deleteCategory(Number(req.params.id));
    res.json({ ok: true });
  });

  router.post('/brands', (req, res) => {
    const { name, skuCode } = req.body || {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof skuCode !== 'string' ||
      !skuCode.trim()
    ) {
      res.status(400).json({ error: 'نام برند و کد کوتاه SKU برند الزامی است' });
      return;
    }
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    try {
      const brand = taxonomyRepo.createBrand({
        slug: slug || skuCode.toLowerCase(),
        name,
        skuCode,
      });
      res.status(201).json({ brand });
    } catch {
      res.status(409).json({ error: 'این برند قبلاً تعریف شده است' });
    }
  });

  router.patch('/brands/:id', (req, res) => {
    taxonomyRepo.toggleBrandActive(Number(req.params.id), Boolean(req.body?.isActive));
    res.json({ ok: true });
  });

  router.delete('/brands/:id', (req, res) => {
    taxonomyRepo.deleteBrand(Number(req.params.id));
    res.json({ ok: true });
  });

  router.post('/spec-options', (req, res) => {
    const { specType, value } = req.body || {};
    if (!VALID_SPEC_TYPES.includes(specType) || typeof value !== 'string' || !value.trim()) {
      res.status(400).json({ error: 'نوع ویژگی و مقدار معتبر الزامی است' });
      return;
    }
    try {
      const option = taxonomyRepo.createSpecOption(specType, value);
      res.status(201).json({ option });
    } catch {
      res.status(409).json({ error: 'این مقدار قبلاً در لیست ثبت شده است' });
    }
  });

  router.delete('/spec-options/:id', (req, res) => {
    taxonomyRepo.deleteSpecOption(Number(req.params.id));
    res.json({ ok: true });
  });

  // Coupons / Discount Codes Management
  router.get('/coupons', (_req, res) => {
    res.json({ coupons: couponRepo.listAll() });
  });

  router.post('/coupons', (req, res) => {
    const {
      code,
      discountType,
      discountValue,
      minOrderAmount,
      maxDiscountAmount,
      usageLimit,
      perUserLimit,
      expiresAt,
    } = req.body || {};

    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{3,24}$/.test(code.trim())) {
      res.status(400).json({ error: 'کد تخفیف باید ۳ تا ۲۴ کاراکتر انگلیسی/عدد باشد' });
      return;
    }
    const type = discountType === 'fixed' ? 'fixed' : 'percent';
    const val = Number(discountValue);
    if (!Number.isFinite(val) || val <= 0 || (type === 'percent' && val > 95)) {
      res.status(400).json({ error: 'مقدار تخفیف نامعتبر است' });
      return;
    }

    try {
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
      writeAudit(
        req as AuthenticatedRequest,
        'create',
        'coupon',
        coupon.id,
        `ایجاد کد تخفیف «${coupon.code}»`
      );
      res.status(201).json({ coupon });
    } catch {
      res.status(409).json({ error: 'این کد تخفیف قبلاً ثبت شده است' });
    }
  });

  router.patch('/coupons/:id', (req, res) => {
    couponRepo.toggleActive(Number(req.params.id), Boolean(req.body?.isActive));
    res.json({ ok: true });
  });

  router.delete('/coupons/:id', (req, res) => {
    couponRepo.delete(Number(req.params.id));
    res.json({ ok: true });
  });

  // Group Timed Flash Sale Campaigns
  router.get('/campaigns', (_req, res) => {
    res.json({ campaigns: campaignRepo.listAll() });
  });

  router.post('/campaigns', (req, res) => {
    const { title, description, startsAt, endsAt, isActive, items } = req.body || {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (cleanTitle.length < 3) {
      res.status(400).json({ error: 'عنوان جشنواره تخفیف باید حداقل ۳ کاراکتر باشد' });
      return;
    }

    const startMs = new Date(startsAt || Date.now()).getTime();
    const endMs = new Date(endsAt || '').getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      res.status(400).json({ error: 'تاریخ پایان باید بعد از تاریخ شروع جشنواره باشد' });
      return;
    }

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'حداقل یک محصول با قیمت تخفیف‌خورده انتخاب کنید' });
      return;
    }

    const cleanItems: Array<{ productId: number; flashPrice: number }> = [];
    for (const row of items) {
      const pid = Number(row?.productId);
      const price = Number(row?.flashPrice);
      const prod = Number.isInteger(pid) && pid > 0 ? productRepo.findById(pid) : null;
      if (!prod || !Number.isFinite(price) || price <= 0 || price >= prod.price) {
        res.status(400).json({
          error: prod
            ? `قیمت جشنواره برای «${prod.title}» باید کمتر از قیمت اصلی محصول باشد`
            : 'یک یا چند محصول انتخاب‌شده نامعتبر است',
        });
        return;
      }
      cleanItems.push({ productId: pid, flashPrice: Math.round(price) });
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
      req as AuthenticatedRequest,
      'create',
      'campaign',
      campaign.id,
      `ایجاد جشنواره تخفیف «${campaign.title}»`
    );
    res.status(201).json({ campaign });
  });

  router.patch('/campaigns/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه جشنواره نامعتبر است' });
      return;
    }
    campaignRepo.toggleActive(id, Boolean(req.body?.isActive));
    writeAudit(req, 'toggle', 'campaign', id, `تغییر وضعیت جشنواره شناسه ${id}`);
    res.json({ ok: true });
  });

  router.delete('/campaigns/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    campaignRepo.delete(id);
    writeAudit(req, 'delete', 'campaign', id, `حذف جشنواره شناسه ${id}`);
    res.json({ ok: true });
  });

  // Contact & Registered Support Inbox
  router.get('/messages', (_req, res) => {
    res.json({ messages: contactRepo.listAll() });
  });

  router.patch('/messages/:id', (req, res) => {
    contactRepo.markRead(Number(req.params.id));
    res.json({ ok: true });
  });

  router.get('/support', (req, res) => {
    if (!supportRepo) {
      res.json({ items: [], total: 0, page: 1, pageSize: 12, totalPages: 1 });
      return;
    }
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'open';
    const status = rawStatus === 'answered' || rawStatus === 'all' ? rawStatus : 'open';
    const result = supportRepo.listPaginatedForAdmin({
      status,
      search: typeof req.query.search === 'string' ? req.query.search : '',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  router.post('/support/:id/reply', (req: AuthenticatedRequest, res) => {
    if (!supportRepo) {
      res.status(501).json({ error: 'بخش پیام‌های پشتیبانی فعال نیست' });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه پیام نامعتبر است' });
      return;
    }
    const { adminReply } = req.body || {};
    const cleanReply = typeof adminReply === 'string' ? adminReply.trim() : '';
    if (cleanReply.length < 2 || cleanReply.length > 2500) {
      res.status(400).json({ error: 'متن پاسخ پشتیبانی باید حداقل ۲ کاراکتر باشد' });
      return;
    }
    const updated = supportRepo.reply(id, {
      adminId: req.user!.id,
      adminName: req.user!.fullName || req.user!.username,
      adminReply: cleanReply,
    });
    if (!updated) {
      res.status(404).json({ error: 'پیام پشتیبانی یافت نشد' });
      return;
    }
    writeAudit(req, 'reply', 'support', id, `ثبت پاسخ پشتیبانی برای تیکت «${updated.subject}»`);
    res.json({ ticket: updated });
  });

  // Users & Roles Management
  router.get('/users', (req, res) => {
    const rawRole = typeof req.query.role === 'string' ? req.query.role : 'all';
    const role = VALID_ROLES.includes(rawRole as UserRole) ? (rawRole as UserRole) : 'all';
    const result = userRepo.listPaginatedForAdmin({
      role,
      search: typeof req.query.search === 'string' ? req.query.search : '',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  router.post('/users', (req, res) => {
    const { username, email, fullName, password, role } = req.body || {};
    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      res.status(400).json({ error: usernameCheck.error });
      return;
    }
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.errors[0], passwordErrors: pwCheck.errors });
      return;
    }
    if (!VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'نقش کاربری نامعتبر است' });
      return;
    }
    if (userRepo.findByIdentifier(username) || userRepo.findByIdentifier(email)) {
      res.status(409).json({ error: 'نام کاربری یا ایمیل تکراری است' });
      return;
    }

    const created = userRepo.create({
      username,
      email,
      fullName: typeof fullName === 'string' && fullName.trim() ? fullName.trim() : username,
      passwordHash: hashPassword(password),
      role,
    });

    writeAudit(
      req as AuthenticatedRequest,
      'create',
      'user',
      created.id,
      `ایجاد کاربر «${created.username}» با نقش ${created.role}`
    );
    res.status(201).json({ user: created });
  });

  router.patch('/users/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه کاربر نامعتبر است' });
      return;
    }

    const target = userRepo.findById(id);
    if (!target) {
      res.status(404).json({ error: 'کاربر یافت نشد' });
      return;
    }

    const { role, isActive, fullName } = req.body || {};
    if (role !== undefined && !VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'نقش نامعتبر است' });
      return;
    }

    if (target.id === req.user!.id && ((role && role !== 'admin') || isActive === false)) {
      res.status(400).json({ error: 'مدیر فعلی نمی‌تواند نقش یا وضعیت حساب خود را غیرفعال کند' });
      return;
    }

    const updated = userRepo.updateRoleAndStatus(id, { role, isActive, fullName });
    writeAudit(
      req,
      'update',
      'user',
      id,
      `ویرایش حساب «${target.username}» (نقش: ${updated?.role}, فعال: ${updated?.isActive ? 'بله' : 'خیر'})`
    );
    res.json({ user: updated });
  });

  router.post('/users/:id/reset-password', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه کاربر نامعتبر است' });
      return;
    }
    const target = userRepo.findById(id);
    if (!target) {
      res.status(404).json({ error: 'کاربر یافت نشد' });
      return;
    }

    const { newPassword } = req.body || {};
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.errors[0], passwordErrors: pwCheck.errors });
      return;
    }

    userRepo.updatePasswordHash(id, hashPassword(newPassword));
    writeAudit(req, 'reset_password', 'user', id, `بازنشانی رمز عبور کاربر «${target.username}»`);
    res.json({ ok: true });
  });

  // Orders Management
  router.get('/orders', (req, res) => {
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status = VALID_ORDER_STATUSES.includes(rawStatus as OrderStatus)
      ? (rawStatus as OrderStatus)
      : 'all';
    const result = orderRepo.listPaginatedForAdmin({
      status,
      search: typeof req.query.search === 'string' ? req.query.search : '',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  router.patch('/orders/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = orderRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'سفارش یافت نشد' });
      return;
    }

    const { status, trackingCode } = req.body || {};
    const nextStatus: OrderStatus = status !== undefined ? status : existing.status;
    if (!VALID_ORDER_STATUSES.includes(nextStatus)) {
      res.status(400).json({ error: 'وضعیت سفارش نامعتبر است' });
      return;
    }

    const cleanTrackingCode =
      typeof trackingCode === 'string' ? trackingCode.trim().slice(0, 64) || null : undefined;

    let updated;
    try {
      updated = withTransaction(db, () => {
        const current = orderRepo.findById(id);
        if (!current) return null;

        if (current.status === 'cancelled' && nextStatus !== 'cancelled') {
          throw new Error('ORDER_ALREADY_CANCELLED');
        }

        // A repeated cancellation is idempotent: never restore stock twice.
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
              actorId: req.user!.id,
              previousStock: product.stock,
              newStock: nextStock,
              reason: `بازگشت موجودی بابت لغو سفارش ${current.orderNumber}`,
            });
          }
        }

        return orderRepo.updateStatus(id, nextStatus, cleanTrackingCode);
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      if (reason === 'ORDER_ALREADY_SHIPPED') {
        res.status(409).json({
          error:
            'سفارش ارسال‌شده یا تحویل‌شده را نمی‌توان مستقیماً لغو کرد؛ باید فرآیند مرجوعی ثبت شود',
        });
        return;
      }
      if (reason === 'ORDER_ALREADY_CANCELLED') {
        res.status(409).json({ error: 'سفارش لغوشده قابل بازگشت به چرخه ارسال نیست' });
        return;
      }
      throw error;
    }

    if (!updated) {
      res.status(404).json({ error: 'سفارش یافت نشد' });
      return;
    }

    if (updated) {
      writeAudit(
        req,
        'update_status',
        'order',
        updated.orderNumber,
        `تغییر وضعیت سفارش ${updated.orderNumber} از ${existing.status} به ${updated.status}`
      );
    }

    res.json({ order: updated });
  });

  // Reviews Moderation
  router.get('/reviews', (req, res) => {
    const allowedStatuses: Array<ReviewModerationStatus | 'all'> = [
      'pending',
      'approved',
      'rejected',
      'all',
    ];
    const allowedBands: AdminReviewRatingBand[] = ['all', '1-2', '2-3', '3-4', '4-5'];
    const allowedSorts: AdminReviewSortOption[] = ['newest', 'oldest', 'rating_desc', 'rating_asc'];

    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'pending';
    const rawBand = typeof req.query.ratingBand === 'string' ? req.query.ratingBand : 'all';
    const rawSort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

    const result = reviewRepo.listPaginatedForAdmin({
      status: allowedStatuses.includes(rawStatus as ReviewModerationStatus | 'all')
        ? (rawStatus as ReviewModerationStatus | 'all')
        : 'pending',
      ratingBand: allowedBands.includes(rawBand as AdminReviewRatingBand)
        ? (rawBand as AdminReviewRatingBand)
        : 'all',
      sort: allowedSorts.includes(rawSort as AdminReviewSortOption)
        ? (rawSort as AdminReviewSortOption)
        : 'newest',
      search: typeof req.query.search === 'string' ? req.query.search : '',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  router.patch('/reviews/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = reviewRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'نظر یافت نشد' });
      return;
    }

    const body = req.body || {};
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
      res.status(400).json({ error: 'وضعیت تایید نظر نامعتبر است' });
      return;
    }

    const updated = reviewRepo.setModerationStatus(id, nextStatus);
    productRepo.recalculateRating(existing.productId);
    writeAudit(req, 'moderate', 'review', id, `تغییر وضعیت دیدگاه #${id} به ${nextStatus}`);
    res.json({ review: updated });
  });

  router.delete('/reviews/:id', (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = reviewRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'نظر یافت نشد' });
      return;
    }

    reviewRepo.delete(id);
    productRepo.recalculateRating(existing.productId);
    writeAudit(req, 'delete', 'review', id, `حذف دیدگاه #${id}`);
    res.json({ ok: true });
  });

  // Hero Banners Management
  router.get('/banners', (_req, res) => {
    res.json({ banners: bannerRepo ? bannerRepo.listAll() : [] });
  });

  router.post('/banners', (req: AuthenticatedRequest, res) => {
    if (!bannerRepo) {
      res.status(501).json({ error: 'ماژول بنرهای اسلایدر فعال نیست' });
      return;
    }
    const { title, subtitle, kicker, ctaLabel, ctaPath, imageUrl, sortOrder, isActive } =
      req.body || {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (cleanTitle.length < 3) {
      res.status(400).json({ error: 'عنوان بنر باید حداقل ۳ کاراکتر باشد' });
      return;
    }
    if (typeof imageUrl !== 'string' || !isSafeAssetUrl(imageUrl)) {
      res.status(400).json({ error: 'آدرس تصویر بنر معتبر نیست' });
      return;
    }
    const cleanPath =
      typeof ctaPath === 'string' && ctaPath.trim().startsWith('/') ? ctaPath.trim() : '/shop';

    const banner = bannerRepo.create({
      title: cleanTitle,
      subtitle: typeof subtitle === 'string' ? subtitle : '',
      kicker: typeof kicker === 'string' ? kicker : '',
      ctaLabel: typeof ctaLabel === 'string' ? ctaLabel : 'مشاهده پیشنهادها',
      ctaPath: cleanPath,
      imageUrl: imageUrl.trim(),
      sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0,
      isActive: isActive !== false,
    });
    writeAudit(req, 'create', 'banner', banner.id, `ایجاد بنر اسلایدر «${banner.title}»`);
    res.status(201).json({ banner });
  });

  router.put('/banners/:id', (req: AuthenticatedRequest, res) => {
    if (!bannerRepo) {
      res.status(501).json({ error: 'ماژول بنرهای اسلایدر فعال نیست' });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه بنر نامعتبر است' });
      return;
    }
    const body = req.body || {};
    if (
      body.imageUrl !== undefined &&
      (typeof body.imageUrl !== 'string' || !isSafeAssetUrl(body.imageUrl))
    ) {
      res.status(400).json({ error: 'آدرس تصویر بنر معتبر نیست' });
      return;
    }
    const updated = bannerRepo.update(id, {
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
      res.status(404).json({ error: 'بنر یافت نشد' });
      return;
    }
    writeAudit(req, 'update', 'banner', updated.id, `ویرایش بنر اسلایدر «${updated.title}»`);
    res.json({ banner: updated });
  });

  router.delete('/banners/:id', (req: AuthenticatedRequest, res) => {
    if (!bannerRepo) {
      res.status(501).json({ error: 'ماژول بنرهای اسلایدر فعال نیست' });
      return;
    }
    const id = Number(req.params.id);
    const existing = bannerRepo.findById(id);
    if (!bannerRepo.delete(id)) {
      res.status(404).json({ error: 'بنر یافت نشد' });
      return;
    }
    writeAudit(req, 'delete', 'banner', id, `حذف بنر اسلایدر «${existing?.title || id}»`);
    res.json({ ok: true });
  });

  // Admin Audit Logs
  router.get('/audit-logs', (req, res) => {
    if (!auditRepo) {
      res.json({ items: [], total: 0, page: 1, pageSize: 12, totalPages: 1 });
      return;
    }
    const result = auditRepo.listPaginated({
      entityType: typeof req.query.entityType === 'string' ? req.query.entityType : 'all',
      search: typeof req.query.search === 'string' ? req.query.search : '',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  // Logs & Settings
  router.get('/logs', (req, res) => {
    const result = inventoryRepo.listLogsPaginated({
      exactDate: typeof req.query.exactDate === 'string' ? req.query.exactDate : '',
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : '',
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : '',
      search: typeof req.query.search === 'string' ? req.query.search : '',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  router.get('/settings', (_req, res) => {
    res.json({ settings: settingsRepo.getSettings() });
  });

  router.put('/settings', (req: AuthenticatedRequest, res) => {
    const updated = settingsRepo.updateSettings(req.body || {});
    writeAudit(
      req,
      'update',
      'settings',
      'store_config',
      `بروزرسانی تنظیمات فروشگاه («${updated.storeName}»)`
    );
    res.json({ settings: updated });
  });

  return router;
}
