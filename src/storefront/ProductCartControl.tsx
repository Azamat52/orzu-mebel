import { Loader2, Minus, Plus, ShoppingCart } from 'lucide-react';
import { useShop } from '../store/useShop';
import type { Product } from '../types';
import { Button } from '../ui/button';
export function ProductCartControl({ product }: { product: Product }) {
  const { cart, add, shopperPending } = useShop();
  const qty = cart.find((row) => row.id === product.id)?.qty || 0;
  const busy = shopperPending > 0;
  if (product.availability === 'upcoming')
    return (
      <Button variant="outline" disabled>
        Tez kunda
      </Button>
    );
  if (!qty && product.stock <= 0)
    return (
      <Button variant="outline" disabled>
        Qolmagan
      </Button>
    );
  if (!qty)
    return (
      <Button
        className="rounded-full"
        aria-label={`${product.name} — savatga qo‘shish`}
        disabled={busy}
        onClick={() => void add(product)}
      >
        {busy ? <Loader2 className="animate-spin" /> : <ShoppingCart />}
        <span className="hidden sm:inline">Qo‘shish</span>
      </Button>
    );
  return (
    <div
      className="flex shrink-0 items-center gap-1 rounded-full border bg-primary/10 p-1 text-primary"
      aria-label={`${product.name} savatda ${qty} dona`}
    >
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="rounded-full"
        disabled={busy}
        aria-label={`${product.name} kamaytirish`}
        onClick={() => void add(product, -1)}
      >
        <Minus />
      </Button>
      <ShoppingCart className="size-4" />
      <span className="min-w-4 text-center text-sm font-semibold">{qty}</span>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="rounded-full"
        disabled={busy}
        aria-label={`${product.name} ko‘paytirish`}
        onClick={() => void add(product, 1)}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Plus />}
      </Button>
    </div>
  );
}
