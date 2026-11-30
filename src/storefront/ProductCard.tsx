import { useLocation, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { money } from '../lib/rules';
import { useShop } from '../store/useShop';
import type { Product } from '../types';
import { Button } from '../ui/button';
import { ProductImage } from '../ui/ProductImage';
import { ProductCartControl } from './ProductCartControl';
export function ProductCard({ product: p }: { product: Product }) {
  const navigate = useNavigate();
  const location = useLocation();
  const open = () =>
    navigate('/productdetail/' + p.id, { state: { backgroundLocation: location } });
  const { favorites, favorite, shopperPending } = useShop();
  return (
    <article data-reveal className="product">
      <div className="product-photo">
        <Button
          variant="ghost"
          className="photo-button"
          onClick={open}
          aria-label={`${p.name} tafsilotlari`}
        >
          <ProductImage product={p} />
        </Button>
        <span className="tag">
          {p.availability === 'upcoming'
            ? 'Tez kunda'
            : p.stock === 0
              ? 'Tugagan'
              : p.old_price
                ? 'Maxsus narx'
                : p.featured
                  ? 'Tanlangan'
                  : 'Kolleksiya'}
        </span>
        <Button
          variant="ghost"
          className="favorite"
          aria-label={`${p.name} — sevimli`}
          aria-pressed={favorites.includes(p.id)}
          disabled={shopperPending > 0}
          onClick={() => void favorite(p.id)}
        >
          <Heart fill={favorites.includes(p.id) ? 'currentColor' : 'none'} />
        </Button>
      </div>
      <div className="product-meta">
        <small>{p.category}</small>
        <h3>
          <Button variant="ghost" onClick={open}>
            {p.name}
          </Button>
        </h3>
        <p>{p.material}</p>
        <div className="product-bottom flex-wrap">
          <div>
            <b>{money(p.price)}</b>
            {p.old_price && <del>{money(p.old_price)}</del>}
          </div>
          <ProductCartControl product={p} />
        </div>
      </div>
    </article>
  );
}
