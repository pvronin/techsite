import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../../src/shared/types';
import {
  describeAdminProductChange,
  formatUserAgentSummary,
  getStockBadgeInfo,
} from './telegram-formatters';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 101,
    sku: 'AVA-TEST-01',
    slug: 'test-laptop',
    title: 'لپ‌تاپ تست آواتک',
    subtitle: 'مدل پایه',
    description: 'توضیحات نمونه',
    category: 'laptop',
    brand: 'ASUS',
    price: 50_000_000,
    discountPrice: null,
    stock: 10,
    lowStockThreshold: 5,
    warehouseLocation: 'A-01',
    imageUrl: '/assets/images/laptop_asus_1.png',
    images: ['/assets/images/laptop_asus_1.png', '/assets/images/laptop_asus_2.png'],
    specs: { processor: 'Core i7' },
    ratingAvg: 4.8,
    reviewCount: 12,
    isFeatured: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('describeAdminProductChange reports exact +1 stock increment cleanly', () => {
  const before = makeProduct({ stock: 5, lowStockThreshold: 5 });
  const after = makeProduct({ stock: 6, lowStockThreshold: 5 });

  const diff = describeAdminProductChange(before, after);
  assert.equal(diff.changed, true);
  assert.match(diff.actionTitle, /افزایش موجودی محصول/);
  assert.match(diff.actionTitle, /\+۱/);
  assert.equal(diff.details.length, 1);
  assert.match(diff.details[0], /۵/);
  assert.match(diff.details[0], /۶ عدد/);
  assert.match(diff.details[0], /\+۱/);
  assert.match(diff.auditSummary, /موجودی از ۵ به ۶/);
});

test('describeAdminProductChange flags out-of-stock and low-stock drops', () => {
  const before = makeProduct({ stock: 2, lowStockThreshold: 5 });
  const afterZero = makeProduct({ stock: 0, lowStockThreshold: 5 });

  const diffZero = describeAdminProductChange(before, afterZero);
  assert.equal(diffZero.changed, true);
  assert.match(diffZero.actionTitle, /🔴/);
  assert.match(diffZero.details[0], /ناموجود شد/);

  const afterLow = makeProduct({ stock: 1, lowStockThreshold: 5 });
  const diffLow = describeAdminProductChange(
    makeProduct({ stock: 6, lowStockThreshold: 5 }),
    afterLow
  );
  assert.match(diffLow.actionTitle, /📉 کاهش موجودی/);
  assert.match(diffLow.details[0], /موجودی کم/);
});

test('describeAdminProductChange formats price, discount, active status, and detects no-op', () => {
  const base = makeProduct({ price: 10_000_000, discountPrice: null, isActive: true });

  const noChange = describeAdminProductChange(base, makeProduct({ ...base }));
  assert.equal(noChange.changed, false);

  const priceAndToggle = describeAdminProductChange(
    base,
    makeProduct({ price: 12_000_000, discountPrice: 11_000_000, isActive: false })
  );
  assert.equal(priceAndToggle.changed, true);
  assert.equal(priceAndToggle.actionTitle, '✏️ ویرایش اطلاعات محصول');
  assert.equal(priceAndToggle.details.length, 3);
  assert.match(priceAndToggle.details[0], /<s>/);
  assert.match(priceAndToggle.details[0], /\+۲۰٪/);
  assert.match(priceAndToggle.details[1], /تنظیم شد روی/);
  assert.match(priceAndToggle.details[2], /🔴/);
});

test('getStockBadgeInfo returns traffic-light emojis by threshold', () => {
  const out = getStockBadgeInfo(0, 5);
  assert.equal(out.status, 'out');
  assert.equal(out.emoji, '🔴');

  const low = getStockBadgeInfo(3, 5);
  assert.equal(low.status, 'low');
  assert.equal(low.emoji, '🟠');

  const ok = getStockBadgeInfo(8, 5);
  assert.equal(ok.status, 'ok');
  assert.equal(ok.emoji, '🟢');
});

test('formatUserAgentSummary extracts concise readable browser and OS names', () => {
  assert.equal(
    formatUserAgentSummary(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    ),
    'Chrome روی Windows'
  );
  assert.equal(
    formatUserAgentSummary(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    ),
    'Safari روی iOS'
  );
  assert.equal(formatUserAgentSummary(''), 'نامشخص');
});
