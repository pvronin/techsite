import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { initializeSchema } from './db/sqlite';
import { seedInitialData } from './db/seed';
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from './utils/crypto';
import { SqliteUserRepository } from './repositories/user.repository';
import { SqliteProductRepository } from './repositories/product.repository';
import { SqliteReviewRepository } from './repositories/review.repository';
import { SqliteBookmarkRepository } from './repositories/bookmark.repository';
import { SqliteTaxonomyRepository } from './repositories/taxonomy.repository';
import { SqliteCouponRepository } from './repositories/coupon.repository';
import { SqliteContactRepository } from './repositories/contact.repository';
import { SqliteOrderRepository } from './repositories/order.repository';
import { SqliteAddressRepository } from './repositories/address.repository';
import { SqliteAlertRepository } from './repositories/alert.repository';
import { SqliteCampaignRepository } from './repositories/campaign.repository';
import { SqliteSupportRepository } from './repositories/support.repository';
import { SqliteInventoryRepository } from './repositories/inventory.repository';
import { SqliteBannerRepository } from './repositories/banner.repository';
import { SqliteAuditRepository } from './repositories/audit.repository';
import { calculateCouponDiscount, getEffectivePrice } from '../src/shared/catalog';
import { asyncSqliteGet, closeAsyncSqliteWorker } from './db/async-sqlite';

test('async scrypt password hashing and HMAC session tokens round-trip cleanly', async () => {
  const hash = await hashPassword('StrongPass123');
  assert.equal(await verifyPassword('StrongPass123', hash), true);
  assert.equal(await verifyPassword('WrongPass123', hash), false);

  const token = signSessionToken(42, 'warehouse_keeper');
  const decoded = verifySessionToken(token);
  assert.ok(decoded);
  assert.equal(decoded.sub, 42);
  assert.equal(decoded.role, 'warehouse_keeper');
});

test('SQLite schema enforces single review per user per product, multi-image products, and keeps zero seeded admins', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedInitialData(db);

  const userRepo = new SqliteUserRepository(db);
  const productRepo = new SqliteProductRepository(db);
  const reviewRepo = new SqliteReviewRepository(db);
  const bookmarkRepo = new SqliteBookmarkRepository(db);
  const orderRepo = new SqliteOrderRepository(db);

  // First-admin bootstrap must still be available on fresh seed
  assert.equal(userRepo.countAdmins(), 0);

  const customer = userRepo.create({
    username: 'sara_dev',
    email: 'sara@example.com',
    fullName: 'سارا محمدی',
    passwordHash: await hashPassword('SaraPass123'),
    role: 'customer',
  });

  const updatedProfile = userRepo.updateProfile(customer.id, {
    fullName: 'سارا محمدی‌پور',
    phone: '09121112233',
    city: 'مشهد',
    address: 'بلوار سجاد پلاک ۱۰',
    postalCode: '1234567890',
  });
  assert.equal(updatedProfile?.phone, '09121112233');
  assert.equal(updatedProfile?.city, 'مشهد');

  // Admin password reset helper
  assert.equal(userRepo.updatePasswordHash(customer.id, await hashPassword('NewSaraPass99')), true);
  assert.equal(
    await verifyPassword('NewSaraPass99', userRepo.findById(customer.id)!.passwordHash),
    true
  );

  const products = productRepo.listAll();
  assert.ok(products.length >= 14);
  const unreviewed = products.find((p) => p.reviewCount === 0) || products[0];
  const target = unreviewed;
  assert.ok(target.images.length >= 2);
  assert.equal(productRepo.findBySlugOrId(target.slug)?.id, target.id);

  // Seeded product with 3.5 fractional rating exists
  assert.ok(products.some((p) => p.ratingAvg === 3.5 && p.reviewCount >= 2));

  bookmarkRepo.add(customer.id, target.id);
  assert.deepEqual(bookmarkRepo.listProductIdsByUser(customer.id), [target.id]);

  const beforeCount = target.reviewCount;
  const createdReview = reviewRepo.create({
    productId: target.id,
    userId: customer.id,
    rating: 5,
    title: 'کیفیت عالی',
    comment: 'عملکرد بسیار سریع و نمایشگر فوق‌العاده',
    pros: ['باتری عالی', 'کیفیت ساخت بالا'],
    cons: ['قیمت بالا'],
  });
  assert.equal(createdReview.moderationStatus, 'pending');
  assert.equal(createdReview.isApproved, false);

  // Pending reviews stay hidden from public storefront and do not affect ratings until approved
  productRepo.recalculateRating(target.id);
  const beforeApproval = productRepo.findById(target.id)!;
  assert.equal(beforeApproval.reviewCount, beforeCount);
  assert.equal(
    reviewRepo.listByProduct(target.id, false).some((r) => r.id === createdReview.id),
    false
  );

  // Admin approves -> review becomes public and updates ratingAvg/reviewCount
  const approvedReview = reviewRepo.setModerationStatus(createdReview.id, 'approved');
  assert.equal(approvedReview?.moderationStatus, 'approved');
  assert.equal(approvedReview?.isApproved, true);
  productRepo.recalculateRating(target.id);

  const updated = productRepo.findById(target.id)!;
  assert.equal(updated.reviewCount, beforeCount + 1);
  if (beforeCount === 0) {
    assert.equal(updated.ratingAvg, 5);
  }
  assert.equal(
    reviewRepo.listByProduct(target.id, false).some((r) => r.id === createdReview.id),
    true
  );

  assert.throws(() => {
    reviewRepo.create({
      productId: target.id,
      userId: customer.id,
      rating: 1,
      title: 'تکراری',
      comment: 'نظر دوم نباید ثبت شود',
      pros: [],
      cons: [],
    });
  });

  // In-person order with 0 shipping cost persists cleanly
  const order = orderRepo.createOrder({
    orderNumber: 'AVA-TEST-101',
    userId: customer.id,
    customerName: customer.fullName,
    customerPhone: '09121112233',
    shippingCity: 'مشهد',
    shippingAddress: 'تحویل حضوری در فروشگاه آواتک',
    postalCode: '0000000000',
    paymentMethod: 'in_person',
    deliveryMethod: 'in_person',
    couponCode: null,
    discountAmount: 0,
    shippingCost: 0,
    totalAmount: 17400000,
    notes: null,
    items: [
      {
        productId: target.id,
        productTitle: target.title,
        productSku: target.sku,
        unitPrice: 17400000,
        quantity: 1,
      },
    ],
  });
  assert.equal(order.deliveryMethod, 'in_person');
  assert.equal(order.paymentMethod, 'in_person');
  assert.equal(order.shippingCost, 0);
});

test('Taxonomy, Coupons, and Contact repositories persist and query cleanly', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedInitialData(db);

  const taxonomyRepo = new SqliteTaxonomyRepository(db);
  const couponRepo = new SqliteCouponRepository(db);
  const contactRepo = new SqliteContactRepository(db);

  const categories = taxonomyRepo.listCategories(false);
  assert.ok(categories.some((c) => c.slug === 'laptop'));

  const newCat = taxonomyRepo.createCategory({
    slug: 'tablet',
    name: 'تبلت',
    skuPrefix: 'TAB',
    description: 'تبلت‌های حرفه‌ای و قلم‌دار',
  });
  assert.equal(newCat.skuPrefix, 'TAB');

  const newBrand = taxonomyRepo.createBrand({ slug: 'msi', name: 'MSI', skuCode: 'MSI' });
  assert.equal(newBrand.skuCode, 'MSI');

  const coupon = couponRepo.create({
    code: 'TECH20',
    discountType: 'percent',
    discountValue: 20,
    minOrderAmount: 1000000,
    maxDiscountAmount: 5000000,
    usageLimit: 10,
    perUserLimit: 1,
    expiresAt: null,
  });
  const check = calculateCouponDiscount(10000000, coupon, Date.now(), 0);
  assert.equal(check.valid, true);
  assert.equal(check.discountAmount, 2000000);
  couponRepo.incrementUsage(coupon.id);
  assert.equal(couponRepo.findByCode('tech20')?.usedCount, 1);

  const userRepo = new SqliteUserRepository(db);
  const phoneUser = userRepo.create({
    username: 'ali_phone',
    email: 'ali_phone@example.com',
    fullName: 'علی نوری',
    phone: '09151234567',
    passwordHash: await hashPassword('StrongPass123'),
    role: 'customer',
  });
  assert.equal(userRepo.findByIdentifier('09151234567')?.id, phoneUser.id);
  assert.equal(userRepo.findByIdentifier('۰۹۱۵۱۲۳۴۵۶۷')?.id, phoneUser.id);

  const orderRepo = new SqliteOrderRepository(db);
  const prod = new SqliteProductRepository(db).listAll()[0];
  const sampleOrder = orderRepo.createOrder({
    orderNumber: 'AVA-CPN-1',
    userId: phoneUser.id,
    customerName: phoneUser.fullName,
    customerPhone: phoneUser.phone,
    shippingCity: 'تهران',
    shippingAddress: 'خیابان ولیعصر پلاک ۱۰',
    postalCode: '1234567890',
    paymentMethod: 'online',
    deliveryMethod: 'delivery',
    couponCode: coupon.code,
    discountAmount: 2000000,
    shippingCost: 0,
    totalAmount: 8000000,
    notes: null,
    items: [
      {
        productId: prod.id,
        productTitle: prod.title,
        productSku: prod.sku,
        unitPrice: 10000000,
        quantity: 1,
      },
    ],
  });
  couponRepo.recordRedemption(coupon.id, phoneUser.id, sampleOrder.id);
  const usedByUser = couponRepo.countUserRedemptions(coupon.id, phoneUser.id);
  assert.equal(usedByUser, 1);
  assert.equal(calculateCouponDiscount(10000000, coupon, Date.now(), usedByUser).valid, false);

  const msg = contactRepo.create({
    name: 'علی رضایی',
    email: 'ali@example.com',
    phone: '09123456789',
    subject: 'مشاوره خرید لپ‌تاپ',
    message: 'سلام، برای برنامه‌نویسی کدام مدل مناسب‌تر است؟',
  });
  assert.equal(msg.status, 'new');
  contactRepo.markRead(msg.id);
  assert.equal(contactRepo.listAll()[0].status, 'read');
});

test('Multi-address book enforces ownership, back-in-stock alerts trigger on restock, flash campaigns apply lowest price, and sales analytics aggregate seeded orders', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedInitialData(db);

  const userRepo = new SqliteUserRepository(db);
  const addressRepo = new SqliteAddressRepository(db);
  const alertRepo = new SqliteAlertRepository(db);
  const campaignRepo = new SqliteCampaignRepository(db);
  const productRepo = new SqliteProductRepository(db);
  const orderRepo = new SqliteOrderRepository(db);

  const userA = userRepo.create({
    username: 'user_a',
    email: 'a@example.com',
    fullName: 'کاربر الف',
    passwordHash: await hashPassword('StrongPass1A'),
    role: 'customer',
  });
  const userB = userRepo.create({
    username: 'user_b',
    email: 'b@example.com',
    fullName: 'کاربر ب',
    passwordHash: await hashPassword('StrongPass1B'),
    role: 'customer',
  });

  const addr1 = addressRepo.create({
    userId: userA.id,
    label: 'منزل',
    recipientName: 'کاربر الف',
    phone: '09151112233',
    city: 'مشهد',
    address: 'بلوار وکیل‌آباد، پلاک ۱۰',
    postalCode: '9177911111',
  });
  const addr2 = addressRepo.create({
    userId: userA.id,
    label: 'محل کار',
    recipientName: 'کاربر الف',
    phone: '09151112233',
    city: 'نیشابور',
    address: 'خیابان امام خمینی، پلاک ۲۲',
    postalCode: '9311111111',
    isDefault: true,
  });
  assert.equal(addr1.isDefault, true);
  assert.equal(addr2.isDefault, true);
  assert.equal(addressRepo.listByUser(userA.id).filter((a) => a.isDefault).length, 1);

  // Cross-user IDOR guard: userB cannot update or delete userA's address
  assert.equal(
    addressRepo.update(userB.id, addr2.id, {
      label: 'هک',
      recipientName: 'هکر',
      phone: '09120000000',
      city: 'تهران',
      address: 'تست',
      postalCode: '1111111111',
    }),
    null
  );
  assert.equal(addressRepo.delete(userB.id, addr2.id), false);
  assert.equal(addressRepo.delete(userA.id, addr2.id), true);
  // Deleting default promotes remaining address
  assert.equal(addressRepo.listByUser(userA.id)[0].isDefault, true);

  // Out-of-stock alert subscribe -> restock -> markRead
  const outProduct = productRepo.listAll().find((p) => p.stock === 0)!;
  assert.ok(outProduct, 'Expected at least one seeded out-of-stock product');
  alertRepo.subscribe(userA.id, outProduct.id);
  assert.equal(alertRepo.hasPendingSubscription(userA.id, outProduct.id), true);
  const notifiedCount = alertRepo.notifyProductRestocked(outProduct.id);
  assert.equal(notifiedCount, 1);
  const alerts = alertRepo.listByUser(userA.id);
  assert.equal(alerts[0].status, 'notified');
  assert.equal(alerts[0].isRead, false);
  alertRepo.markRead(userA.id, alerts[0].id);
  assert.equal(alertRepo.listByUser(userA.id)[0].isRead, true);

  // Flash campaign enrichment on products
  const pSample = productRepo.listAll().find((p) => p.stock > 0)!;
  const flashPrice = Math.round(pSample.price * 0.75);
  campaignRepo.create({
    title: 'جشنواره تست لحظه‌ای',
    slug: 'test-flash-campaign',
    description: 'تست تخفیف گروهی',
    startsAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 3600000).toISOString(),
    isActive: true,
    items: [{ productId: pSample.id, flashPrice }],
  });
  const enriched = productRepo.findById(pSample.id)!;
  assert.ok(enriched.flashSale);
  assert.equal(
    getEffectivePrice(enriched),
    Math.min(enriched.discountPrice ?? enriched.price, flashPrice)
  );

  // Sales analytics non-empty on seeded orders
  const analytics = orderRepo.getSalesAnalytics();
  assert.equal(analytics.dailySales.length, 14);
  assert.equal(analytics.monthlySales.length, 6);
  assert.ok(analytics.averageOrderValue > 0);
  assert.ok(analytics.topProducts.length > 0);
  assert.ok(analytics.categoryBreakdown.length > 0);

  // Account-bound persistent support messaging
  const supportRepo = new SqliteSupportRepository(db);
  const ticketA = supportRepo.create({
    userId: userA.id,
    subject: 'پیگیری گارانتی لپ‌تاپ',
    message: 'سلام، کارت گارانتی من چطور فعال می‌شود؟',
  });
  assert.equal(ticketA.status, 'open');
  assert.equal(supportRepo.listByUser(userB.id).length, 0);
  assert.equal(supportRepo.listByUser(userA.id).length, 1);

  const answered = supportRepo.reply(ticketA.id, {
    adminId: userB.id,
    adminName: 'پشتیبانی آواتک',
    adminReply: 'به‌صورت خودکار از زمان ثبت سفارش فعال است.',
  });
  assert.equal(answered?.status, 'answered');
  assert.equal(answered?.userHasUnreadReply, true);
  supportRepo.markUserRepliesRead(userA.id);
  assert.equal(supportRepo.listByUser(userA.id)[0].userHasUnreadReply, false);
});

test('Admin paginated search, filter, column sort, review moderation filters, support queue, and log date filters work accurately', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedInitialData(db);

  const productRepo = new SqliteProductRepository(db);
  const orderRepo = new SqliteOrderRepository(db);
  const userRepo = new SqliteUserRepository(db);
  const reviewRepo = new SqliteReviewRepository(db);
  const supportRepo = new SqliteSupportRepository(db);
  const inventoryRepo = new SqliteInventoryRepository(db);

  // 1. Products pagination, search, stock filter, and sorting
  const prodPage1 = productRepo.listPaginatedForAdmin({
    page: 1,
    pageSize: 12,
    sortBy: 'price',
    sortDir: 'asc',
  });
  assert.equal(prodPage1.items.length, 12);
  assert.ok(prodPage1.total >= 20);
  assert.ok(prodPage1.totalPages >= 2);
  for (let i = 1; i < prodPage1.items.length; i += 1) {
    assert.ok(prodPage1.items[i].price >= prodPage1.items[i - 1].price);
  }
  const outStockOnly = productRepo.listPaginatedForAdmin({ stockFilter: 'out', pageSize: 20 });
  assert.ok(outStockOnly.total >= 1);
  assert.ok(outStockOnly.items.every((p) => p.stock === 0));
  const searchAsus = productRepo.listPaginatedForAdmin({ search: 'ASUS', pageSize: 20 });
  assert.ok(searchAsus.total >= 1);
  assert.ok(
    searchAsus.items.every(
      (p) => p.brand === 'ASUS' || p.title.includes('ASUS') || p.sku.includes('ASU')
    )
  );

  // 2. Orders search by orderNumber, status filter, and newest-first order
  const ordersPage = orderRepo.listPaginatedForAdmin({ page: 1, pageSize: 12 });
  assert.equal(ordersPage.items.length, 12);
  assert.ok(ordersPage.total >= 16);
  for (let i = 1; i < ordersPage.items.length; i += 1) {
    assert.ok(ordersPage.items[i].createdAt <= ordersPage.items[i - 1].createdAt);
  }
  const pendingOrders = orderRepo.listPaginatedForAdmin({ status: 'pending', pageSize: 20 });
  assert.ok(pendingOrders.total >= 1);
  assert.ok(pendingOrders.items.every((o) => o.status === 'pending'));
  const specificOrder = orderRepo.listPaginatedForAdmin({ search: 'AVA-HIST-101' });
  assert.equal(specificOrder.total, 1);
  assert.equal(specificOrder.items[0].orderNumber, 'AVA-HIST-101');

  // 3. Users search by email/username/phone/nationalCode and role filter
  const createdKeeper = userRepo.create({
    username: 'wh_keeper_test',
    email: 'wh_test@avatech.local',
    fullName: 'انباردار تست',
    phone: '09153214567',
    nationalCode: '0499370899',
    passwordHash: await hashPassword('StrongPass123'),
    role: 'warehouse_keeper',
  });
  assert.equal(createdKeeper.nationalCode, '0499370899');
  const ncUpdated = userRepo.updateProfile(createdKeeper.id, { nationalCode: '۰۴۹-۹۳۷۰۸۹۹' });
  assert.equal(ncUpdated?.nationalCode, '0499370899');
  const ncFound = userRepo.findByNationalCode('0499370899');
  assert.equal(ncFound?.id, createdKeeper.id);
  const ncSearch = userRepo.listPaginatedForAdmin({ search: '0499370899' });
  assert.equal(ncSearch.total, 1);

  const usersPage = userRepo.listPaginatedForAdmin({ page: 1, pageSize: 12 });
  assert.equal(usersPage.items.length, 12);
  assert.ok(usersPage.total >= 14);
  const warehouseUsers = userRepo.listPaginatedForAdmin({ role: 'warehouse_keeper' });
  assert.ok(warehouseUsers.total >= 2);
  assert.ok(warehouseUsers.items.every((u) => u.role === 'warehouse_keeper'));
  const phoneLookup = userRepo.listPaginatedForAdmin({ search: '09153214567' });
  assert.equal(phoneLookup.total, 1);

  // 4. Reviews moderation status, star rating band, and sorting
  const pendingReviews = reviewRepo.listPaginatedForAdmin({ status: 'pending', pageSize: 20 });
  assert.ok(pendingReviews.total >= 4);
  assert.ok(pendingReviews.items.every((r) => r.moderationStatus === 'pending'));
  const band45 = reviewRepo.listPaginatedForAdmin({
    status: 'all',
    ratingBand: '4-5',
    sort: 'rating_asc',
    pageSize: 50,
  });
  assert.ok(band45.total >= 1);
  assert.ok(band45.items.every((r) => r.rating >= 4 && r.rating <= 5));
  for (let i = 1; i < band45.items.length; i += 1) {
    assert.ok(band45.items[i].rating >= band45.items[i - 1].rating);
  }

  // 5. Support queue defaults to open only, and search finds answered tickets when requested
  const openTickets = supportRepo.listPaginatedForAdmin({ status: 'open', pageSize: 12 });
  assert.ok(openTickets.total >= 2);
  assert.ok(openTickets.items.every((tk) => tk.status === 'open'));
  const answeredTickets = supportRepo.listPaginatedForAdmin({
    status: 'answered',
    search: 'تیپاکس',
  });
  assert.ok(answeredTickets.total >= 1);
  assert.ok(answeredTickets.items.every((tk) => tk.status === 'answered'));

  // 6. Inventory logs exact date & range filtering + actor role attribution + pagination
  const allLogs = inventoryRepo.listLogsPaginated({ page: 1, pageSize: 12 });
  assert.equal(allLogs.items.length, 12);
  assert.ok(allLogs.total >= 16);
  const fullLogsCheck = inventoryRepo.listLogsPaginated({ page: 1, pageSize: 50 });
  const warehouseOpsLogs = fullLogsCheck.items.filter((l) => !l.reason.includes('سفارش مشتری'));
  assert.ok(warehouseOpsLogs.length >= 10);
  assert.ok(
    warehouseOpsLogs.every((l) => l.actorRole === 'warehouse_keeper' || l.actorRole === 'admin')
  );
  const sampleDate = allLogs.items[0].createdAt.slice(0, 10);
  const exactDateLogs = inventoryRepo.listLogsPaginated({ exactDate: sampleDate, pageSize: 30 });
  assert.ok(exactDateLogs.total >= 1);
  assert.ok(exactDateLogs.items.every((l) => l.createdAt.slice(0, 10) === sampleDate));
  const earliestDate = allLogs.items[allLogs.items.length - 1].createdAt.slice(0, 10);
  const rangeLogs = inventoryRepo.listLogsPaginated({
    fromDate: earliestDate,
    toDate: sampleDate,
    pageSize: 30,
  });
  assert.ok(rangeLogs.total >= exactDateLogs.total);
  assert.ok(
    rangeLogs.items.every(
      (l) => l.createdAt.slice(0, 10) >= earliestDate && l.createdAt.slice(0, 10) <= sampleDate
    )
  );
});

test('Live suggest, Hero Banners CRUD, Audit logs, and National Code on Orders work end-to-end', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedInitialData(db);

  const productRepo = new SqliteProductRepository(db);
  const bannerRepo = new SqliteBannerRepository(db);
  const auditRepo = new SqliteAuditRepository(db);
  const orderRepo = new SqliteOrderRepository(db);
  const userRepo = new SqliteUserRepository(db);

  // Expanded catalog & reviews checks
  const allProducts = productRepo.listAll(false);
  assert.ok(allProducts.length >= 28);
  const reviewedCount = allProducts.filter((p) => p.reviewCount > 0).length;
  assert.ok(reviewedCount >= 22);

  // Live search suggestions
  assert.deepEqual(productRepo.suggestActive('a'), []);
  const suggestions = productRepo.suggestActive('MacBook', 6);
  assert.ok(suggestions.length >= 1);
  assert.ok(suggestions.length <= 6);
  assert.ok(
    suggestions.every((s) => s.title.toLowerCase().includes('macbook') || s.brand === 'Apple')
  );

  // Hero Banners CRUD & sortOrder
  const initialBanners = bannerRepo.listActive();
  assert.ok(initialBanners.length >= 3);
  const newBanner = bannerRepo.create({
    title: 'کمپین ویژه بنر تست',
    subtitle: 'تخفیف نمایشگرها',
    kicker: 'تست',
    ctaLabel: 'مشاهده',
    ctaPath: '/deals',
    imageUrl: '/assets/images/hero_campaign_laptops_1796999443819.jpg',
    sortOrder: -1,
    isActive: true,
  });
  const ordered = bannerRepo.listActive();
  assert.equal(ordered[0].id, newBanner.id);
  bannerRepo.update(newBanner.id, { isActive: false });
  assert.equal(
    bannerRepo.listActive().some((b) => b.id === newBanner.id),
    false
  );
  assert.equal(bannerRepo.delete(newBanner.id), true);

  // Order with customerNationalCode & postalCode
  const customer = userRepo.listPaginatedForAdmin({ role: 'customer', pageSize: 1 }).items[0];
  const sampleProd = allProducts[0];
  const createdOrder = orderRepo.createOrder({
    orderNumber: 'AVA-NC-9001',
    userId: customer.id,
    customerName: 'علی رضایی',
    customerPhone: '09123456789',
    customerNationalCode: '0499370899',
    shippingCity: 'تهران',
    shippingAddress: 'خیابان ولیعصر پلاک ۲۲',
    postalCode: '1431654321',
    paymentMethod: 'online',
    deliveryMethod: 'delivery',
    couponCode: null,
    discountAmount: 0,
    shippingCost: 0,
    totalAmount: sampleProd.price,
    notes: null,
    items: [
      {
        productId: sampleProd.id,
        productTitle: sampleProd.title,
        productSku: sampleProd.sku,
        unitPrice: sampleProd.price,
        quantity: 1,
      },
    ],
  });
  assert.equal(createdOrder.customerNationalCode, '0499370899');
  assert.equal(createdOrder.postalCode, '1431654321');
  const orderSearch = orderRepo.listPaginatedForAdmin({ search: '0499370899' });
  assert.equal(orderSearch.total, 1);

  // Audit logs record & filter pagination
  auditRepo.record({
    actorId: customer.id,
    actorName: customer.fullName,
    actorUsername: customer.username,
    action: 'create',
    entityType: 'banner',
    entityId: '1',
    summary: 'ایجاد بنر تست برای اسلایدر',
  });
  auditRepo.record({
    actorId: customer.id,
    actorName: customer.fullName,
    actorUsername: customer.username,
    action: 'update',
    entityType: 'product',
    entityId: '2',
    summary: 'تغییر قیمت محصول',
  });
  const bannerLogs = auditRepo.listPaginated({ entityType: 'banner' });
  assert.equal(bannerLogs.total, 1);
  assert.equal(bannerLogs.items[0].entityType, 'banner');
  const searchLogs = auditRepo.listPaginated({ search: 'اسلایدر' });
  assert.equal(searchLogs.total, 1);

  // Category-scoped facets & OS filter checks
  const mobileFacets = productRepo.getStorefrontFacets('mobile');
  assert.ok(mobileFacets.osOptions.includes('iOS 18'));
  assert.ok(mobileFacets.osOptions.includes('Android 15'));
  assert.equal(
    mobileFacets.osOptions.some((o) => o.includes('Windows') || o.includes('macOS')),
    false
  );
  assert.equal(mobileFacets.brands.includes('Lenovo'), false);

  const laptopFacets = productRepo.getStorefrontFacets('laptop');
  assert.ok(laptopFacets.osOptions.some((o) => o.includes('Windows')));
  assert.ok(laptopFacets.osOptions.includes('macOS Sequoia'));
  assert.equal(laptopFacets.osOptions.includes('iOS 18'), false);

  const accFacets = productRepo.getStorefrontFacets('accessory');
  assert.deepEqual(accFacets.ramOptions, []);
  assert.deepEqual(accFacets.osOptions, []);

  const iosOnly = productRepo.listPaginatedForStorefront({
    category: 'mobile',
    oses: ['iOS 18'],
  });
  assert.ok(iosOnly.total >= 2);
  assert.ok(iosOnly.items.every((p) => p.category === 'mobile' && p.specs.os === 'iOS 18'));
});

test('SQLite worker executes queries asynchronously off the main thread', async () => {
  const row = await asyncSqliteGet<{ val: number }>('SELECT 1 + 1 AS val', [], ':memory:');
  assert.equal(row?.val, 2);
  await closeAsyncSqliteWorker();
});
