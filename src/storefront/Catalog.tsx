import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { useShop } from '../store/useShop';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/input';
import { RefreshButton } from '../ui/RefreshButton';
import { ProductCard } from './ProductCard';
export function Catalog() {
  const { products, categories, favorites, refreshing, reload } = useShop(),
    { params, set } = useQueryFilters();
  const category = params.get('category') || '',
    search = params.get('q') || '',
    sort = params.get('sort') || 'featured',
    onlyFav = params.get('favorites') === '1';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const filtered = products
    .filter(
      (p) =>
        (!category || p.category === category) &&
        p.name.toLowerCase().includes(search.toLowerCase()) &&
        (!onlyFav || favorites.includes(p.id)),
    )
    .sort((a, b) =>
      sort === 'low'
        ? a.price - b.price
        : sort === 'high'
          ? b.price - a.price
          : Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name),
    );
  const count = Math.max(1, Math.ceil(filtered.length / 6)),
    current = Math.min(page, count);
  return (
    <section id="catalog" className="site-container catalog">
      <div className="section-title">
        <div>
          <p className="eyebrow">SIZNING MAKONINGIZ, SIZNING USLUBINGIZ</p>
          <h2>Sevimli mebelingizni toping.</h2>
        </div>
        <RefreshButton busy={refreshing} onClick={() => void reload()} />
      </div>
      <div className="catalog-tools">
        <div className="categories">
          {['', ...categories.map((c) => c.name)].map((c) => (
            <Button
              variant="ghost"
              key={c}
              aria-pressed={category === c}
              className={category === c ? 'active' : ''}
              onClick={() => set({ category: c, page: null })}
            >
              {c || 'Barchasi'}
            </Button>
          ))}
        </div>
        <Button
          variant="ghost"
          className={'icon ' + (onlyFav ? 'text-primary' : '')}
          aria-label="Sevimlilarni ko‘rsatish"
          aria-pressed={onlyFav}
          onClick={() => set({ favorites: onlyFav ? null : '1', page: null })}
        >
          <Heart />
        </Button>
      </div>
      <div className="search-row">
        <label className="search">
          <Search />
          <Input
            aria-label="Mebel qidirish"
            placeholder="Siz izlayotgan mebel..."
            value={search}
            onChange={(e) => set({ q: e.target.value, page: null }, true)}
          />
        </label>
        <span>{filtered.length} ta mahsulot</span>
        <label className="sort">
          <SlidersHorizontal />
          <select
            aria-label="Saralash"
            value={sort}
            onChange={(e) => set({ sort: e.target.value, page: null })}
          >
            <option value="featured">Tavsiya etilgan</option>
            <option value="low">Arzonidan boshlab</option>
            <option value="high">Qimmatidan boshlab</option>
          </select>
        </label>
      </div>
      <div className="product-grid">
        {filtered.slice((current - 1) * 6, current * 6).map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
      {!filtered.length && (
        <EmptyState
          title={products.length ? 'Mahsulot topilmadi' : 'Katalog tayyorlanmoqda'}
        >
          <Button
            variant="outline"
            onClick={() =>
              set({ q: null, category: null, favorites: null, sort: null, page: null })
            }
          >
            Filtrlarni tozalash
          </Button>
        </EmptyState>
      )}
      {count > 1 && (
        <nav aria-label="Katalog sahifalari" className="pagination">
          <Button
            variant="outline"
            disabled={current === 1}
            onClick={() => set({ page: String(current - 1) })}
          >
            <ChevronLeft aria-hidden="true" /> Oldingi
          </Button>
          {Array.from({ length: count }, (_, i) => (
            <Button
              variant={current === i + 1 ? 'default' : 'ghost'}
              aria-current={current === i + 1 ? 'page' : undefined}
              hidden={Math.abs(current - i - 1) > 1 && i !== 0 && i !== count - 1}
              key={i}
              onClick={() => set({ page: String(i + 1) })}
            >
              {i + 1}
            </Button>
          ))}
          <Button
            variant="outline"
            disabled={current === count}
            onClick={() => set({ page: String(current + 1) })}
          >
            Keyingi <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      )}
    </section>
  );
}
