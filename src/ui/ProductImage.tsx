import { type Product } from '../types';

export function ProductImage({
  product,
  ...props
}: {
  product: Pick<Product, 'image' | 'name'>;
  className?: string;
}) {
  return (
    <img
      {...props}
      src={product.image || '/orzu-mark.svg'}
      alt={product.name}
      loading="lazy"
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = '/orzu-mark.svg';
      }}
    />
  );
}
