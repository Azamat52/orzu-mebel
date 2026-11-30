import axios from 'axios';
import { sessionToken } from '../lib/shopper';
import { publishableKey, supabaseUrl } from '../lib/supabase';
import { Loader2, LocateFixed } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { reportError, toast } from '../lib/feedback';
import type { LocationPoint } from '../types';
import { Button } from './button';
export function LocateButton({
  onFound,
  disabled = false,
}: {
  onFound: (point: LocationPoint, address: string) => void;
  disabled?: boolean;
}) {
  const [pin, setPin] = useState<{ point: LocationPoint; name: string } | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [busy, setBusy] = useState(false),
    active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  function locate() {
    if (!isSecureContext || !navigator.geolocation) {
      reportError(
        new Error(
          'Joylashuv uchun HTTPS yoki localhost va geolokatsiya kerak. Manzilni qo‘lda kiriting.',
        ),
      );
      return;
    }
    setPin(null);
    setShowSource(false);
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (!active.current) return;
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        let label = `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;
        try {
          const { data } = await axios.post(
            supabaseUrl + '/functions/v1/reverse-geocode',
            point,
            {
              headers: {
                apikey: publishableKey,
                Authorization: 'Bearer ' + (await sessionToken()),
              },
              timeout: 10000,
            },
          );
          if (typeof data.label !== 'string' || !data.label.trim()) throw new Error();
          label = data.label.trim();
          if (active.current) setShowSource(true);
        } catch {
          if (active.current)
            toast.info(
              'Koordinatalar saqlandi, lekin joy nomi topilmadi. Manzilni qo‘lda yozing.',
            );
        }
        if (!active.current) return;
        setBusy(false);
        setPin({ point, name: label });
        onFound(point, label);
        toast.success(
          `Joylashuv aniqlandi (taxminan ${Math.round(position.coords.accuracy)} m). Manzilni tekshiring.`,
        );
      },
      (error) => {
        if (!active.current) return;
        setBusy(false);
        reportError(
          new Error(
            error.code === 1
              ? 'Joylashuvga ruxsat berilmadi. Manzilni qo‘lda kiriting.'
              : 'Joylashuv topilmadi. Qayta urining yoki manzilni yozing.',
          ),
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  }
  return (
    <div className="grid gap-1">
      <Button
        type="button"
        variant="outline"
        disabled={disabled || busy}
        aria-busy={busy}
        onClick={locate}
      >
        {busy ? <Loader2 className="animate-spin" /> : <LocateFixed />}
        {busy ? 'Aniqlanmoqda…' : 'Manzilimni aniqlash'}
      </Button>
      {pin && (
        <a
          className="text-sm text-primary underline"
          target="_blank"
          rel="noreferrer"
          href={
            'https://www.google.com/maps/search/?api=1&query=' +
            pin.point.lat +
            ',' +
            pin.point.lng
          }
        >
          {showSource ? pin.name : 'Xaritada joylashuvni ko‘rish'}
        </a>
      )}
      {showSource && (
        <small className="text-muted-foreground">
          Manzil manbasi · © OpenStreetMap contributors (ODbL)
        </small>
      )}
    </div>
  );
}
