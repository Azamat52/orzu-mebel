import { Armchair } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { ProductImage } from './ProductImage';
export function BrandLogo({ className = 'size-11' }: { className?: string }) {
  const { settings } = useShop();
  return (
    <span
      data-brand-logo=""
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-primary/10 text-primary ${className}`}
    >
      {settings?.logo_url ? (
        <ProductImage
          product={{ image: settings.logo_url, name: 'OrZu Mebel' }}
          className="size-full object-contain p-1"
        />
      ) : (
        <Armchair className="size-6" />
      )}
    </span>
  );
}
export function Brand({ admin = false }: { admin?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="OrZu Mebel bosh sahifa"
      className="flex min-w-0 items-center gap-3"
    >
      <BrandLogo />
      <span className="min-w-0">
        <strong className="block text-xl font-bold tracking-tight">
          OrZu <span className="font-normal text-primary">Mebel</span>
        </strong>
        <small className="block text-xs">
          {admin ? 'Boshqaruv paneli' : 'Uyingizga mos hayot'}
        </small>
      </span>
    </Link>
  );
}
