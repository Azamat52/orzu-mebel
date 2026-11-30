import type { Product } from '../types';
import { Input } from '../ui/input';
import { ProductImage } from '../ui/ProductImage';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { money } from '../lib/rules';
export function PromotionProducts({
  products,
  selected,
  onChange,
}: {
  products: Product[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const { params, set } = useQueryFilters();
  const query = params.get('productSearch') || '';
  return (
    <fieldset className="grid gap-3 border-0 p-0">
      <legend className="font-semibold">Aksiya mahsulotlari ({selected.length})</legend>
      <Input
        aria-label="Aksiya mahsulotini qidirish"
        placeholder="Mahsulot qidirish…"
        value={query}
        onChange={(e) => set({ productSearch: e.target.value }, true)}
      />
      <div className="max-h-72 space-y-3 overflow-y-auto">
        {(['available', 'upcoming'] as const).map((state) => (
          <div key={state}>
            <p className="my-2 text-xs font-semibold text-muted-foreground">
              {state === 'available' ? 'Sotuvda mavjud' : 'Tez kunda'}
            </p>
            {products
              .filter(
                (p) =>
                  (p.availability || 'available') === state &&
                  p.name.toLowerCase().includes(query.toLowerCase()),
              )
              .map((p) => (
                <label
                  key={p.id}
                  className={
                    'check cursor-pointer rounded-lg border px-2 py-2 transition-colors ' +
                    (selected.includes(p.id)
                      ? 'border-primary bg-primary/5'
                      : 'hover:bg-muted')
                  }
                >
                  <input
                    type="checkbox"
                    className="m-0 shrink-0"
                    checked={selected.includes(p.id)}
                    onChange={(e) =>
                      onChange(
                        e.target.checked
                          ? [...selected, p.id]
                          : selected.filter((id) => id !== p.id),
                      )
                    }
                    aria-label={p.name + ' aksiyaga qo‘shish'}
                  />
                  <ProductImage
                    product={p}
                    className="size-10 shrink-0 rounded-md object-cover"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{p.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {money(p.price)}
                      {!p.active ? ' · Yashirilgan' : ''}
                    </span>
                  </span>
                </label>
              ))}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Bir yoki bir nechta mahsulot tanlang. Chegirma har biriga alohida qo‘llanadi.
      </p>
    </fieldset>
  );
}
