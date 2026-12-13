import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOrderItems } from './order-items';

test('normalizeOrderItems merges duplicate product rows before stock validation', () => {
  assert.deepEqual(
    normalizeOrderItems([
      { productId: 4, quantity: 2 },
      { productId: 8, quantity: 1 },
      { productId: 4, quantity: 3 },
    ]),
    [
      { productId: 4, quantity: 5 },
      { productId: 8, quantity: 1 },
    ]
  );
});

test('normalizeOrderItems rejects invalid, empty, oversized, and unsafe carts', () => {
  assert.equal(normalizeOrderItems([]), null);
  assert.equal(normalizeOrderItems(null), null);
  assert.equal(normalizeOrderItems([{ productId: 2, quantity: 0 }]), null);
  assert.equal(normalizeOrderItems([{ productId: -1, quantity: 1 }]), null);
  assert.equal(
    normalizeOrderItems([
      { productId: 1, quantity: Number.MAX_SAFE_INTEGER },
      { productId: 1, quantity: 2 },
    ]),
    null
  );
  assert.equal(
    normalizeOrderItems(Array.from({ length: 101 }, (_, i) => ({ productId: i + 1, quantity: 1 }))),
    null
  );
});
