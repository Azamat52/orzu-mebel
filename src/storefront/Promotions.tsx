import { useNow } from '../hooks/useNow';
import {
  promotionPhase,
  promotionLabel,
  promotionPrice,
  promotionProductIds,
} from '../lib/promotions';
import { BackLink } from '../ui/BackLink';
import { useEffect, useState } from 'react';
import { ProductImage } from '../ui/ProductImage';
import { Link, useLocation } from 'react-router-dom';
import { getPromotions } from '../lib/api';
import { reportError } from '../lib/feedback';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { useShop } from '../store/useShop';
import type { Promotion } from '../types';
import { Brand } from '../ui/Brand';
import { Input } from '../ui/input';
import { EmptyState } from '../ui/EmptyState';
import { Loader } from '../ui/Loader';
import { money } from '../lib/rules';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
export function Promotions() {
  const location = useLocation();
  const [rows, setRows] = useState<Promotion[]>([]),
    [loading, setLoading] = useState(true);
  const now = useNow();
  const { products } = useShop(),
    { params, set } = useQueryFilters(),
    q = params.get('q') || '',
    period = params.get('period') || 'all';
  const refresh = async () => {
    try {
      setRows(await getPromotions());
    } catch (e) {
      reportError(e);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void refresh();
  }, []);
  useRealtime(supabase, ['orzu_promotions'], refresh);
  const visible = rows.filter(
    (p) =>
      p.active &&
      (period === 'all' || promotionPhase(p, now) === period) &&
      p.title.toLowerCase().includes(q.toLowerCase()) &&
      products.some((x) => promotionProductIds(p).includes(x.id)),
  );
  return (
    <main className="site-container py-8">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <Brand />
        <ThemeSwitcher />
        <BackLink className="" />
      </header>
      <h1 className="text-3xl font-semibold">Aksiyalar</h1>
      <p className="my-3 text-muted-foreground">
        Amaldagi, yaqinlashayotgan va yakunlangan takliflar.
      </p>
      <Input
        className="my-6 max-w-md"
        aria-label="Aksiya qidirish"
        placeholder="Aksiya qidirish"
        value={q}
        onChange={(e) => set({ q: e.target.value }, true)}
      />
      <label className="mb-6 flex items-center gap-3 text-sm">
        Aksiya davri
        <select value={period} onChange={(e) => set({ period: e.target.value })}>
          <option value="all">Barchasi</option>
          <option value="active">Faol</option>
          <option value="upcoming">Tez kunda</option>
          <option value="ended">Tugagan</option>
        </select>
      </label>
      {loading ? (
        <Loader />
      ) : !visible.length ? (
        <EmptyState title="Hozircha aksiya yo‘q" />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((p) => {
            const items = products.filter((x) => promotionProductIds(p).includes(x.id));
            const product = items[0];
            return (
              <article
                key={p.id}
                className="group overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-xl"
              >
                <Link
                  to={'/promotiondetail/' + p.id}
                  state={{ backgroundLocation: location }}
                  className="relative block aspect-[2/1] overflow-hidden bg-muted"
                >
                  <ProductImage
                    product={{ image: p.image || product.image, name: p.title }}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </Link>
                <div className="p-5">
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-primary">
                    {promotionLabel(p)}
                  </span>
                  <h2 className="mt-4 text-xl font-semibold">
                    <Link
                      to={'/promotiondetail/' + p.id}
                      state={{ backgroundLocation: location }}
                      className="transition-colors hover:text-primary"
                    >
                      {p.title}
                    </Link>
                  </h2>
                  <p className="my-2 text-sm text-muted-foreground">{p.description}</p>
                  <small>{items.length} ta mahsulot</small>
                  <Link
                    className="mt-4 inline-block text-primary underline"
                    to={'/promotiondetail/' + p.id}
                    state={{ backgroundLocation: location }}
                  >
                    Aksiyani ko‘rish
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
