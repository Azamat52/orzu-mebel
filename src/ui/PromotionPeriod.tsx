import { CalendarDays } from 'lucide-react';
import type { Promotion } from '../types';
import { promotionPhase } from '../lib/promotions';
export function PromotionPeriod({
  promotion: p,
  now,
}: {
  promotion: Promotion;
  now: number;
}) {
  const phase = promotionPhase(p, now);
  const minutes = Math.max(0, Math.floor((Date.parse(p.ends_at) - now) / 60000));
  const days = Math.floor(minutes / 1440),
    hours = Math.floor((minutes % 1440) / 60),
    mins = minutes % 60;
  const left = days
    ? `${days} kun ${hours} soat ${mins} min`
    : hours
      ? `${hours} soat ${mins} min`
      : mins
        ? `${mins} min`
        : '1 minutdan kam';
  return (
    <div
      className="my-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
      data-phase={phase}
    >
      <span className="inline-flex items-center gap-1">
        <CalendarDays className="size-3.5" />
        {new Date(p.starts_at).toLocaleString('uz-UZ')} —{' '}
        {new Date(p.ends_at).toLocaleString('uz-UZ')}
      </span>
      <span
        className={
          'rounded-full px-2 py-1 font-medium ' +
          (phase === 'ended'
            ? 'bg-destructive/15 text-destructive'
            : 'bg-primary/10 text-primary')
        }
      >
        {phase === 'ended'
          ? 'Muddati tugagan'
          : phase === 'upcoming'
            ? 'Hali boshlanmagan'
            : phase === 'hidden'
              ? 'Yashirilgan'
              : left + ' qoldi'}
      </span>
    </div>
  );
}
