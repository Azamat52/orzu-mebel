import { Bell, Volume2 } from 'lucide-react';
import { reportError, toast } from '../lib/feedback';
import { Button } from '../ui/button';
import { Switch } from '../ui/switch';
import { Loader } from '../ui/Loader';
import type { useOrderAlerts } from './useOrderAlerts';
export function NotificationSettings({
  alerts,
}: {
  alerts: ReturnType<typeof useOrderAlerts>;
}) {
  const { preferences, busy, save, enableSound, soundReady } = alerts;
  return (
    <section className="panel settings-panel">
      <h2>Buyurtma bildirishnomalari</h2>
      {!preferences ? (
        alerts.error ? (
          <div role="alert">
            {alerts.error}
            <Button onClick={() => void alerts.refreshPreferences()}>
              Qayta urinish
            </Button>
          </div>
        ) : (
          <Loader />
        )
      ) : (
        <div className="grid gap-5">
          <label className="flex items-center gap-3">
            <Switch
              checked={preferences.notifications_enabled}
              disabled={busy}
              onCheckedChange={(value) => void save({ notifications_enabled: value })}
            />
            Yangi buyurtma haqida xabar
          </label>
          <label className="flex items-center gap-3">
            <Switch
              checked={preferences.sound_enabled}
              disabled={busy}
              onCheckedChange={(value) => void save({ sound_enabled: value })}
            />
            Ovozli signal
          </label>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => void enableSound()}>
              <Volume2 />
              {soundReady && preferences.sound_enabled
                ? 'Ovozni sinash'
                : 'Ovozni faollashtirish'}
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                if (!('Notification' in window)) {
                  reportError(new Error('Brauzer bildirishnomalarni qo‘llamaydi.'));
                  return;
                }
                try {
                  const permission = await Notification.requestPermission();
                  if (permission === 'granted')
                    toast.success('Brauzer bildirishnomalari yoqildi');
                  else toast.error('Bildirishnomaga ruxsat berilmadi.');
                } catch (e) {
                  reportError(e);
                }
              }}
            >
              <Bell />
              Brauzerga ruxsat berish
            </Button>
          </div>
          <small>
            Sozlamalar hisobingizga saqlanadi. Ovoz uchun har yangi oynada bir marta
            faollashtiring. Tugma ovoz sozlamasini saqlaydi va sinov signalini ijro etadi.
            Yangi buyurtmalar jonli keladi; qayta ulanish uchun 10 soniyalik tekshiruv ham
            bor.
          </small>
        </div>
      )}
    </section>
  );
}
