import { expect, type Page } from '@playwright/test';
export const product = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Zamonaviy divan',
  category: 'Divanlar',
  price: 7500000,
  old_price: null,
  image: '/images/sofa.jpg',
  description: 'Shinam uch o‘rinli divan.',
  material: 'Yog‘och va mato',
  dimensions: '220 × 90 sm',
  stock: 8,
  active: true,
  availability: 'available' as 'available' | 'upcoming',
  featured: true,
  created_at: '2026-11-27T10:00:00Z',
};
const user = {
  id: '22222222-2222-4222-8222-222222222222',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'private-admin@example.test',
  created_at: '2026-01-01T00:00:00Z',
  app_metadata: { provider: 'email' },
  user_metadata: {},
};
const jwt = `${Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: user.id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`;
export async function mockBackend(
  page: Page,
  options: {
    stock?: number;
    products?: (typeof product)[];
    orders?: any[];
    notifications?: any[];
  } = {},
) {
  await page.route('https://*.supabase.co/**', (route) =>
    route.fulfill({ status: 501, json: { message: 'Unmocked backend request blocked' } }),
  );
  await page.routeWebSocket('**/realtime/v1/**', () => {});
  let settings = {
    id: 1,
    phone: '+998 90 123 45 67',
    address: 'Toshkent, sinov manzili',
    delivery_fee: 100000,
    accepting_orders: true,
    logo_url: '',
    payment_card_number: '8600 1234 1234 1234',
    payment_card_holder: 'ORZU MEBEL',
  };
  let username = 'admin';
  let products = options.products || [
    { ...product, stock: options.stock ?? product.stock },
  ];
  let categories = [
    { id: '33333333-3333-4333-8333-333333333333', name: 'Divanlar', active: true },
  ];
  let shopper = {
    cart: [] as { id: string; qty: number }[],
    favorites: [] as string[],
    checkout: {} as Record<string, unknown>,
    tracking_tokens: [] as string[],
    request_id: '44444444-4444-4444-8444-444444444444',
    updated_at: '',
  };
  let preferences = {
    user_id: user.id,
    notifications_enabled: true,
    sound_enabled: false,
    last_event_id: 0,
  };
  let orders: any[] = options.orders || [];
  let promotions: any[] = [];
  let notifications: any[] = options.notifications || [];
  let profile: any = null;
  const events: any[] = [];

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname;
    let response: unknown = [];
    if (path.endsWith('/orzu_notification_feed')) {
      const { p_filter, p_page } = request.postDataJSON();
      const list = notifications.filter((n) => p_filter !== 'unread' || !n.read_at);
      response = {
        items: list.slice(((p_page || 1) - 1) * 20, (p_page || 1) * 20),
        unread: notifications.filter((n) => !n.read_at).length,
        total: list.length,
      };
    } else if (path.endsWith('/orzu_mark_notifications')) {
      const { p_id } = request.postDataJSON();
      notifications = notifications.map((n) =>
        !p_id || p_id === n.id ? { ...n, read_at: new Date().toISOString() } : n,
      );
      response = null;
    } else if (path.endsWith('/orzu_profiles')) {
      if (request.method() === 'POST') profile = request.postDataJSON();
      response = profile ? [profile] : [];
    } else if (path.endsWith('/orzu_order_events'))
      response = events.filter(
        (e) => e.id > Number((url.searchParams.get('id') || 'gt.0').slice(3)),
      );
    else if (path.endsWith('/orzu_ack_events')) {
      preferences.last_event_id = Math.max(
        preferences.last_event_id,
        request.postDataJSON().p_id,
      );
      response = null;
    } else if (path.endsWith('/orzu_products') || path.endsWith('/orzu_catalog')) {
      if (request.method() === 'PATCH')
        products = products.map((p) =>
          'eq.' + p.id === url.searchParams.get('id')
            ? { ...p, ...request.postDataJSON() }
            : p,
        );
      response = path.endsWith('/orzu_catalog')
        ? products.filter(
            (p) =>
              p.active &&
              categories.some((c) => c.name === p.category && c.active !== false),
          )
        : products;
    } else if (path.endsWith('/orzu_categories')) {
      if (request.method() === 'POST') {
        const c = request.postDataJSON();
        categories = [...categories.filter((x) => x.id !== c.id), c];
      }
      if (request.method() === 'PATCH')
        categories = categories.map((c) =>
          'eq.' + c.id === url.searchParams.get('id')
            ? { ...c, ...request.postDataJSON() }
            : c,
        );
      response =
        url.searchParams.get('active') === 'eq.true'
          ? categories.filter((c) => c.active !== false)
          : categories;
    } else if (path.endsWith('/orzu_promotions')) {
      if (request.method() === 'POST') {
        const p = request.postDataJSON();
        promotions = [...promotions.filter((x) => x.id !== p.id), p];
      }
      if (request.method() === 'DELETE')
        promotions = promotions.filter(
          (x) => 'eq.' + x.id !== url.searchParams.get('id'),
        );
      if (request.method() === 'PATCH')
        promotions = promotions.map((p) =>
          'eq.' + p.id === url.searchParams.get('id')
            ? { ...p, ...request.postDataJSON() }
            : p,
        );
      response =
        url.searchParams.get('active') === 'eq.true'
          ? promotions.filter((p) => p.active)
          : promotions;
    } else if (path.endsWith('/orzu_review_payment')) {
      const p = request.postDataJSON();
      const o = orders.find((x) => x.id === p.p_id);
      o.payment_status = p.p_confirm ? 'confirmed' : 'rejected';
      o.payment_note = p.p_note;
      response = null;
    } else if (path.endsWith('/orzu_delete_product')) {
      products = products.filter((p) => p.id !== request.postDataJSON().p_id);
      response = null;
    } else if (path.endsWith('/orzu_change_status')) {
      const p = request.postDataJSON();
      const o = orders.find((x) => x.id === p.p_id);
      o.status = p.p_status;
      o.cancel_reason = p.p_reason;
      response = null;
    } else if (path.endsWith('/orzu_prepare_claim'))
      response = '77777777-7777-4777-8777-777777777777';
    else if (path.endsWith('/orzu_claim_guest')) response = null;
    else if (path.endsWith('/orzu_admin_preferences')) {
      if (request.method() === 'PATCH')
        preferences = { ...preferences, ...request.postDataJSON() };
      response = [preferences];
    } else if (path.endsWith('/orzu_orders')) response = orders;
    else if (path.endsWith('/orzu_update_shopper')) {
      const { p_action: a, p_payload: p } = request.postDataJSON();
      if (a === 'cart_delta') {
        const item = products.find((x) => x.id === p.id)!;
        const qty = (shopper.cart.find((x) => x.id === p.id)?.qty || 0) + p.delta;
        if (qty > item.stock)
          return route.fulfill({
            status: 400,
            json: { message: 'Qoldiq yetarli emas.' },
          });
        shopper.cart = [
          ...shopper.cart.filter((x) => x.id !== p.id),
          ...(qty > 0 ? [{ id: p.id, qty }] : []),
        ];
      }
      if (a === 'favorite')
        shopper.favorites = shopper.favorites.includes(p.id)
          ? shopper.favorites.filter((x) => x !== p.id)
          : [...shopper.favorites, p.id];
      if (a === 'checkout') shopper.checkout = p;
      if (a === 'remove') shopper.cart = shopper.cart.filter((x) => x.id !== p.id);
      response = shopper;
    } else if (path.endsWith('/orzu_place_order')) {
      const { p_customer, p_items, p_request_id } = request.postDataJSON();
      const total = p_items.reduce(
        (n: number, row: any) =>
          n + products.find((x) => x.id === row.id)!.price * row.qty,
        0,
      );
      const order = {
        ...p_customer,
        id: '55555555-5555-4555-8555-555555555555',
        tracking_token: p_request_id,
        status: 'new',
        payment_status: 'pending',
        cancel_reason: '',
        items: p_items.map((r: any) => ({
          ...r,
          name: product.name,
          price: product.price,
        })),
        subtotal: total,
        delivery_fee: 0,
        total,
        created_at: new Date().toISOString(),
      };
      orders.push(order);
      shopper.cart = [];
      shopper.tracking_tokens.unshift(p_request_id);
      shopper.request_id = crypto.randomUUID();
      response = order;
    } else if (path.endsWith('/orzu_settings')) {
      if (request.method() === 'PATCH')
        settings = { ...settings, ...request.postDataJSON() };
      response = [settings];
    } else if (path.endsWith('/orzu_is_admin')) response = true;
    else if (path.endsWith('/orzu_my_login')) response = username;
    else if (path.endsWith('/orzu_set_admin_login')) {
      username = request.postDataJSON().p_username;
      response = username;
    } else if (path.endsWith('/orzu_track_order'))
      response = {
        id: product.id,
        status: 'confirmed',
        created_at: '2026-11-27T10:00:00Z',
        cancel_reason: '',
      };
    await route.fulfill({ json: response });
  });
  await page.route('**/functions/v1/admin-auth', async (route) => {
    const data = route.request().postDataJSON();
    if (data.username !== username || data.password !== 'test-password-123')
      return route.fulfill({
        status: 401,
        json: { message: 'Login yoki parol noto‘g‘ri.' },
      });
    await route.fulfill({ json: { access_token: jwt, refresh_token: 'test-refresh' } });
  });
  await page.route('**/functions/v1/reverse-geocode', (route) =>
    route.fulfill({ json: { label: 'Amir Temur xiyoboni, Toshkent' } }),
  );
  await page.route('**/auth/v1/signup**', (route) =>
    route.fulfill({
      json: {
        access_token: jwt,
        refresh_token: 'guest-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        user: { ...user, is_anonymous: !route.request().postDataJSON()?.email },
      },
    }),
  );
  await page.route('**/auth/v1/token**', (route) =>
    route.fulfill({
      json: {
        access_token: jwt,
        refresh_token: 'customer-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        user: { ...user, is_anonymous: false },
      },
    }),
  );
  await page.route('**/storage/v1/**', (route) => {
    if (route.request().url().includes('/object/sign/'))
      return route.fulfill({
        json: { signedURL: '/object/sign/orzu-receipts/test.pdf?token=test' },
      });
    return route.fulfill({ json: { Key: 'orzu-receipts/test.pdf' } });
  });
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: user }));
  await page.route('**/auth/v1/logout**', (route) => route.fulfill({ status: 204 }));
  return {
    errors,
    getSettings: () => settings,
    getShopper: () => shopper,
    getPreferences: () => preferences,
    getOrders: () => orders,
    getPromotions: () => promotions,
    getNotifications: () => notifications,
    getProfile: () => profile,
    events,
  };
}
export async function login(page: Page) {
  await page.goto('/admin');
  await page.getByLabel('Login', { exact: true }).fill('admin');
  await page.getByLabel('Parol', { exact: true }).fill('test-password-123');
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Umumiy ko‘rinish' })).toBeVisible();
}
