import type { Settings } from '../types';
export function shopIsOpen(settings: Settings | null, now = new Date()): boolean {
  if (!settings?.accepting_orders) return false;
  if (!settings.hours_enabled) return true;
  const start = settings.opening_time || '09:00',
    end = settings.closing_time || '18:00';
  if (start === end) return true;
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  return start < end ? clock >= start && clock < end : clock >= start || clock < end;
}
export function hoursLabel(settings: Settings | null) {
  return settings?.hours_enabled
    ? `${settings.opening_time}–${settings.closing_time} (Toshkent vaqti)`
    : '24 soat';
}
