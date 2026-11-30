import { customerOrderNumber } from '../lib/orderNumber';
import { useRealtime } from '../hooks/useRealtime';
import { shopperClient } from '../lib/shopper';
import { ReceiptUpload } from '../ui/ReceiptUpload';
import { resubmitReceipt } from '../lib/receipts';
import { orderStatusLabel } from '../lib/rules';
import { useShop } from '../store/useShop';
import { RefreshCw, Package } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import { statuses } from '../types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

import { reportError as message } from '../lib/feedback';
import { Modal } from '../ui/Modal';
export function Tracking({ onClose }: { onClose: () => void }) {
  const { tracking_tokens } = useShop();
  const [token, setToken] = useState(tracking_tokens[0] || ''),
    [result, setResult] = useState<Awaited<ReturnType<typeof api.trackOrder>>>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (!result) return;
    try {
      setResult(await api.trackOrder(token.trim()));
    } catch (e) {
      setError(message(e));
    }
  };
  useRealtime(shopperClient(), ['orzu_orders'], refresh);
  useEffect(() => {
    const timer = setInterval(() => void refresh(), 15000);
    return () => clearInterval(timer);
  }, [result?.id, token]);
  return (
    <Modal title="Buyurtmani kuzatish" onClose={onClose}>
      <form
        aria-busy={busy}
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          setResult(null);
          try {
            const o = await api.trackOrder(token.trim());
            if (!o) throw new Error('Buyurtma topilmadi. Kodni tekshiring.');
            setResult(o);
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <p>Buyurtma yakunida berilgan maxfiy kuzatish kodini kiriting.</p>
        {tracking_tokens.length > 0 && (
          <label>
            Saqlangan buyurtmalar
            <select
              value={tracking_tokens.includes(token) ? token : ''}
              onChange={(e) => setToken(e.target.value)}
            >
              <option value="">Kodni qo‘lda kiriting</option>
              {tracking_tokens.map((value, i) => (
                <option key={value} value={value}>
                  Saqlangan buyurtma {i + 1}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Kuzatish kodi
          <Input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          />
        </label>
        <Button variant="default" className="btn" disabled={busy}>
          {busy ? 'Tekshirilmoqda…' : 'Holatni tekshirish'}
          <Package size={18} />
        </Button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <div className="tracking-result">
            <span className={'status ' + result.status}>
              {orderStatusLabel(result.status, result.delivery)}
            </span>
            <h3>{customerOrderNumber(result)}</h3>
            <p>{new Date(result.created_at).toLocaleString('uz-UZ')}</p>
            {result.cancel_reason && <p>Sabab: {result.cancel_reason}</p>}
            {result.payment_method === 'card' && (
              <p>
                To‘lov:{' '}
                {result.payment_status === 'confirmed'
                  ? 'tasdiqlandi'
                  : result.payment_status === 'rejected'
                    ? 'chek rad etildi'
                    : 'tekshirilmoqda'}
              </p>
            )}
            {result.payment_note && <p>{result.payment_note}</p>}
            {result.payment_status === 'rejected' &&
              !['cancelled', 'completed'].includes(result.status) && (
                <ReceiptUpload
                  onUploaded={async (path) => {
                    await resubmitReceipt(result.id, path);
                    await refresh();
                  }}
                />
              )}
          </div>
        )}
      </form>
    </Modal>
  );
}
