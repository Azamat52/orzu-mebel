import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import reducer, { clearShopper, loadShop, persistShopper } from '../src/store/shopSlice';
import { nextStatuses } from '../src/lib/rules';
import { shopIsOpen } from '../src/lib/workHours';
import { statistics } from '../src/lib/statistics';
import type { Order } from '../src/types';
test('failed database mutation keeps confirmed cart; successful mutation hydrates DB state', () => {
  const store = configureStore({ reducer });
  const shopper = {
    cart: [{ id: 'a', qty: 1 }],
    favorites: [],
    checkout: {},
    tracking_tokens: [],
    request_id: 'id',
    updated_at: '',
  };
  store.dispatch(persistShopper.pending('a', { action: 'read' }));
  store.dispatch(persistShopper.fulfilled(shopper, 'a', { action: 'read' }));
  store.dispatch(persistShopper.pending('b', { action: 'cart_delta' }));
  store.dispatch(
    persistShopper.rejected(null, 'b', { action: 'cart_delta' }, 'Insufficient stock'),
  );
  assert.deepEqual(store.getState().cart, shopper.cart);
  assert.equal(store.getState().shopperPending, 0);
  assert.equal(store.getState().shopperError, 'Insufficient stock');
});
test('failed refresh clears loader and reports error', () => {
  const store = configureStore({ reducer });
  store.dispatch(loadShop.pending('a'));
  store.dispatch(loadShop.rejected(null, 'a', undefined, 'Offline'));
  assert.equal(store.getState().refreshing, false);
  assert.equal(store.getState().error, 'Offline');
});
test('pickup has a ready stage and working hours support overnight Tashkent time', () => {
  assert.deepEqual(nextStatuses('preparing', 'pickup'), ['ready', 'cancelled']);
  assert.deepEqual(nextStatuses('ready', 'pickup'), ['completed', 'cancelled']);
  assert.deepEqual(nextStatuses('ready', 'delivery'), []);
  const settings = {
    id: 1,
    phone: '123',
    address: 'Shop',
    delivery_fee: 0,
    accepting_orders: true,
    hours_enabled: true,
    opening_time: '22:00',
    closing_time: '06:00',
  };
  assert.equal(shopIsOpen(settings, new Date('2026-11-27T18:00:00Z')), true);
  assert.equal(shopIsOpen(settings, new Date('2026-11-27T07:00:00Z')), false);
});
test('statistics only count completed revenue and apply date and delivery filters', () => {
  const base = {
    id: '1',
    created_at: '2026-11-27T20:00:00Z',
    delivery: 'pickup',
    status: 'completed',
    total: 100,
    items: [{ name: 'Chair', qty: 2 }],
  } as Order;
  const data = statistics(
    [base, { ...base, id: '2', status: 'cancelled', total: 200 }],
    '2026-11-28',
    '2026-11-28',
    'pickup',
  );
  assert.equal(data.revenue, 100);
  assert.equal(data.cancelled, 1);
  assert.equal(data.products[0].qty, 2);
});

test('a late shopper response cannot restore another signed-out account state', () => {
  const store = configureStore({ reducer });
  store.dispatch(persistShopper.pending('old', { action: 'read' }));
  store.dispatch(clearShopper());
  store.dispatch(
    persistShopper.fulfilled(
      {
        cart: [{ id: 'old-product', qty: 1 }],
        favorites: [],
        checkout: { customer: 'Previous account' },
        tracking_tokens: [],
        request_id: 'old',
        updated_at: '',
      },
      'old',
      { action: 'read' },
    ),
  );
  assert.deepEqual(store.getState().cart, []);
  assert.deepEqual(store.getState().checkout, {});
  assert.equal(store.getState().shopperReady, false);
  assert.equal(store.getState().shopperPending, 0);
});
