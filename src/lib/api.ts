import { shopHttp, enqueueShopper, sessionToken } from './shopper';
import type { Category, AdminPreferences, OrderEvent } from '../types';
import axios from 'axios';
import type { CartRow, Checkout, Order, Product, Settings, Status } from '../types';
import { http } from './http';
import { validateCheckout } from './rules';
import { client, publishableKey, supabaseUrl } from './supabase';
export { supabase } from './supabase';
export async function getProducts(admin = false): Promise<Product[]> {
  if (!admin) return (await http.post<Product[]>('/rpc/orzu_catalog')).data;
  const { data } = await http.get<Product[]>('/orzu_products', {
    params: { select: '*', order: 'name', ...(!admin ? { active: 'eq.true' } : {}) },
  });
  return data;
}
export async function getSettings(): Promise<Settings> {
  const { data } = await http.get<Settings[]>('/orzu_settings', {
    params: { select: '*', id: 'eq.1' },
  });
  if (!data[0])
    throw new Error('Do‘kon sozlamalari topilmadi. SQL sozlamalarini tekshiring.');
  return data[0];
}
export async function saveProduct(product: Product) {
  await http.post('/orzu_products', product, {
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    params: { on_conflict: 'id' },
  });
}
export async function saveSettings(settings: Settings) {
  await http.patch('/orzu_settings', settings, {
    params: { id: 'eq.1' },
    headers: { Prefer: 'return=minimal' },
  });
}
export async function getOrders(): Promise<Order[]> {
  const { data } = await http.get<Order[]>('/orzu_orders', {
    params: { select: '*', order: 'created_at.desc' },
  });
  return data;
}
export async function placeOrder(
  input: Checkout,
  cart: CartRow[],
  requestId: string,
): Promise<Order> {
  validateCheckout(input);
  if (!cart.length) throw new Error('Savat bo‘sh.');
  const token = await sessionToken();
  const { data } = await enqueueShopper(() =>
    shopHttp.post<Order>(
      '/rpc/orzu_place_order',
      {
        p_customer: input,
        p_items: cart,
        p_request_id: requestId,
      },
      { headers: { Authorization: 'Bearer ' + token } },
    ),
  );
  return data;
}
export async function changeStatus(id: string, status: Status, reason = '') {
  await http.post('/rpc/orzu_change_status', {
    p_id: id,
    p_status: status,
    p_reason: reason,
  });
}
export async function trackOrder(
  token: string,
): Promise<Pick<
  Order,
  | 'id'
  | 'order_number'
  | 'customer_order_number'
  | 'status'
  | 'delivery'
  | 'created_at'
  | 'cancel_reason'
  | 'payment_status'
  | 'payment_method'
  | 'payment_note'
> | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token))
    throw new Error('Kuzatish kodini to‘liq kiriting.');
  const owned = await shopHttp.get<Order[]>('/orzu_orders', {
    params: {
      tracking_token: 'eq.' + token,
      select:
        'id,order_number,customer_order_number,status,delivery,created_at,cancel_reason,payment_status,payment_method,payment_note',
    },
  });
  if (owned.data[0]) return owned.data[0];
  const { data } = await http.post('/rpc/orzu_track_order', { p_token: token });
  return data;
}
export async function isAdmin() {
  const {
    data: { session },
    error: sessionError,
  } = await client().auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) return false;
  const { data } = await http.post<boolean>('/rpc/orzu_is_admin');
  return !!data;
}
export async function login(username: string, password: string) {
  const { data } = await axios.post(
    `${supabaseUrl}/functions/v1/admin-auth`,
    { username: username.trim().toLowerCase(), password },
    { headers: { apikey: publishableKey }, timeout: 20000 },
  );
  const { error } = await client().auth.setSession(data);
  if (error) throw error;
  if (!(await isAdmin())) {
    await client().auth.signOut();
    throw new Error('Administrator huquqi talab qilinadi.');
  }
}
export async function getAdminLogin(): Promise<string | null> {
  const { data } = await http.post<string | null>('/rpc/orzu_my_login');
  return data;
}
export async function changeAdminLogin(username: string, currentPassword: string) {
  const current = await getAdminLogin();
  if (!current) throw new Error('Avval SQL orqali login nomini sozlang.');
  await login(current, currentPassword);
  const { data } = await http.post<string>('/rpc/orzu_set_admin_login', {
    p_username: username,
  });
  return data;
}
export async function changeAdminPassword(currentPassword: string, password: string) {
  if (password.length < 12)
    throw new Error('Yangi parol kamida 12 belgidan iborat bo‘lsin.');
  const current = await getAdminLogin();
  if (!current) throw new Error('Avval login nomini sozlang.');
  await login(current, currentPassword);
  const { error } = await client().auth.updateUser({ password });
  if (error) throw error;
}
export async function logout() {
  const { error } = await client().auth.signOut();
  if (error) throw error;
}
export async function uploadProductImage(file: File): Promise<string> {
  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const extension = extensions[file.type];
  if (!extension || !file.size || file.size > 5 * 1024 * 1024)
    throw new Error('JPG, PNG yoki WebP rasm tanlang (5 MB gacha).');
  const path = `${crypto.randomUUID()}.${extension}`;
  const bucket = client().storage.from('orzu-products');
  const { error } = await bucket.upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return bucket.getPublicUrl(path).data.publicUrl;
}

export async function getCategories(admin = false): Promise<Category[]> {
  const { data } = await http.get('/orzu_categories', {
    params: { select: '*', order: 'name', ...(!admin ? { active: 'eq.true' } : {}) },
  });
  return data;
}
export async function saveCategory(category: Pick<Category, 'id' | 'name' | 'active'>) {
  await http.post('/orzu_categories', category, {
    params: { on_conflict: 'id' },
    headers: { Prefer: 'resolution=merge-duplicates' },
  });
}
export async function deleteCategory(id: string) {
  await http.delete('/orzu_categories', { params: { id: 'eq.' + id } });
}
export async function getPreferences(): Promise<AdminPreferences> {
  const {
    data: { user },
    error,
  } = await client().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Hisobga kiring.');
  const { data } = await http.get<AdminPreferences[]>('/orzu_admin_preferences', {
    params: { user_id: 'eq.' + user.id },
  });
  if (data[0]) return data[0];
  const { data: events } = await http.get<OrderEvent[]>('/orzu_order_events', {
    params: { order: 'id.desc', limit: 1 },
  });
  const preferences = {
    user_id: user.id,
    notifications_enabled: true,
    sound_enabled: false,
    last_event_id: events[0]?.id || 0,
  };
  const { data: created } = await http.post<AdminPreferences[]>(
    '/orzu_admin_preferences',
    preferences,
    {
      params: { on_conflict: 'user_id' },
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    },
  );
  return (
    created[0] ||
    (
      await http.get<AdminPreferences[]>('/orzu_admin_preferences', {
        params: { user_id: 'eq.' + user.id },
      })
    ).data[0]
  );
}
export async function savePreferences(patch: Partial<AdminPreferences>) {
  const {
    data: { user },
  } = await client().auth.getUser();
  if (!user) throw new Error('Hisobga kiring.');
  await http.patch('/orzu_admin_preferences', patch, {
    params: { user_id: 'eq.' + user.id },
  });
}
export async function getOrderEvents(after: number): Promise<OrderEvent[]> {
  const { data } = await http.get('/orzu_order_events', {
    params: { id: 'gt.' + after, order: 'id.asc', limit: 100 },
  });
  return data;
}
export async function ackOrderEvents(id: number) {
  await http.post('/rpc/orzu_ack_events', { p_id: id });
}

export async function getPromotions(
  admin = false,
): Promise<import('../types').Promotion[]> {
  return (
    await http.get('/orzu_promotions', {
      params: {
        select: '*',
        order: 'starts_at.desc',
        ...(!admin ? { active: 'eq.true' } : {}),
      },
    })
  ).data;
}
export async function savePromotion(promotion: import('../types').Promotion) {
  await http.post('/orzu_promotions', promotion, {
    params: { on_conflict: 'id' },
    headers: { Prefer: 'resolution=merge-duplicates' },
  });
}
export async function deletePromotion(id: string) {
  await http.delete('/orzu_promotions', { params: { id: 'eq.' + id } });
}
export async function reviewPayment(id: string, confirm: boolean, note = '') {
  await http.post('/rpc/orzu_review_payment', {
    p_id: id,
    p_confirm: confirm,
    p_note: note,
  });
}

export async function setProductVisibility(id: string, active: boolean) {
  await http.patch('/orzu_products', { active }, { params: { id: 'eq.' + id } });
}
export async function setCategoryVisibility(id: string, active: boolean) {
  await http.patch('/orzu_categories', { active }, { params: { id: 'eq.' + id } });
}
export async function setPromotionVisibility(id: string, active: boolean) {
  await http.patch('/orzu_promotions', { active }, { params: { id: 'eq.' + id } });
}

export async function deleteProduct(id: string) {
  await http.post('/rpc/orzu_delete_product', { p_id: id });
}
