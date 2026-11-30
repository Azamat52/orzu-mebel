import { PromotionsPage } from './PromotionsPage';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import { CategoriesPage } from './CategoriesPage';
import { useOrderAlerts } from './useOrderAlerts';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { RefreshButton } from '../ui/RefreshButton';
import { Plus, Volume2 } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import * as api from '../lib/api';
import { reportError as message } from '../lib/feedback';
import { useShop } from '../store/useShop';
import { type Order, type Product, type Settings } from '../types';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import { Loader } from '../ui/Loader';
import { AdminLayout } from './AdminLayout';
import { CustomersPage } from './CustomersPage';
import { OrderDialog } from './OrderDialog';
import { OrdersPage } from './OrdersPage';
import { OverviewPage } from './OverviewPage';
import { ProductEditor } from './ProductEditor';
import { ProductsPage } from './ProductsPage';
import { SettingsPage } from './SettingsPage';
const StatisticsPage = lazy(() =>
  import('./StatisticsPage').then((m) => ({ default: m.StatisticsPage })),
);
export function AdminPanel({ onLogout }: { onLogout: () => void }) {
  const { notify, reload: reloadShop, categories } = useShop();
  const alerts = useOrderAlerts();
  const { params, set } = useQueryFilters();
  const search = params.get('q') || '',
    filter = params.get('status') || 'all';
  const setSearch = (q: string) => set({ q }, true),
    setFilter = (status: string) => set({ status });
  const [refreshing, setRefreshing] = useState(false);
  const [products, setProducts] = useState<Product[]>([]),
    [orders, setOrders] = useState<Order[]>([]),
    [settings, setSettings] = useState<Settings | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [edit, setEdit] = useState<Product | null>(null),
    [selected, setSelected] = useState<Order | null>(null),
    [busy, setBusy] = useState(false);
  const location = useLocation();
  const section = location.pathname.split('/')[2] || 'overview';
  const title: Record<string, string> = {
    overview: 'Umumiy ko‘rinish',
    products: 'Mahsulotlar',
    orders: 'Buyurtmalar',
    customers: 'Mijozlar',
    settings: 'Sozlamalar',
    categories: 'Kategoriyalar',
    promotions: 'Aksiyalar',
    statistics: 'Statistika',
  };
  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const [p, o, s] = await Promise.all([
        api.getProducts(true),
        api.getOrders(),
        api.getSettings(),
      ]);
      setProducts(p);
      setOrders(o);
      setSettings(s);
      setSelected((prev) => (prev ? o.find((x) => x.id === prev.id) || null : null));
      setError('');
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useRealtime(
    supabase,
    [
      'orzu_orders',
      'orzu_products',
      'orzu_settings',
      'orzu_categories',
      'orzu_promotions',
    ],
    reload,
  );
  useEffect(() => {
    void reload();
    const t = setInterval(reload, 15000);
    window.addEventListener('storage', reload);
    return () => {
      clearInterval(t);
      window.removeEventListener('storage', reload);
    };
  }, [reload]);
  useEffect(() => {
    document.title = (title[section] || 'Admin') + ' — OrZu Mebel';
  }, [section]);
  async function mutate(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
      await reload();
      await reloadShop();
      notify('O‘zgarishlar saqlandi');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const total = orders
      .filter((o) => o.status === 'completed')
      .reduce((n, o) => n + o.total, 0),
    active = orders.filter((o) => !['completed', 'cancelled'].includes(o.status)).length;
  const customers = Array.from(new Set(orders.map((o) => o.phone))).map((phone) => {
    const list = orders.filter((o) => o.phone === phone);
    return {
      phone,
      name: list[0].customer,
      count: list.length,
      total: list
        .filter((o) => o.status !== 'cancelled')
        .reduce((n, o) => n + o.total, 0),
    };
  });
  const newProduct = (): Product => ({
    id: crypto.randomUUID(),
    name: '',
    category: categories[0]?.name || '',
    price: 0,
    old_price: null,
    image: '',
    description: '',
    material: '',
    dimensions: '',
    stock: 1,
    active: true,
    featured: false,
  });
  useEffect(() => {
    const id = params.get('order');
    if (id) {
      const order = orders.find((o) => o.id === id);
      if (order) setSelected(order);
    }
  }, [params, orders]);
  const visibleOrders = orders.filter(
    (o) =>
      (filter === 'all' || o.status === filter) &&
      (!params.get('delivery') ||
        params.get('delivery') === 'all' ||
        o.delivery === params.get('delivery')) &&
      `${o.id} ${o.customer} ${o.phone}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <AdminLayout title={title[section] || 'Admin'} active={active} onLogout={onLogout}>
      <div className="page-enter" key={section}>
        {!title[section] && (
          <EmptyState title="Sahifa topilmadi">
            <Link to="/admin">Boshqaruv paneliga qaytish</Link>
          </EmptyState>
        )}
        <div className="admin-heading">
          <div>
            <p className="eyebrow">
              {new Date().toLocaleDateString('uz-UZ', {
                day: 'numeric',
                month: '2-digit',
                year: 'numeric',
              })}
            </p>
            <h1>{title[section] || 'Sahifa topilmadi'}</h1>
            <p>OrZu Mebel ish maydoni.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              disabled={alerts.busy}
              onClick={() => void alerts.enableSound()}
            >
              <Volume2 />
              {alerts.preferences?.sound_enabled && alerts.soundReady
                ? 'Ovozni sinash'
                : 'Ovozni yoqish'}
            </Button>
            <RefreshButton
              busy={refreshing || busy}
              onClick={() => {
                void reload();
                void reloadShop();
              }}
            />
            {section === 'products' && (
              <Button
                variant="default"
                className="btn"
                onClick={() => setEdit(newProduct())}
              >
                <Plus size={18} />
                Mahsulot qo‘shish
              </Button>
            )}
          </div>
        </div>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {loading ? (
          <Loader />
        ) : (
          <>
            {section === 'categories' && <CategoriesPage />}
            {section === 'promotions' && <PromotionsPage products={products} />}
            {section === 'statistics' && (
              <Suspense fallback={<Loader />}>
                <StatisticsPage orders={orders} />
              </Suspense>
            )}
            {section === 'overview' && (
              <OverviewPage
                total={total}
                active={active}
                products={products}
                orders={orders}
                customers={customers}
                setEdit={setEdit}
                setSelected={setSelected}
                newProduct={newProduct}
              />
            )}
            {section === 'products' && (
              <ProductsPage
                products={products}
                search={search}
                setSearch={setSearch}
                setEdit={setEdit}
                busy={busy}
                mutate={mutate}
              />
            )}
            {section === 'orders' && (
              <OrdersPage
                search={search}
                setSearch={setSearch}
                filter={filter}
                setFilter={setFilter}
                setSelected={setSelected}
                visibleOrders={visibleOrders}
              />
            )}
            {section === 'customers' && (
              <CustomersPage
                customers={customers}
                search={search}
                setSearch={setSearch}
              />
            )}
            {section === 'settings' && settings && (
              <SettingsPage
                alerts={alerts}
                busy={busy}
                mutate={mutate}
                settings={settings}
              />
            )}
          </>
        )}
      </div>

      {edit && (
        <ProductEditor
          product={edit}
          close={() => setEdit(null)}
          saved={async () => {
            setEdit(null);
            await reload();
            await reloadShop();
            notify('Mahsulot saqlandi');
          }}
        />
      )}
      {selected && (
        <OrderDialog
          order={selected}
          close={() => {
            setSelected(null);
            set({ order: null });
          }}
          changed={async () => {
            await reload();
            await reloadShop();
          }}
        />
      )}
    </AdminLayout>
  );
}
