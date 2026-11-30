import { orderNumber } from '../lib/orderNumber';
import { Check, ChevronRight, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import { toast, reportError } from '../lib/feedback';
import { receiptUrl } from '../lib/receipts';
import { money, nextStatuses, orderStatusLabel } from '../lib/rules';
import type { Order, Status } from '../types';
import { Button } from '../ui/button';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '../ui/sheet';
import { Textarea } from '../ui/textarea';
export function OrderDialog({
  order,
  close,
  changed,
}: {
  order: Order;
  close: () => void;
  changed: () => Promise<void>;
}) {
  const [reason, setReason] = useState(''),
    [action, setAction] = useState<'cancel' | 'reject' | null>(null),
    [busy, setBusy] = useState(false),
    [url, setUrl] = useState(''),
    [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setUrl('');
    if (order.receipt_path)
      receiptUrl(order.receipt_path)
        .then((value) => {
          if (live) setUrl(value);
        })
        .catch((e) => {
          if (live) setError(reportError(e));
        });
    return () => {
      live = false;
    };
  }, [order.receipt_path]);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await task();
      await changed();
      setAction(null);
      setReason('');
      toast.success('Buyurtma yangilandi');
    } catch (e) {
      setError(reportError(e));
    } finally {
      setBusy(false);
    }
  }
  const flow: Status[] = [
    'new',
    'confirmed',
    'preparing',
    order.delivery === 'pickup' ? 'ready' : 'shipping',
    'completed',
  ];
  const next = nextStatuses(order.status, order.delivery).find((s) => s !== 'cancelled');
  const unpaid = order.payment_method === 'card' && order.payment_status !== 'confirmed';
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-xl"
        aria-describedby="order-description"
      >
        <SheetTitle>Buyurtma {orderNumber(order)}</SheetTitle>
        <SheetDescription id="order-description">
          To‘lov va buyurtma jarayonini boshqaring.
        </SheetDescription>
        <div className="my-6 grid gap-6">
          <section className="rounded-xl border bg-muted/40 p-4">
            <h3 className="font-semibold">
              {order.payment_method === 'card' ? 'Kartaga o‘tkazma' : 'Naqd to‘lov'}
            </h3>
            {order.payment_method === 'card' && (
              <>
                <p className="my-2 text-sm">
                  {order.payment_status === 'confirmed'
                    ? 'To‘lov tasdiqlangan'
                    : order.payment_status === 'rejected'
                      ? 'Chek rad etilgan — yangi chek kutilmoqda'
                      : 'Chek tekshirilmoqda'}
                </p>
                {url ? (
                  <>
                    <a
                      className="underline text-primary"
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Chekni ochish / yuklab olish
                    </a>
                    {order.receipt_path?.endsWith('.pdf') ? (
                      <iframe
                        title="To‘lov cheki PDF"
                        src={url}
                        className="my-3 h-72 w-full rounded-lg border"
                      />
                    ) : (
                      <img
                        alt="To‘lov cheki"
                        src={url}
                        className="my-3 max-h-80 w-full rounded-lg object-contain"
                      />
                    )}
                  </>
                ) : (
                  <p className="text-sm">Chek yuklanmoqda…</p>
                )}
                {order.payment_status === 'pending' &&
                  !['cancelled', 'completed'].includes(order.status) && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        disabled={busy || !url}
                        onClick={() => void run(() => api.reviewPayment(order.id, true))}
                      >
                        <Check />
                        Tasdiqlash
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={busy}
                        onClick={() => setAction('reject')}
                      >
                        <X />
                        Rad etish
                      </Button>
                    </div>
                  )}
                {order.payment_note && (
                  <p className="mt-2 text-sm">{order.payment_note}</p>
                )}
              </>
            )}
          </section>
          <section>
            <h3 className="mb-3 font-semibold">Buyurtma holati</h3>
            <ol className="grid gap-2">
              {flow.map((status, index) => (
                <li
                  key={status}
                  className={
                    'flex items-center gap-3 rounded-lg p-2 ' +
                    (order.status === status
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground')
                  }
                >
                  <span className="grid size-7 place-items-center rounded-full border text-xs">
                    {order.status !== 'cancelled' &&
                    flow.indexOf(order.status) > index ? (
                      <Check className="size-4" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  {orderStatusLabel(status, order.delivery)}
                </li>
              ))}
            </ol>
            {order.status === 'cancelled' && (
              <p className="text-destructive">Bekor qilindi: {order.cancel_reason}</p>
            )}
            {next && (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  disabled={busy || unpaid}
                  onClick={() => void run(() => api.changeStatus(order.id, next))}
                >
                  {orderStatusLabel(next, order.delivery)}
                  <ChevronRight />
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => setAction('cancel')}
                >
                  Bekor qilish
                </Button>
              </div>
            )}
            {unpaid && next && (
              <p className="mt-2 text-sm text-muted-foreground">
                Davom etish uchun avval to‘lovni tasdiqlang.
              </p>
            )}
          </section>
          {action && (
            <form
              className="grid gap-3 rounded-xl border p-4"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() =>
                  action === 'cancel'
                    ? api.changeStatus(order.id, 'cancelled', reason)
                    : api.reviewPayment(order.id, false, reason),
                );
              }}
            >
              <label>
                {action === 'cancel' ? 'Bekor qilish sababi' : 'Chekni rad etish sababi'}
                <Textarea
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="flex gap-2">
                <Button variant="destructive" disabled={busy}>
                  Tasdiqlash
                </Button>
                <Button type="button" variant="ghost" onClick={() => setAction(null)}>
                  Qaytish
                </Button>
              </div>
            </form>
          )}
          <div className="receipt">
            <h3>{order.customer}</h3>
            <a href={'tel:' + order.phone}>{order.phone}</a>
            <p>{order.delivery === 'pickup' ? 'O‘zi olib ketadi' : order.address}</p>
            {order.location && (
              <p className="my-3 text-sm">
                Yaqin joy:{' '}
                <a
                  className="text-primary underline"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.google.com/maps?q=${order.location.lat},${order.location.lng}`}
                >
                  {order.location_name || 'Xaritadagi joylashuv'}
                </a>
              </p>
            )}
            {order.note && <p>Izoh: {order.note}</p>}
            <hr />
            {order.items.map((item) => (
              <div className="receipt-row" key={item.id}>
                <span>
                  {item.name} × {item.qty}
                </span>
                <b>{money(item.price * item.qty)}</b>
              </div>
            ))}
            <div className="totals">
              <p>
                <span>Yetkazish</span>
                {money(order.delivery_fee)}
              </p>
              <h3>
                <span>Jami</span>
                {money(order.total)}
              </h3>
            </div>
          </div>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer />
            Chop etish
          </Button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
