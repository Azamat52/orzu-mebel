import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useShop } from '../store/useShop';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import { RefreshButton } from '../ui/RefreshButton';
import { ProductCard } from './ProductCard';
export function LatestProducts() {
  const { products, refreshing, reload } = useShop();
  const track = useRef<HTMLDivElement>(null),
    [position, setPosition] = useState(0);
  const latest = [...products]
    .sort(
      (a, b) =>
        (b.created_at || '').localeCompare(a.created_at || '') ||
        b.id.localeCompare(a.id),
    )
    .slice(0, 4);
  useEffect(() => {
    const el = track.current;
    if (!el || latest.length < 2) return;
    const timer = window.setInterval(() => {
      if (
        document.hidden ||
        matchMedia('(max-width: 639px)').matches ||
        el.matches(':hover, :focus-within') ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        return;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
        el.scrollTo({ left: 0, behavior: 'smooth' });
      else move(1);
    }, 4500);
    return () => clearInterval(timer);
  }, [latest.length]);
  function move(delta: number) {
    const element = track.current;
    if (!element) return;
    const width = element.firstElementChild?.getBoundingClientRect().width || 300;
    element.scrollBy({
      left: delta * (width + 20),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  return (
    <section
      id="latest"
      className="site-container scroll-mt-28 py-10"
      aria-roledescription="carousel"
      aria-label="Yangi mahsulotlar"
    >
      <div className="section-title">
        <div>
          <p className="eyebrow">ENG SO‘NGGI TANLOVLAR</p>
          <h2>Yangi qo‘shilganlar</h2>
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton busy={refreshing} onClick={() => void reload()} />
          <Button
            variant="outline"
            size="icon"
            disabled={position <= 0}
            aria-label="Oldingi mahsulotlar"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={latest.length < 2 || position >= latest.length - 1}
            aria-label="Keyingi mahsulotlar"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      {!latest.length ? (
        <EmptyState title="Yangi mahsulotlar hali yo‘q" />
      ) : (
        <div
          ref={track}
          tabIndex={0}
          className="latest-track flex snap-x snap-mandatory gap-5 overflow-x-auto [scrollbar-width:none] pb-4 focus-visible:outline-ring"
          onScroll={(e) => {
            const el = e.currentTarget;
            const width =
              (el.firstElementChild?.getBoundingClientRect().width || 300) + 20;
            setPosition(
              el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
                ? latest.length - 1
                : Math.round(el.scrollLeft / width),
            );
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              move(1);
            }
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              move(-1);
            }
          }}
        >
          {latest.map((p, i) => (
            <div
              key={p.id}
              role="group"
              aria-label={`${i + 1} / ${latest.length}`}
              className="w-[85%] shrink-0 snap-start sm:w-[47%] lg:w-[31.5%]"
            >
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
