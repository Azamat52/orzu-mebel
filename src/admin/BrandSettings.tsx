import { ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import { reportError as message } from '../lib/feedback';
import type { Settings } from '../types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ProductImage } from '../ui/ProductImage';

export function BrandSettings({
  settings,
  busy,
  mutate,
}: {
  settings: Settings;
  busy: boolean;
  mutate: (action: () => Promise<void>) => Promise<void>;
}) {
  const [logo, setLogo] = useState(settings.logo_url || ''),
    [uploading, setUploading] = useState(false),
    [error, setError] = useState('');
  useEffect(() => setLogo(settings.logo_url || ''), [settings.logo_url]);
  return (
    <section className="panel settings-panel">
      <div className="mb-6">
        <h2>Logotip va brend</h2>
        <p className="text-sm text-muted-foreground">
          Logotip do‘kon, kirish sahifasi va boshqaruv panelida ko‘rinadi.
        </p>
      </div>
      <form
        className="form"
        aria-busy={busy || uploading}
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          if (logo && !/^https:\/\//i.test(logo)) {
            setError('HTTPS rasm havolasini kiriting.');
            return;
          }
          void mutate(() => api.saveSettings({ ...settings, logo_url: logo }));
        }}
      >
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex size-28 items-center justify-center rounded-2xl border border-dashed bg-muted/40">
            {logo ? (
              <ProductImage
                product={{ image: logo, name: 'Logotip ko‘rinishi' }}
                className="size-full object-contain p-3"
              />
            ) : (
              <ImagePlus className="size-8 text-muted-foreground" />
            )}
          </div>
          <div className="flex-1">
            <label>
              Rasm yuklash
              <Input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy || uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setError('');
                  setUploading(true);
                  try {
                    setLogo(await api.uploadProductImage(file));
                  } catch (e) {
                    setError(message(e));
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            <p className="mt-2 text-xs text-muted-foreground">
              JPG, PNG yoki WebP · 5 MB gacha. Shaffof PNG tavsiya etiladi.
            </p>
          </div>
        </div>
        <label>
          Yoki rasm havolasi
          <Input
            value={logo}
            onChange={(e) => setLogo(e.target.value.trim())}
            placeholder="https://..."
            maxLength={2000}
            disabled={busy || uploading}
          />
        </label>
        {uploading && (
          <p role="status" className="text-sm text-muted-foreground">
            Rasm yuklanmoqda…
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy || uploading}>
            Logotipni saqlash
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || uploading || !logo}
            onClick={() => setLogo('')}
          >
            <Trash2 />
            Olib tashlash
          </Button>
        </div>
        <small>
          O‘zgarishni qo‘llash uchun saqlang. Logotipsiz OrZu belgisi ko‘rsatiladi.
        </small>
      </form>
    </section>
  );
}
