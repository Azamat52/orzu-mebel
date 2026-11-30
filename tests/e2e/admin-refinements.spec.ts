import { test, expect } from '@playwright/test';
import { login, mockBackend, product } from './fixtures';
test('product deletion confirms, updates catalog, and picker stays horizontal', async ({
  page,
}) => {
  const backend = await mockBackend(page);
  await login(page);
  await page.goto('/admin/promotions');
  await page.getByRole('button', { name: 'Aksiya qo‘shish' }).click();
  const checkbox = page.getByRole('checkbox', {
    name: product.name + ' aksiyaga qo‘shish',
  });
  await expect(checkbox).toBeVisible();
  expect(
    await checkbox.locator('..').evaluate((el) => getComputedStyle(el).display),
  ).toBe('flex');
  await page.goto('/admin/products');
  await page.getByRole('button', { name: product.name + ' o‘chirish' }).click();
  await page.getByRole('button', { name: 'Bekor qilish', exact: true }).click();
  await expect(page.getByText(product.name, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: product.name + ' o‘chirish' }).click();
  await page.getByRole('button', { name: 'O‘chirish', exact: true }).click();
  await expect(page.getByText(product.name, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(product.name, { exact: true })).toHaveCount(0);
  expect(backend.errors).toEqual([]);
});
test('statistics show all-time metrics and stable order number; profile detects address', async ({
  page,
  context,
}) => {
  const order = {
    id: '55555555-5555-4555-8555-555555555555',
    order_number: 12,
    customer: 'Test customer',
    phone: '+998901234567',
    status: 'completed',
    delivery: 'pickup',
    payment_method: 'cash',
    items: [{ id: product.id, name: product.name, price: 100, qty: 2 }],
    total: 200,
    subtotal: 200,
    delivery_fee: 0,
    created_at: '2026-01-01T00:00:00Z',
  };
  const backend = await mockBackend(page, { orders: [order] });
  await login(page);
  await page.goto('/admin/orders');
  await expect(page.getByText('No12', { exact: true })).toBeVisible();
  await page.goto('/admin/statistics?from=2099-01-01');
  await expect(page.locator('input[type=date]')).toHaveCount(0);
  await expect(page.getByText('200 so‘m', { exact: true }).first()).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Buyurtma holatlari diagrammasi' }),
  ).toBeVisible();
  await page.screenshot({ path: '/tmp/orzu-statistics-updated.png', fullPage: true });
  await page.goto('/auth?tab=login');
  await page.getByLabel('Email', { exact: true }).fill('customer@example.test');
  await page.getByLabel('Parol', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/account/profile');
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 41.31, longitude: 69.28 });
  await page.getByRole('button', { name: 'Manzilimni aniqlash' }).click();
  await expect(page.getByLabel('Manzil', { exact: true })).toHaveValue(
    'Amir Temur xiyoboni, Toshkent',
  );
  await page.getByRole('button', { name: 'Profilni saqlash' }).click();
  await expect
    .poll(() => backend.getProfile().address)
    .toBe('Amir Temur xiyoboni, Toshkent');
  await page.goto('/account/orders?filter=history');
  await expect(page.getByText('No12', { exact: true })).toBeVisible();
  expect(backend.errors).toEqual([]);
});
