import type { Order } from '../types';
export function localDay(value: string | Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
}
export function statistics(orders: Order[], from: string, to: string, delivery: string) {
  const filtered = orders.filter((o) => {
    const day = localDay(o.created_at);
    return (
      (!from || day >= from) &&
      (!to || day <= to) &&
      (delivery === 'all' || o.delivery === delivery)
    );
  });
  const days = new Map<string, { day: string; revenue: number; orders: number }>(),
    products = new Map<string, number>();
  for (const order of filtered) {
    const day = localDay(order.created_at),
      row = days.get(day) || { day, revenue: 0, orders: 0 };
    row.orders++;
    if (order.status === 'completed') {
      row.revenue += order.total;
      for (const item of order.items)
        products.set(item.name, (products.get(item.name) || 0) + item.qty);
    }
    days.set(day, row);
  }
  return {
    orders: filtered,
    revenue: filtered
      .filter((o) => o.status === 'completed')
      .reduce((n, o) => n + o.total, 0),
    cancelled: filtered.filter((o) => o.status === 'cancelled').length,
    daily: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    products: [...products]
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8),
  };
}
