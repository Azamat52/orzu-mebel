import { PaymentSettings } from './PaymentSettings';
import { WorkHoursSettings } from './WorkHoursSettings';
import { NotificationSettings } from './NotificationSettings';
import type { useOrderAlerts } from './useOrderAlerts';
import { useState } from 'react';
import { LocateButton } from '../ui/LocateButton';
import type { LocationPoint } from '../types';
import * as api from '../lib/api';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
import { type Settings } from '../types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Switch } from '../ui/switch';
import { AccountSettings } from './AccountSettings';
import { BrandSettings } from './BrandSettings';
export function SettingsPage({
  busy,
  mutate,
  settings,
  alerts,
}: {
  busy: boolean;
  mutate: (action: () => Promise<void>) => Promise<void>;
  settings: Settings;
  alerts: ReturnType<typeof useOrderAlerts>;
}) {
  const [address, setAddress] = useState(settings.address),
    [location, setLocation] = useState<LocationPoint | null>(settings.location || null);
  return (
    <div className="grid gap-6">
      <section className="panel settings-panel">
        <h2>Do‘kon sozlamalari</h2>
        <form
          aria-busy={busy}
          className="form"
          key={JSON.stringify(settings)}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void mutate(() =>
              api.saveSettings({
                ...settings,
                id: 1,
                phone: String(f.get('phone')),
                address,
                location,
                delivery_fee: Number(f.get('delivery_fee')),
                accepting_orders: f.get('accepting_orders') === 'on',
              }),
            );
          }}
        >
          <label>
            Telefon
            <Input name="phone" required defaultValue={settings.phone} maxLength={30} />
          </label>
          <label>
            Ko‘rgazma zali manzili
            <Input
              name="address"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={500}
            />
          </label>
          <LocateButton
            disabled={busy}
            onFound={(point, text) => {
              setLocation(point);
              setAddress(text);
            }}
          />
          <label>
            Yetkazish narxi (so‘m)
            <Input
              type="number"
              name="delivery_fee"
              required
              min="0"
              max="100000000"
              step="1"
              defaultValue={settings.delivery_fee}
            />
          </label>
          <label className="check">
            <Switch
              name="accepting_orders"
              defaultChecked={settings.accepting_orders}
              aria-label="Onlayn buyurtmalarni qabul qilish"
              disabled={busy}
            />
            Onlayn buyurtmalarni qabul qilish
          </label>
          <Button variant="default" className="btn" type="submit" disabled={busy}>
            Sozlamalarni saqlash
          </Button>
          <small>
            Yetkazish narxi barcha buyurtmalar uchun bir xil. Olib ketishda 0 so‘m.
          </small>
        </form>
      </section>
      <PaymentSettings settings={settings} busy={busy} mutate={mutate} />
      <BrandSettings settings={settings} busy={busy} mutate={mutate} />
      <section className="panel settings-panel">
        <h2>Tashqi ko‘rinish</h2>
        <p className="mb-5 text-sm text-muted-foreground">
          Tanlangan rejim shu brauzerda barcha sahifalar uchun qo‘llanadi. Tizim rejimi
          qurilmangiz sozlamasiga moslashadi.
        </p>
        <ThemeSwitcher />
      </section>
      <WorkHoursSettings settings={settings} busy={busy} mutate={mutate} />
      <NotificationSettings alerts={alerts} />
      <AccountSettings />
    </div>
  );
}
