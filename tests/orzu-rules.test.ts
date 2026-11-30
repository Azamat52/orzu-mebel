import test from 'node:test';
import assert from 'node:assert/strict';
import {
  updateQuantity,
  resolveCart,
  nextStatuses,
  validateCheckout,
} from '../src/lib/rules';
import type { Product } from '../src/types';
const products: Product[] = [
  {
    id: 'a',
    name: 'Test product',
    category: 'Test',
    price: 8900000,
    old_price: null,
    image: '',
    description: '',
    material: '',
    dimensions: '',
    stock: 3,
    active: true,
    featured: false,
  },
];
test('cart caps quantity at available stock and removes zero rows', () => {
  assert.deepEqual(updateQuantity([{ id: 'a', qty: 2 }], 'a', 1, 2), [
    { id: 'a', qty: 2 },
  ]);
  assert.deepEqual(updateQuantity([{ id: 'a', qty: 1 }], 'a', -1, 8), []);
  assert.deepEqual(updateQuantity([], 'a', 1, 0), []);
});
test('unavailable catalog rows do not mutate saved cart', () => {
  const cart = [{ id: products[0].id, qty: 2 }];
  assert.deepEqual(resolveCart(cart, []), []);
  assert.equal(cart.length, 1);
  assert.equal(resolveCart(cart, products)[0].product.price, 8900000);
});
test('terminal orders cannot reopen, preventing repeated cancellation restocks', () => {
  assert.deepEqual(nextStatuses('cancelled'), []);
  assert.deepEqual(nextStatuses('completed'), []);
  assert.deepEqual(nextStatuses('new'), ['confirmed', 'cancelled']);
});
test('checkout rejects missing delivery details but accepts pickup', () => {
  const input = {
    customer: 'Azamat',
    phone: '+998901234567',
    address: '',
    note: '',
    delivery: 'delivery' as const,
  };
  assert.throws(() => validateCheckout(input));
  assert.doesNotThrow(() => validateCheckout({ ...input, delivery: 'pickup' }));
  assert.throws(() => validateCheckout({ ...input, delivery: 'pickup', phone: 'bad' }));
});
