import { playOrderSound, unlockOrderSound, soundIsReady } from '../lib/orderSound';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as api from '../lib/api';
import { reportError, toast } from '../lib/feedback';
import type { AdminPreferences } from '../types';
export function useOrderAlerts() {
  const [error, setError] = useState('');
  const [preferences, setPreferences] = useState<AdminPreferences | null>(null),
    [soundReady, setSoundReady] = useState(soundIsReady),
    [busy, setBusy] = useState(false);
  const cursor = useRef<number | null>(null),
    navigate = useNavigate();
  const refreshPreferences = useCallback(async () => {
    try {
      setError('');
      setPreferences(await api.getPreferences());
    } catch (e) {
      setError(reportError(e));
    }
  }, []);
  useEffect(() => {
    void refreshPreferences();
  }, [refreshPreferences]);
  const pollRef = useRef<() => Promise<void>>(async () => {});
  useRealtime(supabase, ['orzu_order_events'], () => pollRef.current());
  useRealtime(supabase, ['orzu_admin_preferences'], refreshPreferences);
  useEffect(() => {
    if (!preferences) return;
    cursor.current = Math.max(cursor.current || 0, preferences.last_event_id);
    let stopped = false,
      running = false;
    const poll = async () => {
      if (running) return;
      running = true;
      try {
        const events = await api.getOrderEvents(cursor.current || 0);
        if (stopped) return;
        for (const event of events) {
          cursor.current = Math.max(cursor.current || 0, event.id);
          if (event.status === 'new' && preferences.notifications_enabled) {
            const open = () => navigate(`/admin/orders?order=${event.order_id}`);
            toast.info('Yangi buyurtma keldi', {
              id: `order-${event.id}`,
              duration: 10000,
              action: { label: 'Ko‘rish', onClick: open },
            });
            if (preferences.sound_enabled) {
              const played = playOrderSound();
              setSoundReady(played);
              if (!played)
                toast.info(
                  'Buyurtma keldi. Ovoz uchun «Ovozni yoqish» tugmasini bosing.',
                  {
                    id: 'sound-locked',
                    action: { label: 'Ovozni yoqish', onClick: () => void enableSound() },
                  },
                );
            }
            if ('Notification' in window && Notification.permission === 'granted') {
              try {
                const notification = new Notification('OrZu Mebel', {
                  body: 'Yangi buyurtma keldi',
                  tag: event.order_id,
                });
                notification.onclick = () => {
                  window.focus();
                  open();
                  notification.close();
                };
              } catch {
                /* Some mobile browsers prohibit desktop Notification construction. */
              }
            }
          }
        }
        if (events.length) await api.ackOrderEvents(cursor.current || 0);
      } catch (e) {
        if (!stopped) reportError(e);
      } finally {
        running = false;
      }
    };
    pollRef.current = poll;
    void poll();
    const timer = setInterval(poll, 10000);
    return () => {
      stopped = true;
      pollRef.current = async () => {};
      clearInterval(timer);
    };
  }, [preferences, navigate]);
  useEffect(() => {
    const unlock = () => {
      void unlockOrderSound()
        .then(setSoundReady)
        .catch(() => setSoundReady(false));
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);
  async function save(patch: Partial<AdminPreferences>) {
    setBusy(true);
    try {
      if (patch.sound_enabled) await unlockOrderSound().then(setSoundReady);
      await api.savePreferences(patch);
      await refreshPreferences();
      toast.success('Bildirishnoma sozlamalari saqlandi');
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  }
  async function enableSound() {
    try {
      const ready = await unlockOrderSound();
      setSoundReady(ready);
      if (!ready) throw new Error('Brauzer ovozni blokladi. Tugmani qayta bosing.');
      playOrderSound();
      await api.savePreferences({ sound_enabled: true, notifications_enabled: true });
      await refreshPreferences();
      toast.success('Ovoz yoqildi — sinov signali ijro etildi');
    } catch (e) {
      reportError(e);
    }
  }
  return { preferences, busy, save, enableSound, soundReady, error, refreshPreferences };
}
