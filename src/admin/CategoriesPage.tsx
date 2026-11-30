import { VisibilityButton } from '../ui/VisibilityButton';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as api from '../lib/api';
import { reportError, toast } from '../lib/feedback';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { useShop } from '../store/useShop';
import type { Category } from '../types';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/input';
import { Modal } from '../ui/Modal';
import { SearchInput } from './SearchInput';
export function CategoriesPage() {
  const { reload: reloadShop } = useShop(),
    { params, set } = useQueryFilters();
  const q = params.get('q') || '';
  const [categories, setCategories] = useState<Category[]>([]);
  const reload = useCallback(async () => {
    setCategories(await api.getCategories(true));
    await reloadShop();
  }, [reloadShop]);
  useEffect(() => {
    void reload().catch(reportError);
  }, [reload]);
  useRealtime(supabase, ['orzu_categories'], () => reload().catch(reportError));
  const [edit, setEdit] = useState<Category | null>(null),
    [removing, setRemoving] = useState<Category | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const rows = categories.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="panel">
      <div className="table-tools">
        <SearchInput value={q} onChange={(value) => set({ q: value }, true)} />
        <Button
          onClick={() => {
            setError('');
            setEdit({ id: crypto.randomUUID(), name: '' });
          }}
        >
          <Plus />
          Kategoriya qo‘shish
        </Button>
      </div>
      <div className="divide-y">
        {rows.map((c) => (
          <div key={c.id} className="flex items-center gap-3 p-4">
            <span className="flex-1 font-medium">
              {c.name}
              {c.active === false && <small className="ml-2">Yashirilgan</small>}
            </span>
            <VisibilityButton
              name={c.name}
              visible={c.active !== false}
              busy={busy}
              onClick={() => {
                setBusy(true);
                void api
                  .setCategoryVisibility(c.id, c.active === false)
                  .then(reload)
                  .then(() => toast.success('Kategoriya ko‘rinishi saqlandi'))
                  .catch(reportError)
                  .finally(() => setBusy(false));
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${c.name} tahrirlash`}
              onClick={() => {
                setError('');
                setEdit(c);
              }}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${c.name} o‘chirish`}
              onClick={() => {
                setError('');
                setRemoving(c);
              }}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
      {!rows.length && <EmptyState title="Kategoriya topilmadi" />}
      {edit && (
        <Modal
          title="Kategoriya"
          onClose={() => {
            if (!busy) setEdit(null);
          }}
        >
          <form
            className="form"
            aria-busy={busy}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setBusy(true);
              setError('');
              try {
                await api.saveCategory({
                  id: edit.id,
                  active: edit.active !== false,
                  name: String(f.get('name')).trim(),
                });
                await reload();
                setEdit(null);
                toast.success('Kategoriya saqlandi');
              } catch (e) {
                setError(reportError(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Nomi
              <Input name="name" defaultValue={edit.name} required maxLength={100} />
            </label>
            {error && <p className="error">{error}</p>}
            <Button type="submit" disabled={busy}>
              Saqlash
            </Button>
          </form>
        </Modal>
      )}
      {removing && (
        <Modal
          title="Kategoriyani o‘chirish"
          onClose={() => {
            if (!busy) setRemoving(null);
          }}
        >
          <p>
            {removing.name} o‘chirilsinmi? Ichida mahsulot bo‘lsa, avval ularning
            kategoriyasini o‘zgartiring.
          </p>
          {error && <p className="error">{error}</p>}
          <Button
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.deleteCategory(removing.id);
                await reload();
                setRemoving(null);
                toast.success('Kategoriya o‘chirildi');
              } catch (e) {
                setError(reportError(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            O‘chirish
          </Button>
        </Modal>
      )}
    </section>
  );
}
