import {
  Armchair,
  ArrowUpRight,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { money } from '../lib/rules';
import { type Order, type Product } from '../types';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import { ProductImage } from '../ui/ProductImage';
import { OrderTable } from './OrderTable';
export function OverviewPage({
  total,
  active,
  products,
  orders,
  customers,
  setEdit,
  setSelected,
  newProduct,
}: {
  total: number;
  active: number;
  products: Product[];
  orders: Order[];
  customers: { phone: string; name: string; count: number; total: number }[];
  setEdit: (value: Product) => void;
  setSelected: (value: Order) => void;
  newProduct: () => Product;
}) {
  return (
    <>
      <div className="stats">
        {[
          ['Yakunlangan savdo', money(total), TrendingUp],
          ['Faol buyurtmalar', String(active), ShoppingBag],
          [
            'Katalogdagi mahsulotlar',
            String(products.filter((p) => p.active).length),
            Armchair,
          ],
          ['Mijozlar', String(customers.length), Users],
        ].map(([label, value, Icon]) => {
          const I = Icon as typeof Package;
          return (
            <div className="stat" key={String(label)}>
              <div>
                <span>{String(label)}</span>
                <I size={18} />
              </div>
              <strong>{String(value)}</strong>
              <small>Barcha vaqt bo‘yicha</small>
            </div>
          );
        })}
      </div>
      <div className="overview-grid">
        <section className="panel">
          <div className="panel-title">
            <h2>So‘nggi buyurtmalar</h2>
            <Link to="/admin/orders">
              Barchasi <ArrowUpRight size={16} />
            </Link>
          </div>
          <OrderTable orders={orders.slice(0, 5)} select={setSelected} />
        </section>
        <section className="panel stock-panel">
          <p className="eyebrow">OMBOR NAZORATI</p>
          <h2>E’tibor talab qiladi</h2>
          <p>5 tadan kam qolgan mahsulotlar</p>
          {products
            .filter((p) => p.stock < 5 && p.active)
            .map((p) => (
              <Button
                variant="ghost"
                className="stock-row"
                key={p.id}
                onClick={() => setEdit(p)}
              >
                <ProductImage product={p} />
                <span>
                  {p.name}
                  <small>{p.stock} dona qoldi</small>
                </span>
                <ArrowUpRight size={18} />
              </Button>
            ))}
          {!products.some((p) => p.stock < 5 && p.active) && (
            <EmptyState icon={Package}>
              <p>Qoldiqlar yetarli</p>
            </EmptyState>
          )}
        </section>
      </div>
      <section className="admin-banner">
        <div>
          <p className="eyebrow">HAR BIR DETAL MUHIM</p>
          <h2>Kolleksiyangizga yangi ilhom qo‘shing.</h2>
        </div>
        <Button
          variant="default"
          className="btn light"
          onClick={() => setEdit(newProduct())}
        >
          Yangi mahsulot <Plus size={18} />
        </Button>
      </section>
    </>
  );
}
