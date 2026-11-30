import { Link, useLocation } from 'react-router-dom';
import { useShop } from '../store/useShop';
import type { Product } from '../types';
import { money } from '../lib/rules';
import { Modal } from '../ui/Modal';
import { ProductImage } from '../ui/ProductImage';
import { ProductCartControl } from './ProductCartControl';
export function ProductDetails({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const { products } = useShop();
  const location = useLocation();
  const related = products
    .filter((p) => p.id !== product.id && p.category === product.category)
    .slice(0, 3);
  return (
    <Modal wide title={product.name} onClose={onClose}>
      <div className="detail">
        <ProductImage
          product={product}
          className="aspect-square w-full rounded-2xl object-cover"
        />
        <div>
          <p className="eyebrow">{product.category}</p>
          <div className="my-4 rounded-xl bg-primary/10 p-4">
            {product.old_price && (
              <del className="text-muted-foreground">{money(product.old_price)}</del>
            )}
            <h2>{money(product.price)}</h2>
            {product.old_price && product.old_price > product.price && (
              <p className="text-sm text-primary">
                Tejaysiz: {money(product.old_price - product.price)}
              </p>
            )}
          </div>
          <p>{product.description}</p>
          <dl>
            <dt>Material</dt>
            <dd>{product.material}</dd>
            <dt>O‘lcham</dt>
            <dd>{product.dimensions}</dd>
            <dt>Mavjud</dt>
            <dd>
              {product.availability === 'upcoming'
                ? 'Tez kunda'
                : product.stock + ' dona'}
            </dd>
          </dl>
          <ProductCartControl product={product} />
        </div>
      </div>
      {!!related.length && (
        <section className="mt-6 border-t pt-5">
          <h3 className="mb-3 font-semibold">O‘xshash mahsulotlar</h3>
          <div className="grid grid-cols-3 gap-3">
            {related.map((p) => (
              <Link
                key={p.id}
                replace
                to={'/productdetail/' + p.id}
                state={location.state}
                className="rounded-xl border p-2 transition-colors hover:bg-muted"
              >
                <ProductImage
                  product={p}
                  className="aspect-square w-full rounded-lg object-cover"
                />
                <p className="mt-2 text-sm font-semibold">{p.name}</p>
                <p className="text-xs text-muted-foreground">{money(p.price)}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </Modal>
  );
}
