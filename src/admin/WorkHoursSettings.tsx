import * as api from '../lib/api';
import type { Settings } from '../types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Switch } from '../ui/switch';
export function WorkHoursSettings({
  settings,
  busy,
  mutate,
}: {
  settings: Settings;
  busy: boolean;
  mutate: (action: () => Promise<void>) => Promise<void>;
}) {
  return (
    <section className="panel settings-panel">
      <h2>Ish vaqti</h2>
      <form
        className="form"
        key={`${settings.hours_enabled}-${settings.opening_time}-${settings.closing_time}`}
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void mutate(() =>
            api.saveSettings({
              ...settings,
              hours_enabled: f.get('enabled') === 'on',
              opening_time: String(f.get('open')),
              closing_time: String(f.get('close')),
            }),
          );
        }}
      >
        <label className="check">
          <Switch
            name="enabled"
            defaultChecked={settings.hours_enabled}
            aria-label="Ish vaqtini cheklash"
          />
          Ish vaqtini cheklash
        </label>
        <div className="form-grid">
          <label>
            Ochilish
            <Input
              type="time"
              name="open"
              required
              defaultValue={settings.opening_time || '09:00'}
            />
          </label>
          <label>
            Yopilish
            <Input
              type="time"
              name="close"
              required
              defaultValue={settings.closing_time || '18:00'}
            />
          </label>
        </div>
        <small>
          Har kuni, Toshkent vaqti (UTC+5). Bir xil vaqt — 24 soat. Masalan 22:00–06:00
          tun davomida ishlaydi. Yopiq vaqtda server ham buyurtmani rad etadi.
        </small>
        <Button type="submit" disabled={busy}>
          Ish vaqtini saqlash
        </Button>
      </form>
    </section>
  );
}
