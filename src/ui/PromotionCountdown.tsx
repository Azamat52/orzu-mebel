import type { Promotion } from '../types';
import { promotionClock } from '../lib/promotions';
const labels = {
  active: 'Tugashiga qoldi',
  upcoming: 'Tez kunda · boshlanishiga',
  ended: 'Tugagan',
  hidden: 'Yashirilgan',
};
export function PromotionCountdown({
  promotion,
  now,
}: {
  promotion: Promotion;
  now: number;
}) {
  const { phase, parts } = promotionClock(promotion, now);
  return (
    <div
      className={
        'my-4 rounded-xl border p-3 ' +
        (phase === 'ended' || phase === 'hidden'
          ? 'bg-muted text-muted-foreground'
          : 'border-primary/20 bg-primary/5')
      }
      data-phase={phase}
    >
      <p className="mb-2 text-sm font-semibold">{labels[phase]}</p>
      <div
        className="grid grid-cols-4 gap-2"
        aria-label={parts
          .map((v, i) => v + ' ' + ['kun', 'soat', 'daqiqa', 'soniya'][i])
          .join(' ')}
      >
        {parts.map((value, i) => (
          <div key={i} className="min-w-0 text-center">
            <span className="block rounded-lg border bg-card px-2 py-2 font-mono text-xl font-semibold tabular-nums">
              {String(value).padStart(2, '0')}
            </span>
            <span className="mt-1 block text-[10px] uppercase tracking-wide">
              {['Kun', 'Soat', 'Daq', 'Son'][i]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
