import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getPromotions } from '../lib/api';
import { reportError } from '../lib/feedback';
import { useShop } from '../store/useShop';
import { useNow } from '../hooks/useNow';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import {
  promotionLabel,
  promotionPhase,
  promotionPrice,
  promotionProductIds,
} from '../lib/promotions';
import { money } from '../lib/rules';
import type { Promotion } from '../types';
import { Modal } from '../ui/Modal';
import { Loader } from '../ui/Loader';
import { EmptyState } from '../ui/EmptyState';
import { ProductImage } from '../ui/ProductImage';
import { ProductDetails } from './ProductDetails';
import { ProductCartControl } from './ProductCartControl';
export function DetailRoute({ promotion = false }: { promotion?: boolean }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { products, loading, error } = useShop();
  const [offers, setOffers] = useState<Promotion[]>([]);
  const [pending, setPending] = useState(promotion);
  const [failed, setFailed] = useState(false);
  const now = useNow();
  const refresh = async () => {
    if (!promotion) return;
    try {
      setOffers(await getPromotions());
      setFailed(false);
    } catch (e) {
      setFailed(true);
      reportError(e);
    } finally {
      setPending(false);
    }
  };
  useEffect(() => {
    void refresh();
  }, [promotion]);
  useRealtime(supabase, ['orzu_promotions'], refresh);
  const close = () =>
    location.state?.backgroundLocation
      ? navigate(-1)
      : navigate(promotion ? '/promotions' : '/', { replace: true });
  const offer = offers.find((p) => p.id === id);
  const items = offer
    ? products.filter((p) => promotionProductIds(offer).includes(p.id))
    : [];
  const product = promotion ? items[0] : products.find((p) => p.id === id);
  if (loading || pending)
    return (
      <Modal title="Yuklanmoqda" onClose={close}>
        <Loader />
      </Modal>
    );
  if (failed || error || !product || (promotion && !offer))
    return (
      <Modal title="Tafsilotlar" onClose={close}>
        <EmptyState
          title={
            failed || error ? 'Ma’lumotni yuklab bo‘lmadi' : 'Topilmadi yoki yashirilgan'
          }
        />
        <Link to={promotion ? '/promotions' : '/'}>Qaytish</Link>
      </Modal>
    );
  if (!offer)
    return (
      <>
        <ProductDetails product={product} onClose={close} />
      </>
    );
  const base = product.base_price ?? product.old_price ?? product.price;
  const price = promotionPrice(base, offer);
  const active = promotionPhase(offer, now) === 'active';
  return (
    <>
      <Modal wide title={offer.title} onClose={close}>
        <div className="grid items-start gap-6 md:grid-cols-2">
          <div className="relative overflow-hidden rounded-2xl bg-muted">
            <ProductImage
              product={{ image: offer.image || product.image, name: offer.title }}
              className="aspect-square w-full object-cover"
            />
            <span className="absolute right-4 top-4 rounded-full bg-primary px-4 py-2 font-bold text-primary-foreground">
              {promotionLabel(offer)}
            </span>
          </div>
          <div className="min-w-0 space-y-4">
            <p className="eyebrow">
              Aksiya ·{' '}
              {offer.discount_type === 'special_price'
                ? 'Maxsus narx'
                : offer.discount_type === 'fixed'
                  ? 'Summali chegirma'
                  : 'Foizli chegirma'}
            </p>
            <p className="whitespace-pre-line text-muted-foreground">
              {offer.description || product.description}
            </p>
            {active && items.length === 1 && (
              <div className="rounded-xl bg-primary/10 p-4">
                <del className="text-sm text-muted-foreground">{money(base)}</del>
                <p className="text-2xl font-bold">{money(price)}</p>
                <p className="text-sm text-primary">
                  Tejaysiz: {money(Math.max(0, base - price))}
                </p>
              </div>
            )}
            <div className="grid max-h-[45dvh] gap-2 overflow-y-auto overflow-x-hidden">
              {items.map((item) => (
                <div key={item.id} className="rounded-xl border p-3">
                  <Link
                    className="flex items-center gap-3 transition-colors hover:text-primary"
                    to={'/productdetail/' + item.id}
                    state={{
                      backgroundLocation: location.state?.backgroundLocation || {
                        pathname: '/promotions',
                      },
                    }}
                    replace
                  >
                    <ProductImage
                      product={item}
                      className="size-16 rounded-lg object-cover"
                    />
                    <span>
                      {item.name} →<strong className="block">{money(item.price)}</strong>
                    </span>
                  </Link>
                  {active && (
                    <div className="mt-3">
                      <ProductCartControl product={item} />
                    </div>
                  )}
                </div>
              ))}
            </div>
            {!active && (
              <p className="text-sm text-muted-foreground">
                Chegirma faqat aksiya amal qilish davrida qo‘llanadi.
              </p>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
