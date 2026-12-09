import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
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
  OrderStatus,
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
  campaignRepo: SqliteCampaignRepository
): Router {
  const router = Router();
  router.use(requireRole(['admin']));

  router.get('/overview', (_req, res) => {
    const products = productRepo.listAll(true);
    const orders = orderRepo.listAll();
    const totalRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((acc, o) => acc + o.totalAmount, 0);

    const stats: AdminOverviewStats = {
      totalRevenue,
      totalOrders: orders.length,
      pendingOrders: orders.filter((o) => o.status === 'pending' || o.status === 'processing').length,
      totalProducts: products.length,
      lowStockProducts: products.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length,
      outOfStockProducts: products.filter((p) => p.stock <= 0).length,
      totalUsers: userRepo.countAll(),
      totalReviews: reviewRepo.countAll(),
      analytics: orderRepo.getSalesAnalytics(),
    };

    res.json({ stats });
  });

  // Safe image upload for product photos (JPEG/PNG/WEBP <= 2.5MB)
  router.post('/upload', (req, res) => {
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'فایل تصویر ارسال نشده است' });
      return;
    }

    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'فقط فرمت‌های JPG، PNG و WebP مجاز هستند' });
      return;
    }

    const mime = match[1];
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > 2.5 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم تصویر نباید بیشتر از ۲.۵ مگابایت باشد' });
      return;
    }

    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    const filename = `prod_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'مسیر ذخیره نامعتبر است' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  // Products CRUD
  router.get('/products', (_req, res) => {
    res.json({ products: productRepo.listAll(true) });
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
      const clean = body.images.filter((u: unknown): u is string => typeof u === 'string' && isSafeAssetUrl(u));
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

    res.json({ product: updated });
  });

  router.delete('/products/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    try {
      const deleted = productRepo.delete(id);
      if (!deleted) {
        res.status(404).json({ error: 'محصول یافت نشد' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(409).json({
        error: 'این محصول در سفارش‌های ثبت‌شده وجود دارد و قابل حذف کامل نیست. می‌توانید آن را غیرفعال کنید.',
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
    if (typeof name !== 'string' || !name.trim() || typeof skuCode !== 'string' || !skuCode.trim()) {
      res.status(400).json({ error: 'نام برند و کد کوتاه SKU برند الزامی است' });
      return;
    }
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    try {
      const brand = taxonomyRepo.createBrand({ slug: slug || skuCode.toLowerCase(), name, skuCode });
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
    const { code, discountType, discountValue, minOrderAmount, maxDiscountAmount, usageLimit, expiresAt } =
      req.body || {};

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
        expiresAt: typeof expiresAt === 'string' && expiresAt.trim() ? expiresAt.trim() : null,
      });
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

    res.status(201).json({ campaign });
  });

  router.patch('/campaigns/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه جشنواره نامعتبر است' });
      return;
    }
    campaignRepo.toggleActive(id, Boolean(req.body?.isActive));
    res.json({ ok: true });
  });

  router.delete('/campaigns/:id', (req, res) => {
    const id = Number(req.params.id);
    campaignRepo.delete(id);
    res.json({ ok: true });
  });

  // Contact Messages Inbox
  router.get('/messages', (_req, res) => {
    res.json({ messages: contactRepo.listAll() });
  });

  router.patch('/messages/:id', (req, res) => {
    contactRepo.markRead(Number(req.params.id));
    res.json({ ok: true });
  });

  // Users & Roles Management
  router.get('/users', (_req, res) => {
    res.json({ users: userRepo.listAll() });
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
    res.json({ user: updated });
  });

  router.post('/users/:id/reset-password', (req, res) => {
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
    res.json({ ok: true });
  });

  // Orders Management
  router.get('/orders', (_req, res) => {
    res.json({ orders: orderRepo.listAll() });
  });

  router.patch('/orders/:id', (req, res) => {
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

    const updated = orderRepo.updateStatus(
      id,
      nextStatus,
      typeof trackingCode === 'string' ? trackingCode.trim() || null : undefined
    );

    res.json({ order: updated });
  });

  // Reviews Moderation
  router.get('/reviews', (_req, res) => {
    res.json({ reviews: reviewRepo.listAllForAdmin() });
  });

  router.patch('/reviews/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = reviewRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'نظر یافت نشد' });
      return;
    }

    const updated = reviewRepo.setApproval(id, Boolean(req.body?.isApproved));
    productRepo.recalculateRating(existing.productId);
    res.json({ review: updated });
  });

  router.delete('/reviews/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = reviewRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'نظر یافت نشد' });
      return;
    }

    reviewRepo.delete(id);
    productRepo.recalculateRating(existing.productId);
    res.json({ ok: true });
  });

  // Logs & Settings
  router.get('/logs', (_req, res) => {
    res.json({ logs: inventoryRepo.listLogs(100) });
  });

  router.get('/settings', (_req, res) => {
    res.json({ settings: settingsRepo.getSettings() });
  });

  router.put('/settings', (req, res) => {
    const updated = settingsRepo.updateSettings(req.body || {});
    res.json({ settings: updated });
  });

  return router;
}
