import { PromotionProducts } from './PromotionProducts';
import { ProductImage } from '../ui/ProductImage';
import { Textarea } from '../ui/textarea';
import { useNow } from '../hooks/useNow';
import { promotionPhase, promotionLabel, promotionProductIds } from '../lib/promotions';
import { PromotionPeriod } from '../ui/PromotionPeriod';
import { VisibilityButton } from '../ui/VisibilityButton';
import { Switch } from '../ui/switch';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import * as api from '../lib/api';
import { reportError, toast } from '../lib/feedback';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import type { Product, Promotion } from '../types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Modal } from '../ui/Modal';
import { EmptyState } from '../ui/EmptyState';
import { Loader } from '../ui/Loader';
import { RefreshButton } from '../ui/RefreshButton';
const localInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export function PromotionsPage({ products }: { products: Product[] }) {
  const now = useNow();
  const [uploading, setUploading] = useState(false);
  const [rows, setRows] = useState<Promotion[]>([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [edit, setEdit] = useState<Promotion | null>(null),
    [remove, setRemove] = useState<Promotion | null>(null);
  const { params, set } = useQueryFilters(),
    q = params.get('q') || '',
    filter = params.get('period') || 'all';
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.getPromotions(true));
    } catch (e) {
      reportError(e);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  useRealtime(supabase, ['orzu_promotions'], reload);
  const phase = (p: Promotion) => promotionPhase(p, now);
  const labels: Record<string, string> = {
    hidden: 'Yashirilgan',
    upcoming: 'Kutilmoqda',
    ended: 'Tugagan',
    active: 'Faol',
  };
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      setEdit(null);
      setRemove(null);
      await reload();
      toast.success('Aksiya saqlandi');
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  }
  const visible = rows.filter(
    (p) =>
      (filter === 'all' || phase(p) === filter) &&
      p.title.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <section className="panel grid gap-6 p-5 md:p-6">
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label="Aksiya qidirish"
          placeholder="Aksiya qidirish"
          value={q}
          onChange={(e) => set({ q: e.target.value }, true)}
          className="max-w-xs"
        />
        <select
          aria-label="Aksiya davri"
          value={filter}
          onChange={(e) => set({ period: e.target.value })}
        >
          <option value="all">Barcha davrlar</option>
          {Object.entries(labels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <RefreshButton busy={loading} onClick={() => void reload()} />
        <Button
          disabled={!products.length}
          onClick={() =>
            setEdit({
              id: crypto.randomUUID(),
              title: '',
              product_id: products[0].id,
              product_ids: [products[0].id],
              discount_percent: 10,
              discount_type: 'percent',
              discount_amount: 0,
              starts_at: new Date().toISOString(),
              ends_at: new Date(Date.now() + 86400000 * 7).toISOString(),
              active: true,
            })
          }
        >
          <Plus />
          Aksiya qo‘shish
        </Button>
      </div>
      {loading ? (
        <Loader />
      ) : !visible.length ? (
        <EmptyState title="Aksiyalar topilmadi">
          Mahsulotni tanlab, chegirma va amal qilish sanalarini kiriting.
        </EmptyState>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <article
              key={p.id}
              className="group flex flex-col overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-xl"
            >
              <div className="relative aspect-[2/1] overflow-hidden bg-muted">
                <ProductImage
                  product={{
                    image:
                      p.image || products.find((x) => x.id === p.product_id)?.image || '',
                    name: p.title,
                  }}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute right-3 top-3 rounded-full bg-primary px-3 py-1 font-bold text-primary-foreground">
                  {promotionLabel(p)}
                </span>
                <span className="absolute left-3 top-3 rounded-full bg-card/95 px-3 py-1 text-xs">
                  {labels[phase(p)]}
                </span>
              </div>
              <div className="flex-1 p-4">
                <h3 className="font-semibold">
                  {p.title} · {promotionLabel(p)}
                </h3>
                <small>{promotionProductIds(p).length} ta mahsulot</small>
                <p className="my-2 text-sm text-muted-foreground">{p.description}</p>
                <PromotionPeriod promotion={p} now={now} />
              </div>
              <div className="flex justify-end gap-2 border-t p-3">
                <VisibilityButton
                  name={p.title}
                  visible={p.active}
                  busy={busy}
                  onClick={() =>
                    void run(() => api.setPromotionVisibility(p.id, !p.active))
                  }
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={p.title + ' tahrirlash'}
                  onClick={() => setEdit(p)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={p.title + ' o‘chirish'}
                  onClick={() => setRemove(p)}
                >
                  <Trash2 />
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      {edit && (
        <Modal title="Aksiya" onClose={() => setEdit(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const starts = new Date(String(f.get('start'))),
                ends = new Date(String(f.get('end')));
              if (ends <= starts) {
                reportError(new Error('Tugash sanasi boshlanishdan keyin bo‘lsin.'));
                return;
              }
              if (!(edit.product_ids ?? [edit.product_id]).length) {
                reportError(new Error('Kamida bitta mahsulot tanlang.'));
                return;
              }
              void run(() =>
                api.savePromotion({
                  ...edit,
                  title: String(f.get('title')),
                  description: String(f.get('description')),
                  image: edit.image || '',
                  product_id: (edit.product_ids ?? [edit.product_id])[0],
                  product_ids: edit.product_ids ?? [edit.product_id],
                  discount_type: edit.discount_type || 'percent',
                  discount_percent:
                    edit.discount_type === 'fixed' ||
                    edit.discount_type === 'special_price'
                      ? 10
                      : Number(f.get('discount')),
                  discount_amount:
                    edit.discount_type === 'fixed' ||
                    edit.discount_type === 'special_price'
                      ? Number(f.get('discount'))
                      : 0,
                  starts_at: starts.toISOString(),
                  ends_at: ends.toISOString(),
                  active: f.get('active') === 'on',
                }),
              );
            }}
          >
            <label>
              Nomi
              <Input name="title" required maxLength={120} defaultValue={edit.title} />
            </label>
            <label>
              Tavsif
              <Textarea
                name="description"
                defaultValue={edit.description || ''}
                placeholder="Aksiya shartlari va afzalliklari"
                maxLength={2000}
              />
            </label>
            <label>
              Aksiya rasmi
              <Input
                type="url"
                placeholder="https://…"
                value={edit.image || ''}
                onChange={(e) => setEdit({ ...edit, image: e.target.value })}
              />
            </label>
            <label>
              Rasm yuklash
              <Input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading || busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploading(true);
                  try {
                    const image = await api.uploadProductImage(file);
                    setEdit((current) => (current ? { ...current, image } : current));
                  } catch (error) {
                    reportError(error);
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            {uploading && <p role="status">Rasm yuklanmoqda…</p>}
            {edit.image && (
              <ProductImage
                product={{ image: edit.image, name: edit.title || 'Aksiya' }}
                className="aspect-[2/1] w-full rounded-xl object-cover"
              />
            )}
            <PromotionProducts
              products={products}
              selected={edit.product_ids ?? [edit.product_id]}
              onChange={(ids) => setEdit({ ...edit, product_ids: ids })}
            />
            <label>
              Aksiya turi
              <select
                value={edit.discount_type || 'percent'}
                onChange={(e) =>
                  setEdit({
                    ...edit,
                    discount_type: e.target.value as Promotion['discount_type'],
                  })
                }
              >
                <option value="percent">Foizli chegirma</option>
                <option value="special_price">Maxsus narx</option>
                <option value="fixed">Belgilangan summa chegirmasi</option>
              </select>
            </label>
            <label>
              {edit.discount_type === 'fixed' || edit.discount_type === 'special_price'
                ? edit.discount_type === 'special_price'
                  ? 'Maxsus narx (so‘m)'
                  : 'Chegirma (so‘m)'
                : 'Chegirma (%)'}
              <Input
                key={edit.discount_type || 'percent'}
                name="discount"
                type="number"
                min={1}
                max={
                  edit.discount_type === 'fixed' || edit.discount_type === 'special_price'
                    ? 1000000000
                    : 90
                }
                required
                defaultValue={
                  edit.discount_type === 'fixed' || edit.discount_type === 'special_price'
                    ? edit.discount_amount || ''
                    : edit.discount_percent
                }
              />
            </label>
            <label>
              Boshlanish
              <Input
                name="start"
                type="datetime-local"
                required
                defaultValue={localInput(edit.starts_at)}
              />
            </label>
            <label>
              Tugash
              <Input
                name="end"
                type="datetime-local"
                required
                defaultValue={localInput(edit.ends_at)}
              />
            </label>
            <small>
              Sanalar qurilmangiz vaqt mintaqasida. Bir mahsulotda bir nechta aksiya
              bo‘lsa, eng katta chegirma qo‘llanadi.
            </small>
            <label className="check">
              <Switch name="active" defaultChecked={edit.active} />
              Saytda ko‘rsatish
            </label>
            <Button disabled={busy || uploading}>Saqlash</Button>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal title="Aksiyani o‘chirish" onClose={() => setRemove(null)}>
          <p>{remove.title} o‘chirilsinmi?</p>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void run(() => api.deletePromotion(remove.id))}
          >
            O‘chirish
          </Button>
        </Modal>
      )}
    </section>
  );
}
