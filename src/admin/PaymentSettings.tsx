import type { Settings } from '../types';
import { saveSettings } from '../lib/api';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
export function PaymentSettings({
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
      <h2>Kartaga o‘tkazma</h2>
      <p className="text-sm text-muted-foreground">
        Xaridorga ko‘rsatiladigan do‘kon kartasi.
      </p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void mutate(() =>
            saveSettings({
              ...settings,
              payment_card_number: String(f.get('card')),
              payment_card_holder: String(f.get('holder')),
            }),
          );
        }}
      >
        <label>
          Karta raqami
          <Input
            name="card"
            inputMode="numeric"
            pattern="[0-9 ]{16,23}"
            defaultValue={settings.payment_card_number}
            placeholder="8600 …"
          />
        </label>
        <label>
          Karta egasi
          <Input
            name="holder"
            maxLength={100}
            defaultValue={settings.payment_card_holder}
          />
        </label>
        <Button disabled={busy}>Saqlash</Button>
      </form>
    </section>
  );
}
