import {
  statuses,
  type CartRow,
  type Checkout,
  type Product,
  type Status,
} from '../types';

export const money = (value: number) =>
  new Intl.NumberFormat('uz-UZ').format(value) + ' so‘m';
export function updateQuantity(
  cart: CartRow[],
  id: string,
  delta: number,
  stock: number,
): CartRow[] {
  const qty = Math.max(
    0,
    Math.min(20, stock, (cart.find((row) => row.id === id)?.qty || 0) + delta),
  );
  return [...cart.filter((row) => row.id !== id), ...(qty ? [{ id, qty }] : [])];
}
export function resolveCart(cart: CartRow[], products: Product[]) {
  return cart.flatMap((row) => {
    const product = products.find((p) => p.id === row.id && p.active);
    return product ? [{ ...row, product }] : [];
  });
}
export function nextStatuses(
  status: Status,
  delivery: 'delivery' | 'pickup' = 'delivery',
): Status[] {
  const flow: Status[] = [
    'new',
    'confirmed',
    'preparing',
    delivery === 'pickup' ? 'ready' : 'shipping',
    'completed',
  ];
  const index = flow.indexOf(status);
  return index < 0 || index === flow.length - 1 ? [] : [flow[index + 1], 'cancelled'];
}
export function validateCheckout(input: Checkout) {
  if (input.customer.trim().length < 2 || input.customer.length > 100)
    throw new Error('Ismingizni kiriting.');
  if (!/^\+?[0-9 ()-]{7,20}$/.test(input.phone))
    throw new Error('Telefon raqamini to‘g‘ri kiriting.');
  if (!['delivery', 'pickup'].includes(input.delivery))
    throw new Error('Qabul qilish usulini tanlang.');
  if (input.delivery === 'delivery' && input.address.trim().length < 5)
    throw new Error('Yetkazib berish manzilini kiriting.');
  if (input.address.length > 500 || input.note.length > 1000)
    throw new Error('Manzil yoki izoh juda uzun.');
}
export function orderStatusLabel(status: Status, delivery?: 'delivery' | 'pickup') {
  if (status === 'completed')
    return delivery === 'pickup' ? 'Olib ketildi' : 'Yetkazildi';
  return statuses[status];
}
