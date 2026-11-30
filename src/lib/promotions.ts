import type { Promotion } from '../types';
import { money } from './rules';
export function promotionPhase(
  p: Pick<Promotion, 'active' | 'starts_at' | 'ends_at'>,
  now = Date.now(),
): 'hidden' | 'upcoming' | 'ended' | 'active' {
  if (!p.active) return 'hidden';
  if (now < Date.parse(p.starts_at)) return 'upcoming';
  if (now >= Date.parse(p.ends_at)) return 'ended';
  return 'active';
}
export function promotionClock(
  p: Pick<Promotion, 'active' | 'starts_at' | 'ends_at'>,
  now = Date.now(),
) {
  const phase = promotionPhase(p, now);
  const target = Date.parse(phase === 'upcoming' ? p.starts_at : p.ends_at);
  const seconds =
    phase === 'ended' || phase === 'hidden'
      ? 0
      : Math.max(0, Math.ceil((target - now) / 1000));
  return {
    phase,
    parts: [
      Math.floor(seconds / 86400),
      Math.floor((seconds % 86400) / 3600),
      Math.floor((seconds % 3600) / 60),
      seconds % 60,
    ],
  };
}
export const promotionLabel = (p: Promotion) =>
  p.discount_type === 'special_price'
    ? money(p.discount_amount || 1)
    : p.discount_type === 'fixed'
      ? `−${money(p.discount_amount || 0)}`
      : `−${p.discount_percent}%`;
export function promotionPrice(price: number, p: Promotion) {
  return Math.max(
    1,
    p.discount_type === 'special_price'
      ? Math.min(price, p.discount_amount || price)
      : p.discount_type === 'fixed'
        ? price - (p.discount_amount || 0)
        : Math.floor((price * (100 - p.discount_percent)) / 100),
  );
}

export const promotionProductIds = (p: Promotion) => [
  ...new Set([p.product_id, ...(p.product_ids || [])]),
];
