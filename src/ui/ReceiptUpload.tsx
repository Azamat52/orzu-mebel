import { useState } from 'react';
import { uploadReceipt } from '../lib/receipts';
import { reportError, toast } from '../lib/feedback';
import { Input } from './input';
export function ReceiptUpload({
  value,
  onUploaded,
  disabled = false,
  onBusy,
}: {
  value?: string;
  onUploaded: (path: string) => void | Promise<void>;
  disabled?: boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <label className="grid gap-2 text-sm">
      To‘lov cheki (rasm yoki PDF, 10 MB gacha)
      <Input
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        disabled={busy || disabled}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setBusy(true);
          onBusy?.(true);
          try {
            await onUploaded(await uploadReceipt(file));
            toast.success('Chek yuklandi');
          } catch (error) {
            reportError(error);
          } finally {
            setBusy(false);
            onBusy?.(false);
          }
        }}
      />
      <span role="status" className="text-muted-foreground">
        {busy
          ? 'Chek yuklanmoqda…'
          : value
            ? 'Chek saqlandi.'
            : 'Kartadan to‘lagach chekni yuklang.'}
      </span>
    </label>
  );
}
