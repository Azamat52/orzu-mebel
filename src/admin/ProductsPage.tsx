import { VisibilityButton } from '../ui/VisibilityButton';
import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Pencil, Trash2 } from 'lucide-react';
import * as api from '../lib/api';
import { money } from '../lib/rules';
import { type Product } from '../types';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import { ProductImage } from '../ui/ProductImage';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { SearchInput } from './SearchInput';
export function ProductsPage({
  products,
  search,
  setSearch,
  setEdit,
  busy,
  mutate,
}: {
  products: Product[];
  search: string;
  setSearch: (value: string) => void;
  setEdit: (value: Product) => void;
  busy: boolean;
  mutate: (action: () => Promise<void>) => Promise<void>;
}) {
  const [remove, setRemove] = useState<Product | null>(null);
  return (
    <section className="panel">
      <div className="table-tools">
        <SearchInput value={search} onChange={setSearch} />
        <span>{products.length} ta mahsulot</span>
      </div>
      <div className="table-scroll">
        <Table className="mobile-records productspage">
          <TableHeader>
            <TableRow>
              <TableHead>Mahsulot</TableHead>
              <TableHead>Kategoriya</TableHead>
              <TableHead>Narx</TableHead>
              <TableHead>Qoldiq</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead>Tahrirlash</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products
              .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
              .map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="table-product">
                      <ProductImage product={p} />
                      <b>{p.name}</b>
                    </div>
                  </TableCell>
                  <TableCell>{p.category}</TableCell>
                  <TableCell>{money(p.price)}</TableCell>
                  <TableCell data-label="Qoldiq">
                    {p.availability === 'upcoming' ? 'Tez kunda' : p.stock + ' dona'}
                  </TableCell>
                  <TableCell>
                    <span className={'status ' + (p.active ? 'completed' : 'cancelled')}>
                      {p.active ? 'Faol' : 'Yashirilgan'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      className="icon"
                      aria-label={`${p.name} tahrirlash`}
                      onClick={() => setEdit(p)}
                    >
                      <Pencil size={17} />
                    </Button>
                    <VisibilityButton
                      visible={p.active}
                      name={p.name}
                      busy={busy}
                      onClick={() =>
                        void mutate(() => api.setProductVisibility(p.id, !p.active))
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10"
                      disabled={busy}
                      aria-label={`${p.name} o‘chirish`}
                      onClick={() => setRemove(p)}
                    >
                      <Trash2 size={17} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
        {!products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
          .length && (
          <EmptyState>
            {products.length
              ? 'Qidiruvga mos mahsulot topilmadi.'
              : 'Katalog bo‘sh. Birinchi mahsulotni qo‘shing.'}
          </EmptyState>
        )}
      </div>
      {remove && (
        <Modal
          title="Mahsulotni o‘chirish"
          onClose={() => {
            if (!busy) setRemove(null);
          }}
        >
          <p className="my-4">
            “{remove.name}” o‘chirilsinmi? U aksiyalardan ham olib tashlanadi. Oldingi
            buyurtmalar saqlanadi.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" disabled={busy} onClick={() => setRemove(null)}>
              Bekor qilish
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void mutate(async () => {
                  await api.deleteProduct(remove.id);
                  setRemove(null);
                })
              }
            >
              {busy ? 'O‘chirilmoqda…' : 'O‘chirish'}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
