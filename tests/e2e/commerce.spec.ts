import { test, expect } from '@playwright/test';
import { mockBackend, login, product } from './fixtures';
const order = {
  id: '55555555-5555-4555-8555-555555555555',
  tracking_token: '66666666-6666-4666-8666-666666666666',
  customer: 'Test customer',
  phone: '+998901234567',
  delivery: 'pickup',
  address: 'Test street',
  note: '',
  status: 'new',
  cancel_reason: '',
  items: [{ id: product.id, name: product.name, price: 100, qty: 1 }],
  subtotal: 100,
  delivery_fee: 0,
  total: 100,
  created_at: new Date().toISOString(),
  payment_method: 'card',
  payment_status: 'pending',
  receipt_path: 'test/receipt.pdf',
  location: { lat: 41.3, lng: 69.2 },
  location_name: 'Amir Temur xiyoboni',
};
test('right drawer requires payment confirmation and advances status without select/save', async ({
  page,
}) => {
  const backend = await mockBackend(page, { orders: [{ ...order }] });
  await login(page);
  await page.goto('/admin/orders?order=' + order.id);
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('combobox')).toHaveCount(0);
  const progress = drawer.getByRole('button', { name: 'Tasdiqlandi', exact: true });
  await expect(progress).toBeDisabled();
  await expect(
    drawer.getByRole('link', { name: 'Amir Temur xiyoboni', exact: true }),
  ).toHaveAttribute('href', 'https://www.google.com/maps?q=41.3,69.2');
  await drawer.getByRole('button', { name: 'Tasdiqlash', exact: true }).click();
  await expect(progress).toBeEnabled();
  await progress.click();
  await expect.poll(() => backend.getOrders()[0].status).toBe('confirmed');
  await drawer.getByRole('button', { name: 'Tayyorlanmoqda', exact: true }).click();
  await expect.poll(() => backend.getOrders()[0].status).toBe('preparing');
  await drawer.getByRole('button', { name: 'Olib ketishga tayyor', exact: true }).click();
  await expect.poll(() => backend.getOrders()[0].status).toBe('ready');
  await page.screenshot({ path: '/tmp/orzu-order-drawer.png' });
  const box = await drawer.boundingBox();
  expect(Math.round(box!.x + box!.width)).toBe(page.viewportSize()!.width);
  expect(backend.errors).toEqual([]);
});
test('card checkout shows bank details and requires an uploaded PDF', async ({
  page,
}) => {
  const backend = await mockBackend(page);
  await page.goto('/');
  await page
    .locator('#catalog')
    .getByRole('button', { name: product.name + ' — savatga qo‘shish' })
    .click();
  await page.getByRole('button', { name: 'Savatni ochish' }).click();
  await page.getByLabel('Ismingiz').fill('Test customer');
  await page.getByLabel('Telefon', { exact: true }).fill('+998901234567');
  await page.getByLabel('Qabul qilish usuli').selectOption('pickup');
  await page.getByRole('radio', { name: 'Kartaga o‘tkazma', exact: true }).check();
  await expect(page.getByText('8600 1234 1234 1234')).toBeVisible();
  await page.getByRole('button', { name: 'Buyurtma berish', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'To‘lov chekini yuklang.' }).first(),
  ).toBeVisible();
  await page.getByLabel('To‘lov cheki (rasm yoki PDF, 10 MB gacha)').setInputFiles({
    name: 'receipt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await expect(page.getByText('Chek saqlandi.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Buyurtma berish', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Buyurtma qabul qilindi' }),
  ).toBeVisible();
  expect(backend.getOrders()[0].payment_method).toBe('card');
  expect(backend.getOrders()[0].receipt_path).toMatch(/\.pdf$/);
  expect(backend.errors).toEqual([]);
});
test('promotions save dates and appear on public page with URL search', async ({
  page,
}) => {
  const backend = await mockBackend(page);
  await login(page);
  await page.goto('/admin/promotions');
  await page.getByRole('button', { name: 'Aksiya qo‘shish' }).click();
  await page.getByLabel('Nomi', { exact: true }).fill('Qishki aksiya');
  await page.getByLabel('Chegirma (%)').fill('25');
  await page.getByRole('button', { name: 'Saqlash', exact: true }).click();
  await expect.poll(() => backend.getPromotions().length).toBe(1);
  await page.goto('/promotions');
  await expect(page.getByRole('heading', { name: 'Qishki aksiya' })).toBeVisible();
  await page.getByLabel('Aksiya qidirish').fill('Qishki');
  await expect(page).toHaveURL(/q=Qishki/);
  expect(backend.errors).toEqual([]);
});
test('customer register and login tabs share account flow and preserve cart', async ({
  page,
}) => {
  const backend = await mockBackend(page);
  await page.goto('/');
  await page
    .locator('#catalog')
    .getByRole('button', { name: product.name + ' — savatga qo‘shish' })
    .click();
  await page.goto('/auth?tab=register');
  await expect(page.getByRole('tab', { name: 'Ro‘yxatdan o‘tish' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(
    page.getByRole('button', { name: 'Google bilan ro‘yxatdan o‘tish' }),
  ).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('customer@example.test');
  await page.getByLabel('Parol', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Ro‘yxatdan o‘tish', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.locator('#catalog').getByLabel(product.name + ' savatda 1 dona'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Hisobim', exact: true }).click();
  await page.getByRole('button', { name: 'Chiqish', exact: true }).click();
  await page.goto('/auth?tab=login');
  await expect(page.getByRole('tab', { name: 'Kirish', exact: true })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('customer@example.test');
  await page.getByLabel('Parol', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(backend.errors).toEqual([]);
});

test('WebSocket order event refreshes the admin table before the polling interval', async ({
  page,
}) => {
  const backend = await mockBackend(page, {
    orders: [{ ...order, payment_method: 'cash' }],
  });
  const senders: (() => void)[] = [];
  await page.routeWebSocket('**/realtime/v1/**', (ws) => {
    ws.onMessage((raw) => {
      if (typeof raw !== 'string') return;
      const parsed = JSON.parse(raw);
      const array = Array.isArray(parsed);
      const [joinRef, ref, topic, event, payload] = array
        ? parsed
        : [parsed.join_ref, parsed.ref, parsed.topic, parsed.event, parsed.payload];
      const send = (event: string, payload: unknown) =>
        ws.send(
          JSON.stringify(
            array
              ? [joinRef, ref, topic, event, payload]
              : { join_ref: joinRef, ref, topic, event, payload },
          ),
        );
      if (event === 'phx_join') {
        const bindings = (payload.config?.postgres_changes || []).map(
          (x: any, index: number) => ({ ...x, id: index + 1 }),
        );
        send('phx_reply', { status: 'ok', response: { postgres_changes: bindings } });
        const binding = bindings.find((x: any) => x.table === 'orzu_orders');
        if (binding)
          senders.push(() =>
            send('postgres_changes', {
              ids: [binding.id],
              data: {
                schema: 'public',
                table: 'orzu_orders',
                type: 'UPDATE',
                commit_timestamp: new Date().toISOString(),
                columns: [],
                record: backend.getOrders()[0],
                old_record: { id: order.id },
                errors: null,
              },
            }),
          );
      } else if (event === 'heartbeat') send('phx_reply', { status: 'ok', response: {} });
    });
  });
  await login(page);
  await page.goto('/admin/orders');
  await expect(page.getByRole('cell', { name: 'Yangi', exact: true })).toBeVisible();
  await expect.poll(() => senders.length).toBeGreaterThan(0);
  backend.getOrders()[0].status = 'confirmed';
  senders.forEach((send) => send());
  await expect(page.getByRole('cell', { name: 'Tasdiqlandi', exact: true })).toBeVisible({
    timeout: 4000,
  });
});
