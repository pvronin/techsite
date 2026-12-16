import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getClientIpFromHeaders,
  ProgressiveAccountLimiter,
  SlidingWindowRateLimiter,
} from '../middleware/rate-limit.middleware';
import { getServerContext } from '../db/bootstrap';
import { resolveAppUrl, resolveSessionSecret } from '../config/env';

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

test('ProgressiveAccountLimiter throttles across rotating IPs without permanent account lockout and resets on success', () => {
  const acctLimiter = new ProgressiveAccountLimiter(
    15 * 60 * 1000,
    3,
    [2_000, 5_000, 60_000],
    false
  );
  const accountKey = 'login-acct:victim@avatech.ir';

  // First 3 wrong passwords across different IPs consume grace threshold cleanly
  assert.equal(acctLimiter.recordFailure(accountKey, 1_000).allowed, true);
  assert.equal(acctLimiter.recordFailure(accountKey, 2_000).allowed, true);
  assert.equal(acctLimiter.recordFailure(accountKey, 3_000).allowed, true);

  // 4th wrong password triggers short 2s cooldown regardless of IP
  const step1 = acctLimiter.recordFailure(accountKey, 4_000);
  assert.equal(step1.allowed, false);
  assert.equal(step1.retryAfterSeconds, 2);
  assert.equal(acctLimiter.check(accountKey, 5_000).allowed, false);

  // Legitimate owner can retry once cooldown passes (no multi-hour lockout)
  assert.equal(acctLimiter.check(accountKey, 6_001).allowed, true);

  // 5th wrong password escalates to 5s, 6th caps at 60s
  const step2 = acctLimiter.recordFailure(accountKey, 6_100);
  assert.equal(step2.retryAfterSeconds, 5);
  const step3 = acctLimiter.recordFailure(accountKey, 12_000);
  assert.equal(step3.retryAfterSeconds, 60);

  // Successful login clears progressive delays immediately
  acctLimiter.reset(accountKey);
  assert.equal(acctLimiter.check(accountKey, 12_500).allowed, true);
});

test('Production config enforcement requires SESSION_SECRET (>=32 chars) and valid APP_URL outside Next build phase', () => {
  assert.throws(
    () => resolveSessionSecret({ NODE_ENV: 'production' }),
    /SESSION_SECRET must be set/
  );
  assert.throws(
    () =>
      resolveSessionSecret({
        NODE_ENV: 'production',
        SESSION_SECRET: 'replace-with-a-long-random-secret',
      }),
    /SESSION_SECRET must be set/
  );
  assert.throws(
    () =>
      resolveSessionSecret({
        NODE_ENV: 'production',
        SESSION_SECRET: 'too-short-production-secret-12',
      }),
    /SESSION_SECRET must be set/
  );
  assert.equal(
    resolveSessionSecret({ NODE_ENV: 'production', NEXT_PHASE: 'phase-production-build' }).length >=
      32,
    true
  );
  assert.equal(
    resolveSessionSecret({
      NODE_ENV: 'production',
      SESSION_SECRET: 'super-strong-prod-secret-value-32ch',
    }),
    'super-strong-prod-secret-value-32ch'
  );

  assert.throws(() => resolveAppUrl({ NODE_ENV: 'production' }), /APP_URL must be configured/);
  assert.equal(
    resolveAppUrl({ NODE_ENV: 'production', APP_URL: 'https://avatech.ir/' }),
    'https://avatech.ir'
  );
  assert.equal(resolveAppUrl({ NODE_ENV: 'development' }), '');
});

test('Cache utility, shared storefront route loader, and seed URLs work cleanly', async () => {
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
      getStorefrontRouteData,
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
    assert.equal(bootstrap.hasAdmin, false);
    assert.ok(bootstrap.categories.length >= 3);
    assert.ok(bootstrap.banners.length >= 1);
    assert.ok(bootstrap.banners.every((b) => b.imageUrl.startsWith('/assets/images/')));
    assert.ok(bootstrap.facets.brands.length >= 1);

    const homepage = getHomepageData();
    assert.ok(homepage.featuredOrDiscounted.length > 0);
    assert.ok(homepage.laptopProducts.length > 0);
    assert.ok(
      homepage.laptopProducts.every(
        (p) =>
          p.imageUrl.startsWith('/assets/images/') &&
          p.images.every((img) => img.startsWith('/assets/images/'))
      )
    );
    assert.ok(homepage.categoryTotals.laptop >= homepage.laptopProducts.length);

    const listing = getCatalogListingData({
      inStockOnly: true,
      sort: 'price_asc',
      page: 1,
      pageSize: 12,
    });
    assert.ok(listing.items.length > 0);
    assert.ok(listing.items.every((item) => item.stock > 0));

    const categoryRouteData = getStorefrontRouteData({
      categorySlug: 'laptop',
      searchParams: { sort: 'price_asc', inStock: '1' },
      pageName: 'خرید لپ‌تاپ',
      description: 'توضیح',
      routePath: '/category/laptop',
    });
    assert.ok(categoryRouteData.initialPagedProducts.items.length > 0);
    assert.ok(
      categoryRouteData.initialPagedProducts.items.every(
        (item) => item.category === 'laptop' && item.stock > 0
      )
    );
    assert.ok(categoryRouteData.facets.osOptions.includes('macOS Sequoia'));
    assert.equal(categoryRouteData.facets.osOptions.includes('iOS 18'), false);

    const mobileRouteData = getStorefrontRouteData({
      categorySlug: 'mobile',
      searchParams: { oses: 'iOS 18' },
      pageName: 'خرید موبایل',
      description: 'توضیح',
      routePath: '/category/mobile',
    });
    assert.ok(mobileRouteData.initialPagedProducts.items.length > 0);
    assert.ok(
      mobileRouteData.initialPagedProducts.items.every(
        (item) => item.category === 'mobile' && item.specs.os === 'iOS 18'
      )
    );
    assert.equal(mobileRouteData.facets.osOptions.includes('Windows 11 Pro'), false);

    const accRouteData = getStorefrontRouteData({
      categorySlug: 'accessory',
      searchParams: {},
      pageName: 'لوازم جانبی',
      description: 'توضیح',
      routePath: '/category/accessory',
    });
    assert.deepEqual(accRouteData.facets.ramOptions, []);
    assert.deepEqual(accRouteData.facets.osOptions, []);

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

    const { bootstrapFirstAdmin, getAuthBootstrapStatus } = await import('./auth-service');
    assert.equal(getAuthBootstrapStatus().hasAdmin, false);

    const bootCreated = await bootstrapFirstAdmin({
      body: {
        username: 'main_admin',
        email: 'admin@avatech.ir',
        fullName: 'مدیر اصلی آواتک',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      },
      clientIp: '192.168.1.25',
      isLocalRequest: false,
    });
    assert.equal(bootCreated.status, 201);
    assert.equal(bootCreated.body.user?.role, 'admin');
    assert.equal(getAuthBootstrapStatus().hasAdmin, true);
    assert.equal(getPublicBootstrapData().hasAdmin, true);

    const bootSecond = await bootstrapFirstAdmin({
      body: {
        username: 'second_admin',
        email: 'second@avatech.ir',
        fullName: 'مدیر دوم',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      },
      clientIp: '192.168.1.26',
      isLocalRequest: true,
    });
    assert.equal(bootSecond.status, 403);
  } finally {
    if (prevDbPath === undefined) {
      delete process.env.SQLITE_DB_PATH;
    } else {
      process.env.SQLITE_DB_PATH = prevDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('SQLite-backed rate limiters persist across instances and getClientIpFromHeaders resists X-Forwarded-For spoofing', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-rl-test-'));
  const prevDbPath = process.env.SQLITE_DB_PATH;
  process.env.SQLITE_DB_PATH = path.join(tempDir, 'store.sqlite');

  try {
    const { db } = getServerContext();

    // Two distinct instances share rate limit counts through SQLite
    const ipLimiterA = new SlidingWindowRateLimiter(10_000, 2, db);
    const ipLimiterB = new SlidingWindowRateLimiter(10_000, 2, db);
    assert.equal(ipLimiterA.record('ip:203.0.113.5', 1_000).allowed, true);
    assert.equal(ipLimiterB.record('ip:203.0.113.5', 2_000).remaining, 0);
    assert.equal(ipLimiterA.check('ip:203.0.113.5', 3_000).allowed, false);
    ipLimiterB.reset('ip:203.0.113.5');
    assert.equal(ipLimiterA.check('ip:203.0.113.5', 3_500).allowed, true);

    const acctA = new ProgressiveAccountLimiter(60_000, 2, [5_000, 15_000], db);
    const acctB = new ProgressiveAccountLimiter(60_000, 2, [5_000, 15_000], db);
    assert.equal(acctA.recordFailure('acct:ali', 1_000).allowed, true);
    assert.equal(acctB.recordFailure('acct:ali', 2_000).allowed, true);
    const cooldown = acctA.recordFailure('acct:ali', 3_000);
    assert.equal(cooldown.allowed, false);
    assert.equal(cooldown.retryAfterSeconds, 5);
    assert.equal(acctB.check('acct:ali', 4_000).allowed, false);
    acctB.reset('acct:ali');
    assert.equal(acctA.check('acct:ali', 4_500).allowed, true);

    // Local direct connection ignores spoofed X-Forwarded-For unless trustProxy is enabled
    assert.equal(
      getClientIpFromHeaders(
        { get: (name) => (name === 'x-forwarded-for' ? '1.2.3.4' : null) },
        '127.0.0.1'
      ),
      '127.0.0.1'
    );

    // Behind trusted proxy (1 hop), ignores client-spoofed leftmost IP and returns proxy-appended IP
    assert.equal(
      getClientIpFromHeaders(
        { get: (name) => (name === 'x-forwarded-for' ? '1.2.3.4, 198.51.100.77' : null) },
        '',
        { trustProxy: true, trustedProxyHops: 1 }
      ),
      '198.51.100.77'
    );

    // Default (TRUST_PROXY unset, non-Cloud-Run) fails closed even when fallbackRemote is empty
    const prevTrustProxy = process.env.TRUST_PROXY;
    const prevKService = process.env.K_SERVICE;
    delete process.env.TRUST_PROXY;
    delete process.env.K_SERVICE;
    try {
      assert.equal(
        getClientIpFromHeaders(
          {
            get: (name) =>
              name === 'x-forwarded-for' || name === 'cf-connecting-ip' ? '1.2.3.4' : null,
          },
          ''
        ),
        'unknown'
      );
    } finally {
      if (prevTrustProxy === undefined) delete process.env.TRUST_PROXY;
      else process.env.TRUST_PROXY = prevTrustProxy;
      if (prevKService === undefined) delete process.env.K_SERVICE;
      else process.env.K_SERVICE = prevKService;
    }

    // Strict untrusted proxy ignores headers even without fallback IP
    assert.equal(
      getClientIpFromHeaders(
        { get: (name) => (name === 'x-forwarded-for' ? '198.51.100.77' : null) },
        '',
        { trustProxy: false }
      ),
      'unknown'
    );

    // Real multi-process test: two separate OS processes share SQLite rate limit & backoff state
    const workerScript = `
      import { SlidingWindowRateLimiter, ProgressiveAccountLimiter } from './server/middleware/rate-limit.middleware.ts';
      const action = process.env.RL_ACTION;
      const ipLimiter = new SlidingWindowRateLimiter(60_000, 2);
      const acctLimiter = new ProgressiveAccountLimiter(60_000, 1, [5_000]);
      if (action === 'step1') {
        const r1 = ipLimiter.record('mp:ip', 10_000);
        const r2 = ipLimiter.record('mp:ip', 10_500);
        const a1 = acctLimiter.recordFailure('mp:acct', 10_000);
        console.log(JSON.stringify({ r1, r2, a1 }));
      } else {
        const ipCheck = ipLimiter.check('mp:ip', 11_000);
        const acctStep = acctLimiter.recordFailure('mp:acct', 11_000);
        console.log(JSON.stringify({ ipCheck, acctStep }));
      }
    `;
    const proc1Out = execFileSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '-e', workerScript],
      {
        cwd: process.cwd(),
        env: { ...process.env, RL_ACTION: 'step1' },
        encoding: 'utf8',
      }
    );
    const proc1Json = JSON.parse(proc1Out.trim()) as {
      r1: { allowed: boolean };
      r2: { remaining: number };
      a1: { allowed: boolean };
    };
    assert.equal(proc1Json.r1.allowed, true);
    assert.equal(proc1Json.r2.remaining, 0);
    assert.equal(proc1Json.a1.allowed, true);

    const proc2Out = execFileSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '-e', workerScript],
      {
        cwd: process.cwd(),
        env: { ...process.env, RL_ACTION: 'step2' },
        encoding: 'utf8',
      }
    );
    const proc2Json = JSON.parse(proc2Out.trim()) as {
      ipCheck: { allowed: boolean };
      acctStep: { allowed: boolean; retryAfterSeconds: number };
    };
    assert.equal(proc2Json.ipCheck.allowed, false);
    assert.equal(proc2Json.acctStep.allowed, false);
    assert.equal(proc2Json.acctStep.retryAfterSeconds, 5);
  } finally {
    if (prevDbPath === undefined) {
      delete process.env.SQLITE_DB_PATH;
    } else {
      process.env.SQLITE_DB_PATH = prevDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('getHomepageSnapshot fetches showcase, category slices, and totals in <= 4 SQL queries', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-hp-snap-'));
  const prevDbPath = process.env.SQLITE_DB_PATH;
  process.env.SQLITE_DB_PATH = path.join(tempDir, 'store.sqlite');

  try {
    const { db, productRepo } = getServerContext();

    let prepareCalls = 0;
    const origPrepare = db.prepare.bind(db);
    (db as unknown as { prepare: typeof db.prepare }).prepare = ((sql: string) => {
      prepareCalls += 1;
      return origPrepare(sql);
    }) as typeof db.prepare;

    const snapshot = productRepo.getHomepageSnapshot(12, 8);

    assert.ok(prepareCalls <= 4, `Expected <= 4 SQL queries, got ${prepareCalls}`);
    assert.ok(
      snapshot.featuredOrDiscounted.length > 0 && snapshot.featuredOrDiscounted.length <= 8
    );
    assert.ok(snapshot.laptopProducts.length > 0 && snapshot.laptopProducts.length <= 12);
    assert.ok(snapshot.mobileProducts.length > 0 && snapshot.mobileProducts.length <= 12);
    assert.ok(snapshot.accessoryProducts.length > 0 && snapshot.accessoryProducts.length <= 12);
    assert.ok(snapshot.laptopProducts.every((p) => p.category === 'laptop' && p.isActive));
    assert.ok(snapshot.mobileProducts.every((p) => p.category === 'mobile' && p.isActive));
    assert.ok(snapshot.accessoryProducts.every((p) => p.category === 'accessory' && p.isActive));
    assert.ok(snapshot.categoryTotals.laptop >= snapshot.laptopProducts.length);
    assert.ok(snapshot.categoryTotals.mobile >= snapshot.mobileProducts.length);
    assert.ok(snapshot.categoryTotals.accessory >= snapshot.accessoryProducts.length);
  } finally {
    if (prevDbPath === undefined) {
      delete process.env.SQLITE_DB_PATH;
    } else {
      process.env.SQLITE_DB_PATH = prevDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
