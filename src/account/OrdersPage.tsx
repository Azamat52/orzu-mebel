import { customerOrderNumber } from '../lib/orderNumber';
import { useCallback, useEffect, useState } from 'react';
import { useCustomer } from './CustomerProvider';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { useRealtime } from '../hooks/useRealtime';
import { shopHttp, shopperClient } from '../lib/shopper';
import { claimGuest } from '../lib/customerAuth';
import { reportError } from '../lib/feedback';
import { money, orderStatusLabel } from '../lib/rules';
import { resubmitReceipt } from '../lib/receipts';
import type { Order } from '../types';
import { Button } from '../ui/button';
import { ReceiptUpload } from '../ui/ReceiptUpload';
import { EmptyState } from '../ui/EmptyState';
import { Loader } from '../ui/Loader';
import { RefreshButton } from '../ui/RefreshButton';
export function OrdersPage() {
  const { user } = useCustomer(),
    { params, set } = useQueryFilters();
  const filter =
    params.get('filter') === 'history'
      ? 'history'
      : params.get('order')
        ? 'all'
        : 'active';
  const [orders, setOrders] = useState<Order[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      await claimGuest();
      const { data } = await shopHttp.get<Order[]>('/orzu_orders', {
        params: { user_id: 'eq.' + user!.id, order: 'created_at.desc' },
      });
      setOrders(data);
      setError('');
    } catch (e) {
      setError(reportError(e));
    } finally {
      setLoading(false);
    }
  }, [user!.id]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useRealtime(shopperClient(), ['orzu_orders'], reload);
  const isActive = (o: Order) => !['cancelled', 'completed'].includes(o.status),
    visible = orders.filter((o) =>
      params.get('order')
        ? o.id === params.get('order')
        : filter === 'history'
          ? !isActive(o)
          : isActive(o),
    );
  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Buyurtmalarim</h2>
        <RefreshButton busy={loading} onClick={() => void reload()} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(['active', 'history'] as const).map((f) => (
          <Button
            key={f}
            variant={filter === f ? 'default' : 'outline'}
            className="h-auto min-w-0 flex-col whitespace-normal py-4 text-center"
            aria-pressed={filter === f}
            onClick={() => set({ filter: f, order: null })}
          >
            <span>
              {f === 'active' ? 'Faol buyurtmalar' : 'Yakunlangan / bekor qilingan'}
            </span>
            <b className="text-xl">
              {orders.filter((o) => (f === 'active' ? isActive(o) : !isActive(o))).length}
            </b>
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading ? (
        <Loader />
      ) : !visible.length ? (
        <EmptyState title="Buyurtmalar hozircha yo‘q" />
      ) : (
        <div className="grid gap-4">
          {visible.map((order) => (
            <article key={order.id} className="grid gap-3 rounded-xl border p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <b>{customerOrderNumber(order)}</b>
                <span className={'status ' + order.status}>
                  {orderStatusLabel(order.status, order.delivery)}
                </span>
              </div>
              <p>
                {money(order.total)} ·{' '}
                {new Date(order.created_at).toLocaleString('uz-UZ')}
              </p>
              {order.items.map((item) => (
                <p key={item.id} className="text-sm text-muted-foreground">
                  {item.name} × {item.qty}
                </p>
              ))}
              {order.payment_method === 'card' && (
                <p className="text-sm">
                  To‘lov:{' '}
                  {order.payment_status === 'confirmed'
                    ? 'tasdiqlandi'
                    : order.payment_status === 'rejected'
                      ? 'chek rad etildi'
                      : 'tekshirilmoqda'}
                </p>
              )}
              {order.payment_note && <p>{order.payment_note}</p>}
              {order.cancel_reason && <p>{order.cancel_reason}</p>}
              {order.payment_status === 'rejected' && isActive(order) && (
                <ReceiptUpload
                  onUploaded={async (path) => {
                    await resubmitReceipt(order.id, path);
                    await reload();
                  }}
                />
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
