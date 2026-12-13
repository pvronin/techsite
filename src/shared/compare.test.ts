import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareTwoProducts,
  parseCapacityGb,
  parseRefreshHz,
  parseWarrantyMonths,
} from './compare';
import type { Product } from './types';

function makeProduct(partial: Partial<Product>): Product {
  return {
    id: 1,
    sku: 'TST-1',
    slug: 'tst-1',
    title: 'Test Product',
    subtitle: '',
    description: '',
    category: 'laptop',
    brand: 'Test',
    price: 50_000_000,
    discountPrice: null,
    flashSale: null,
    stock: 5,
    lowStockThreshold: 2,
    warehouseLocation: 'A-01',
    imageUrl: '/img.jpg',
    images: ['/img.jpg', '/img2.jpg'],
    specs: {},
    ratingAvg: 4,
    reviewCount: 2,
    isFeatured: false,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...partial,
  };
}

test('spec unit parsers normalize TB/GB, Hz, and Persian/English warranty durations', () => {
  assert.equal(parseCapacityGb('1TB SSD'), 1024);
  assert.equal(parseCapacityGb('512GB SSD'), 512);
  assert.equal(parseRefreshHz('16" 2.5K OLED 240Hz'), 240);
  assert.equal(parseWarrantyMonths('۱۸ ماه گارانتی رسمی'), 18);
  assert.equal(parseWarrantyMonths('۲۴ ماه گارانتی'), 24);
});

test('compareTwoProducts accurately highlights better effective price, rating, stock, and hardware specs', () => {
  const left = makeProduct({
    id: 1,
    price: 80_000_000,
    discountPrice: 72_000_000,
    ratingAvg: 4.8,
    reviewCount: 5,
    stock: 3,
    specs: {
      ram: '16GB',
      storage: '1TB SSD',
      display: '14" OLED 120Hz',
      battery: '75Wh',
      warranty: '۲۴ ماه گارانتی رسمی',
    },
  });

  const right = makeProduct({
    id: 2,
    price: 75_000_000,
    discountPrice: null,
    ratingAvg: 4.1,
    reviewCount: 4,
    stock: 10,
    specs: {
      ram: '32GB',
      storage: '512GB SSD',
      display: '16" OLED 240Hz',
      battery: '90Wh',
      warranty: '۱۸ ماه گارانتی',
    },
  });

  const result = compareTwoProducts(left, right);
  assert.equal(result.winners.price, 'left');
  assert.equal(result.winners.rating, 'left');
  assert.equal(result.winners.stock, 'right');
  assert.equal(result.winners.ram, 'right');
  assert.equal(result.winners.storage, 'left');
  assert.equal(result.winners.display, 'right');
  assert.equal(result.winners.battery, 'right');
  assert.equal(result.winners.warranty, 'left');
  assert.equal(result.leftAdvantages, 4);
  assert.equal(result.rightAdvantages, 4);
});
