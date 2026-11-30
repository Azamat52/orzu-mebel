export interface Product {
  availability?: 'available' | 'upcoming';
  base_price?: number;
  created_at?: string;
  id: string;
  name: string;
  category: string;
  price: number;
  old_price: number | null;
  image: string;
  description: string;
  material: string;
  dimensions: string;
  stock: number;
  active: boolean;
  featured: boolean;
}
export interface CartRow {
  id: string;
  qty: number;
}
export type Status =
  'new' | 'confirmed' | 'preparing' | 'shipping' | 'ready' | 'completed' | 'cancelled';
export interface OrderItem {
  id: string;
  name: string;
  price: number;
  qty: number;
}
export interface Promotion {
  product_ids?: string[];
  image?: string;
  description?: string;
  discount_type?: 'percent' | 'fixed' | 'special_price';
  discount_amount?: number;
  id: string;
  title: string;
  product_id: string;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  active: boolean;
}
export interface PaymentFields {
  payment_method?: 'cash' | 'card';
  receipt_path?: string;
  location_name?: string;
}
export interface Order extends PaymentFields {
  order_number?: number;
  customer_order_number?: number;
  payment_status?: 'pending' | 'confirmed' | 'rejected';
  payment_note?: string;
  id: string;
  tracking_token: string;
  customer: string;
  phone: string;
  address: string;
  note: string;
  delivery: 'delivery' | 'pickup';
  location?: LocationPoint | null;
  status: Status;
  cancel_reason: string;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  created_at: string;
}
export interface Checkout extends PaymentFields {
  customer: string;
  phone: string;
  address: string;
  note: string;
  delivery: 'delivery' | 'pickup';
  location?: LocationPoint | null;
}
export interface Settings {
  payment_card_number?: string;
  payment_card_holder?: string;
  logo_url?: string;
  hours_enabled?: boolean;
  opening_time?: string;
  closing_time?: string;
  location?: LocationPoint | null;
  id: number;
  phone: string;
  address: string;
  delivery_fee: number;
  accepting_orders: boolean;
}
export const statuses: Record<Status, string> = {
  new: 'Yangi',
  confirmed: 'Tasdiqlandi',
  preparing: 'Tayyorlanmoqda',
  shipping: 'Yetkazilmoqda',
  ready: 'Olib ketishga tayyor',
  completed: 'Yakunlandi',
  cancelled: 'Bekor qilindi',
};

export interface LocationPoint {
  lat: number;
  lng: number;
}
export interface Category {
  active?: boolean;
  id: string;
  name: string;
  created_at?: string;
}
export interface ShopperState {
  cart: CartRow[];
  favorites: string[];
  checkout: Partial<Checkout>;
  tracking_tokens: string[];
  request_id: string;
  updated_at: string;
}
export interface AdminPreferences {
  user_id: string;
  notifications_enabled: boolean;
  sound_enabled: boolean;
  last_event_id: number;
}
export interface OrderEvent {
  id: number;
  order_id: string;
  status: Status;
  created_at: string;
}
