import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SlidingWindowRateLimiter } from '../middleware/rate-limit.middleware';

test('SlidingWindowRateLimiter enforces limits, computes Retry-After, expires old entries, and resets on demand', () => {
  const limiter = new SlidingWindowRateLimiter(10_000, 3, false);
  const key = 'login:test-user';

  assert.equal(limiter.check(key, 1000).allowed, true);
  assert.equal(limiter.record(key, 1000).allowed, true);
  assert.equal(limiter.record(key, 2000).allowed, true);
  assert.equal(limiter.record(key, 3000).remaining, 0);

  const blocked = limiter.check(key, 4000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 7);

  // Oldest timestamp (1000) falls outside the 10_000ms window at t = 11_001
  const recovered = limiter.check(key, 11_001);
  assert.equal(recovered.allowed, true);
  assert.equal(recovered.remaining, 1);

  limiter.reset(key);
  const afterReset = limiter.check(key, 11_001);
  assert.equal(afterReset.allowed, true);
  assert.equal(afterReset.remaining, 3);
});

test('Cache utility and SSR storefront loaders return and invalidate seeded catalog data', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-ssr-test-'));
  const tempDbPath = path.join(tempDir, 'store.sqlite');
  const prevDbPath = process.env.SQLITE_DB_PATH;
  process.env.SQLITE_DB_PATH = tempDbPath;

  try {
    const { getCachedValue, invalidateStoreCache } = await import('../utils/cache');
    const {
      getPublicBootstrapData,
      getHomepageData,
      getCatalogListingData,
      getProductDetailData,
      getDealsPageData,
      getComparePageData,
      getSitemapData,
    } = await import('./storefront-data');

    let calls = 0;
    const first = getCachedValue('unit-probe', 10_000, () => ++calls);
    const second = getCachedValue('unit-probe', 10_000, () => ++calls);
    assert.equal(first, 1);
    assert.equal(second, 1);

    invalidateStoreCache('unit-');
    const third = getCachedValue('unit-probe', 10_000, () => ++calls);
    assert.equal(third, 2);

    const bootstrap = getPublicBootstrapData();
    assert.ok(bootstrap.categories.length >= 3);
    assert.ok(bootstrap.banners.length >= 1);
    assert.ok(bootstrap.facets.brands.length >= 1);

    const homepage = getHomepageData();
    assert.ok(homepage.featuredOrDiscounted.length > 0);
    assert.ok(homepage.laptopProducts.length > 0);
    assert.ok(homepage.categoryTotals.laptop >= homepage.laptopProducts.length);

    const listing = getCatalogListingData({
      inStockOnly: true,
      sort: 'price_asc',
      page: 1,
      pageSize: 12,
    });
    assert.ok(listing.items.length > 0);
    assert.ok(listing.items.every((item) => item.stock > 0));

    const firstSlug = homepage.laptopProducts[0].slug;
    const detail = getProductDetailData(firstSlug);
    assert.ok(detail);
    assert.equal(detail.product.slug, firstSlug);
    assert.ok(Array.isArray(detail.reviews));

    const deals = getDealsPageData();
    assert.ok(deals.campaigns.length > 0);
    assert.ok(deals.discountedProducts.length > 0);

    const compare = getComparePageData();
    assert.ok(compare.length >= 2);

    const sitemap = getSitemapData();
    assert.ok(sitemap.products.some((p) => p.slug === firstSlug));
  } finally {
    if (prevDbPath === undefined) {
      delete process.env.SQLITE_DB_PATH;
    } else {
      process.env.SQLITE_DB_PATH = prevDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
