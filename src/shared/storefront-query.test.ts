import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STOREFRONT_FILTERS,
  parseStorefrontSearchParams,
  serializeStorefrontQueryKey,
  serializeStorefrontSearchParams,
} from './storefront-query';

test('parseStorefrontSearchParams parses filters, arrays, numeric bounds, and page safely', () => {
  const params = new URLSearchParams(
    'q=macbook&brands=Apple,ASUS&rams=16GB&storages=512GB,1TB&oses=macOS%20Sequoia,Windows%2011%20Pro&minPrice=10000000&maxPrice=90000000&inStock=true&discounted=1&minRating=4&sort=price_asc&page=3'
  );
  const parsed = parseStorefrontSearchParams(params, 'laptop');

  assert.equal(parsed.page, 3);
  assert.equal(parsed.filters.category, 'laptop');
  assert.equal(parsed.filters.search, 'macbook');
  assert.deepEqual(parsed.filters.brands, ['Apple', 'ASUS']);
  assert.deepEqual(parsed.filters.rams, ['16GB']);
  assert.deepEqual(parsed.filters.storages, ['512GB', '1TB']);
  assert.deepEqual(parsed.filters.oses, ['macOS Sequoia', 'Windows 11 Pro']);
  assert.equal(parsed.filters.minPrice, 10_000_000);
  assert.equal(parsed.filters.maxPrice, 90_000_000);
  assert.equal(parsed.filters.inStockOnly, true);
  assert.equal(parsed.filters.discountedOnly, true);
  assert.equal(parsed.filters.minRating, 4);
  assert.equal(parsed.filters.sort, 'price_asc');
});

test('parseStorefrontSearchParams sanitizes invalid sort, negative numbers, and page', () => {
  const parsed = parseStorefrontSearchParams(
    {
      sort: 'invalid_sort',
      minPrice: '-500',
      minRating: '99',
      page: '0',
    },
    'all'
  );

  assert.equal(parsed.filters.sort, 'featured');
  assert.equal(parsed.filters.minPrice, null);
  assert.equal(parsed.filters.minRating, 0);
  assert.equal(parsed.page, 1);
});

test('serializeStorefrontSearchParams omits defaults and keeps key equality symmetric', () => {
  const empty = serializeStorefrontSearchParams(DEFAULT_STOREFRONT_FILTERS, 1);
  assert.equal(empty.toString(), '');

  const serialized = serializeStorefrontSearchParams(
    {
      ...DEFAULT_STOREFRONT_FILTERS,
      category: 'mobile',
      brands: ['Samsung'],
      inStockOnly: true,
      sort: 'price_desc',
    },
    2
  );
  assert.equal(serialized.toString(), 'brands=Samsung&inStock=true&sort=price_desc&page=2');

  const keyA = serializeStorefrontQueryKey(DEFAULT_STOREFRONT_FILTERS, 1);
  const keyB = serializeStorefrontQueryKey({ ...DEFAULT_STOREFRONT_FILTERS }, 1);
  assert.equal(keyA, keyB);
});
