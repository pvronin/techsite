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
import { calculateCouponDiscount, getEffectivePrice } from '../src/shared/catalog';

test('scrypt password hashing and HMAC session tokens round-trip cleanly', () => {
  const hash = hashPassword('StrongPass123');
  assert.equal(verifyPassword('StrongPass123', hash), true);
  assert.equal(verifyPassword('WrongPass123', hash), false);

  const token = signSessionToken(42, 'warehouse_keeper');
  const decoded = verifySessionToken(token);
  assert.ok(decoded);
  assert.equal(decoded.sub, 42);
  assert.equal(decoded.role, 'warehouse_keeper');
});

test('SQLite schema enforces single review per user per product, multi-image products, and keeps zero seeded admins', () => {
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
    passwordHash: hashPassword('SaraPass123'),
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
  assert.equal(userRepo.updatePasswordHash(customer.id, hashPassword('NewSaraPass99')), true);
  assert.equal(verifyPassword('NewSaraPass99', userRepo.findById(customer.id)!.passwordHash), true);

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
  reviewRepo.create({
    productId: target.id,
    userId: customer.id,
    rating: 5,
    title: 'کیفیت عالی',
    comment: 'عملکرد بسیار سریع و نمایشگر فوق‌العاده',
    pros: ['باتری عالی', 'کیفیت ساخت بالا'],
    cons: ['قیمت بالا'],
  });
  productRepo.recalculateRating(target.id);

  const updated = productRepo.findById(target.id)!;
  assert.equal(updated.reviewCount, beforeCount + 1);
  if (beforeCount === 0) {
    assert.equal(updated.ratingAvg, 5);
  }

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

test('Taxonomy, Coupons, and Contact repositories persist and query cleanly', () => {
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
    expiresAt: null,
  });
  const check = calculateCouponDiscount(10000000, coupon);
  assert.equal(check.valid, true);
  assert.equal(check.discountAmount, 2000000);
  couponRepo.incrementUsage(coupon.id);
  assert.equal(couponRepo.findByCode('tech20')?.usedCount, 1);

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

test('Multi-address book enforces ownership, back-in-stock alerts trigger on restock, flash campaigns apply lowest price, and sales analytics aggregate seeded orders', () => {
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
    passwordHash: hashPassword('StrongPass1A'),
    role: 'customer',
  });
  const userB = userRepo.create({
    username: 'user_b',
    email: 'b@example.com',
    fullName: 'کاربر ب',
    passwordHash: hashPassword('StrongPass1B'),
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
  assert.equal(getEffectivePrice(enriched), Math.min(enriched.discountPrice ?? enriched.price, flashPrice));

  // Sales analytics non-empty on seeded orders
  const analytics = orderRepo.getSalesAnalytics();
  assert.equal(analytics.dailySales.length, 14);
  assert.equal(analytics.monthlySales.length, 6);
  assert.ok(analytics.averageOrderValue > 0);
  assert.ok(analytics.topProducts.length > 0);
  assert.ok(analytics.categoryBreakdown.length > 0);
});
