import test from 'node:test';
import assert from 'node:assert/strict';
import { promotionClock, promotionPrice, promotionPhase } from '../src/lib/promotions';
const start = Date.parse('2026-12-01T00:00:00Z');
const promotion = {
  id: 'a',
  title: 'Offer',
  product_id: 'p',
  discount_percent: 20,
  active: true,
  starts_at: new Date(start).toISOString(),
  ends_at: new Date(start + 90061000).toISOString(),
};
test('countdown boundaries use wall time and never show negative seconds', () => {
  assert.equal(promotionPhase(promotion, start - 1000), 'upcoming');
  assert.deepEqual(promotionClock(promotion, start - 1000).parts, [0, 0, 0, 1]);
  assert.deepEqual(promotionClock(promotion, start).parts, [1, 1, 1, 1]);
  assert.equal(promotionPhase(promotion, start), 'active');
  assert.equal(promotionPhase(promotion, start + 90061000), 'ended');
  assert.deepEqual(promotionClock(promotion, start + 100000000).parts, [0, 0, 0, 0]);
  assert.equal(promotionPhase({ ...promotion, active: false }, start), 'hidden');
});
test('percentage and fixed promotions use whole som and have a one-som floor', () => {
  assert.equal(promotionPrice(1000, promotion), 800);
  assert.equal(
    promotionPrice(1000, { ...promotion, discount_type: 'fixed', discount_amount: 350 }),
    650,
  );
  assert.equal(
    promotionPrice(1000, { ...promotion, discount_type: 'fixed', discount_amount: 5000 }),
    1,
  );
});
