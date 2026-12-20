import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STOREFRONT_PAGE_SIZE,
  buildPaginationPages,
  calculateAverageRating,
  calculateCouponDiscount,
  calculateDiscountPercent,
  calculateDiscountPriceFromPercent,
  calculateMarginPercentFromPrices,
  calculateSellingPriceFromCost,
  calculateShippingCost,
  filterAndSortProducts,
  formatCountdownParts,
  generateProductSku,
  getEffectivePrice,
  getProductDiscountPercent,
  getStockState,
  isHalfShippingCity,
  paginateItems,
  resolveProductPricing,
} from './catalog';
import { parseUrlToRoute, routeToPath } from './routing';
import type { Coupon, Product, ProductFilters } from './types';

const sampleProducts: Product[] = [
  {
    id: 1,
    sku: 'LAP-APL-24G-1T',
    slug: 'macbook-pro-14',
    title: 'لپ‌تاپ اپل مک‌بوک پرو ۱۴',
    subtitle: 'تراشه M4 Pro',
    description: 'لپ‌تاپ حرفه‌ای برای برنامه‌نویسی و تدوین',
    category: 'laptop',
    brand: 'Apple',
    price: 120000000,
    discountPrice: 114000000,
    stock: 6,
    lowStockThreshold: 5,
    warehouseLocation: 'A-01',
    imageUrl: '/assets/images/product_laptop_pro_1796758619144.jpg',
    images: [
      '/src/assets/images/product_laptop_pro_1796758619144.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: { ram: '24GB', storage: '1TB SSD', processor: 'Apple M4 Pro' },
    ratingAvg: 4.8,
    reviewCount: 10,
    isFeatured: true,
    isActive: true,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 2,
    sku: 'MOB-SAM-12G-512G',
    slug: 'galaxy-s25-ultra',
    title: 'گوشی موبایل سامسونگ گلکسی S25 اولترا',
    subtitle: 'ظرفیت ۵۱۲ گیگابایت',
    description: 'پرچمدار دوربین و قلم هوشمند',
    category: 'mobile',
    brand: 'Samsung',
    price: 78000000,
    discountPrice: null,
    stock: 0,
    lowStockThreshold: 5,
    warehouseLocation: 'B-04',
    imageUrl: '/src/assets/images/product_phone_flagship_1796758619926.jpg',
    images: [
      '/src/assets/images/product_phone_flagship_1796758619926.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: { ram: '12GB', storage: '512GB' },
    ratingAvg: 3.5,
    reviewCount: 4,
    isFeatured: false,
    isActive: true,
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  },
];

const defaultFilters: ProductFilters = {
  search: '',
  category: 'all',
  brands: [],
  minPrice: null,
  maxPrice: null,
  inStockOnly: false,
  discountedOnly: false,
  minRating: 0,
  rams: [],
  storages: [],
  oses: [],
  sort: 'featured',
};

test('calculateAverageRating computes rounded average and handles empty lists', () => {
  assert.deepEqual(calculateAverageRating([]), { avg: 0, count: 0 });
  assert.deepEqual(calculateAverageRating([5, 4, 4]), { avg: 4.3, count: 3 });
  assert.deepEqual(calculateAverageRating([0, 5]), { avg: 2.5, count: 2 });
  assert.deepEqual(calculateAverageRating([4, 3]), { avg: 3.5, count: 2 });
});

test('calculateDiscountPercent returns accurate percentage', () => {
  assert.equal(calculateDiscountPercent(1000, 850), 15);
  assert.equal(calculateDiscountPercent(1000, null), 0);
  assert.equal(calculateDiscountPercent(1000, 1100), 0);
});

test('getStockState classifies in_stock, low_stock, and out_of_stock', () => {
  assert.equal(getStockState(0, 5), 'out_of_stock');
  assert.equal(getStockState(3, 5), 'low_stock');
  assert.equal(getStockState(10, 5), 'in_stock');
});

test('filterAndSortProducts filters by category, stock, discount, multi-RAM, brand, and query', () => {
  assert.equal(filterAndSortProducts(sampleProducts, defaultFilters).length, 2);
  assert.equal(
    filterAndSortProducts(sampleProducts, { ...defaultFilters, category: 'mobile' }).length,
    1
  );
  assert.equal(
    filterAndSortProducts(sampleProducts, { ...defaultFilters, inStockOnly: true }).length,
    1
  );
  assert.equal(
    filterAndSortProducts(sampleProducts, { ...defaultFilters, discountedOnly: true }).length,
    1
  );
  assert.equal(
    filterAndSortProducts(sampleProducts, { ...defaultFilters, rams: ['12GB', '24GB'] }).length,
    2
  );
  assert.equal(
    filterAndSortProducts(sampleProducts, { ...defaultFilters, rams: ['12GB'] }).length,
    1
  );
  assert.equal(
    filterAndSortProducts(sampleProducts, { ...defaultFilters, search: 'M4 Pro' }).length,
    1
  );
});

test('calculateShippingCost handles threshold, Mashhad/Neyshabur 50% discount, and free in-person pickup', () => {
  assert.equal(calculateShippingCost(0, 10000000, 250000), 0);
  assert.equal(calculateShippingCost(5000000, 10000000, 250000, 'تهران', 'delivery'), 250000);
  assert.equal(calculateShippingCost(5000000, 10000000, 250000, 'مشهد', 'delivery'), 125000);
  assert.equal(calculateShippingCost(5000000, 10000000, 250000, 'نیشابور', 'delivery'), 125000);
  assert.equal(calculateShippingCost(5000000, 10000000, 250000, 'تهران', 'in_person'), 0);
  assert.equal(calculateShippingCost(10000000, 10000000, 250000, 'تهران', 'delivery'), 0);
  assert.equal(isHalfShippingCity('مشهد'), true);
  assert.equal(isHalfShippingCity('نیشابور'), true);
  assert.equal(isHalfShippingCity('تهران'), false);
});

test('generateProductSku builds deterministic structured SKUs from category, brand, and specs', () => {
  assert.equal(
    generateProductSku({
      categoryPrefix: 'LAP',
      brandCode: 'ASU',
      ram: '16GB',
      storage: '1TB SSD',
    }),
    'LAP-ASU-16G-1TB'
  );
  assert.equal(
    generateProductSku({
      categoryPrefix: 'ACC',
      brandCode: 'SNY',
      modelHint: 'XM5',
    }),
    'ACC-SNY-XM5'
  );
});

test('calculateCouponDiscount validates percent/fixed coupons, min order, cap, perUserLimit, and expiry', () => {
  const percentCoupon: Coupon = {
    id: 1,
    code: 'AVA10',
    discountType: 'percent',
    discountValue: 10,
    minOrderAmount: 5000000,
    maxDiscountAmount: 2000000,
    usageLimit: 50,
    perUserLimit: 1,
    usedCount: 5,
    expiresAt: null,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
  };

  assert.equal(calculateCouponDiscount(3000000, percentCoupon).valid, false);
  assert.deepEqual(calculateCouponDiscount(10000000, percentCoupon, Date.now(), 0), {
    valid: true,
    discountAmount: 1000000,
  });
  assert.equal(calculateCouponDiscount(10000000, percentCoupon, Date.now(), 1).valid, false);
  assert.deepEqual(calculateCouponDiscount(50000000, percentCoupon), {
    valid: true,
    discountAmount: 2000000,
  });

  const expiredCoupon: Coupon = {
    ...percentCoupon,
    expiresAt: '2025-01-01T00:00:00Z',
  };
  assert.equal(calculateCouponDiscount(10000000, expiredCoupon).valid, false);
});

test('parseUrlToRoute and routeToPath round-trip semantic SEO routes, /compare, and 404 cleanly', () => {
  assert.deepEqual(parseUrlToRoute('/'), { view: 'home' });
  assert.deepEqual(parseUrlToRoute('/shop'), { view: 'store' });
  assert.deepEqual(parseUrlToRoute('/compare'), { view: 'compare' });
  assert.deepEqual(parseUrlToRoute('/category/laptop'), {
    view: 'category',
    categorySlug: 'laptop',
  });
  assert.deepEqual(parseUrlToRoute('/product/macbook-pro-14-m4-pro'), {
    view: 'product',
    slugOrId: 'macbook-pro-14-m4-pro',
  });
  assert.deepEqual(parseUrlToRoute('/deals'), { view: 'deals' });
  assert.deepEqual(parseUrlToRoute('/does-not-exist-404'), {
    view: 'not_found',
    path: '/does-not-exist-404',
  });
  assert.equal(routeToPath({ view: 'about' }), '/about');
  assert.equal(routeToPath({ view: 'contact' }), '/contact');
  assert.equal(routeToPath({ view: 'profile' }), '/profile');
  assert.equal(routeToPath({ view: 'deals' }), '/deals');
  assert.equal(routeToPath({ view: 'compare' }), '/compare');
});

test('getEffectivePrice, getProductDiscountPercent, and formatCountdownParts handle flash campaigns', () => {
  const withFlash: Product = {
    ...sampleProducts[0],
    price: 100000000,
    discountPrice: 92000000,
    flashSale: {
      campaignId: 1,
      campaignTitle: 'Flash Weekend',
      endsAt: new Date(Date.now() + 90061000).toISOString(),
      flashPrice: 85000000,
    },
  };

  assert.equal(getEffectivePrice(withFlash), 85000000);
  assert.equal(getProductDiscountPercent(withFlash), 15);
  assert.equal(
    filterAndSortProducts([withFlash], { ...defaultFilters, discountedOnly: true }).length,
    1
  );

  const now = 1700000000000;
  const future = new Date(now + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000).toISOString();
  assert.deepEqual(formatCountdownParts(future, now), {
    expired: false,
    days: 2,
    hours: 3,
    minutes: 4,
    seconds: 5,
  });

  const past = new Date(now - 5000).toISOString();
  assert.equal(formatCountdownParts(past, now).expired, true);
});

test('paginateItems slices 12 items per page with clamped page bounds and page ranges', () => {
  assert.equal(STOREFRONT_PAGE_SIZE, 12);
  const mockItems = Array.from({ length: 26 }, (_, idx) => idx + 1);

  const page1 = paginateItems(mockItems, 1, STOREFRONT_PAGE_SIZE);
  assert.equal(page1.page, 1);
  assert.equal(page1.total, 26);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.items.length, 12);
  assert.equal(page1.startIndex, 1);
  assert.equal(page1.endIndex, 12);

  const page3 = paginateItems(mockItems, 99, STOREFRONT_PAGE_SIZE);
  assert.equal(page3.page, 3);
  assert.deepEqual(page3.items, [25, 26]);
  assert.equal(page3.startIndex, 25);
  assert.equal(page3.endIndex, 26);

  const emptyPage = paginateItems([], 2, STOREFRONT_PAGE_SIZE);
  assert.equal(emptyPage.page, 1);
  assert.equal(emptyPage.totalPages, 1);
  assert.equal(emptyPage.startIndex, 0);
  assert.equal(emptyPage.endIndex, 0);

  assert.deepEqual(buildPaginationPages(1, 3), [1, 2, 3]);
  assert.deepEqual(buildPaginationPages(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
});

test('cost-plus pricing helpers calculate final selling price, margin percent, and discount price', () => {
  assert.equal(calculateSellingPriceFromCost(10_000_000, 20), 12_000_000);
  assert.equal(calculateSellingPriceFromCost(333_333, 15.5), 385_000);
  assert.equal(calculateSellingPriceFromCost(0, 20), 0);
  assert.equal(calculateSellingPriceFromCost(10_000_000, -5), 0);

  assert.equal(calculateMarginPercentFromPrices(10_000_000, 12_000_000), 20);
  assert.equal(calculateMarginPercentFromPrices(10_000_000, 12_550_000), 25.5);
  assert.equal(calculateMarginPercentFromPrices(0, 12_000_000), 0);

  // Discount is applied against the final selling price (after margin markup)
  const finalPrice = calculateSellingPriceFromCost(10_000_000, 20); // 12,000,000
  const discounted = calculateDiscountPriceFromPercent(finalPrice, 10); // 10,800,000
  assert.equal(discounted, 10_800_000);
  assert.equal(calculateDiscountPercent(finalPrice, discounted), 10);
  assert.equal(calculateDiscountPriceFromPercent(finalPrice, 0), null);
  assert.equal(calculateDiscountPriceFromPercent(finalPrice, 100), null);

  assert.deepEqual(
    resolveProductPricing({
      pricingMode: 'cost_plus',
      costPrice: 50_000_000,
      profitMarginPercent: 20,
    }),
    {
      ok: true,
      price: 60_000_000,
      costPrice: 50_000_000,
      profitMarginPercent: 20,
    }
  );
  assert.equal(
    resolveProductPricing({
      pricingMode: 'cost_plus',
      costPrice: 0,
      profitMarginPercent: 20,
    }).ok,
    false
  );
  assert.equal(
    resolveProductPricing({
      pricingMode: 'cost_plus',
      costPrice: 50_000_000,
      profitMarginPercent: 1500,
    }).ok,
    false
  );
  assert.deepEqual(
    resolveProductPricing({
      pricingMode: 'direct',
      price: 45_000_000,
      costPrice: null,
      profitMarginPercent: null,
    }),
    {
      ok: true,
      price: 45_000_000,
      costPrice: null,
      profitMarginPercent: null,
    }
  );
});
