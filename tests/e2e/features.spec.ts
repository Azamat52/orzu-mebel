import { test, expect } from '@playwright/test';
import { mockBackend, login, product } from './fixtures';

test('stock error, quantity controls, DB cart/favorites persistence and pickup checkout', async ({
  page,
}) => {
  const backend = await mockBackend(page, { stock: 1 });
  await page.goto('/');
  const catalog = page.locator('#catalog');
  await catalog
    .getByRole('button', { name: `${product.name} — savatga qo‘shish` })
    .click();
  await expect(catalog.getByLabel(`${product.name} savatda 1 dona`)).toBeVisible();
  await catalog.getByRole('button', { name: `${product.name} ko‘paytirish` }).click();
  await expect(
    page.getByText('Qoldiq yetarli emas. Mavjud: 1 dona', { exact: true }),
  ).toBeVisible();
  expect(backend.getShopper().cart[0].qty).toBe(1);
  await catalog.getByRole('button', { name: `${product.name} — sevimli` }).click();
  await expect.poll(() => backend.getShopper().favorites.length).toBe(1);
  await page.reload();
  await expect(catalog.getByLabel(`${product.name} savatda 1 dona`)).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter(
        (k) =>
          !k.includes('auth-token') && !k.includes('shop-session') && k !== 'orzu-theme',
      ),
    ),
  ).toEqual([]);
  await page.getByRole('button', { name: 'Savatni ochish' }).click();
  await page.getByLabel('Ismingiz').fill('Test customer');
  await page.getByLabel('Telefon', { exact: true }).fill('+998901234567');
  await page.getByLabel('Qabul qilish usuli').selectOption('pickup');
  await page.getByLabel('Izoh', { exact: true }).fill('Test');
  await page.getByRole('heading', { name: 'Buyurtma ma’lumotlari' }).click();
  await expect.poll(() => backend.getShopper().checkout.customer).toBe('Test customer');
  await page.getByRole('button', { name: 'Buyurtma berish', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Buyurtma qabul qilindi' }),
  ).toBeVisible();
  expect(backend.getOrders()[0].delivery).toBe('pickup');
  expect(backend.getShopper().cart).toEqual([]);
  expect(backend.errors).toEqual([]);
});

test('URL filters survive refresh/back and navbar observer updates hash', async ({
  page,
}) => {
  await mockBackend(page);
  await page.goto('/?q=divan&sort=low#catalog');
  await expect(page.getByLabel('Mebel qidirish')).toHaveValue('divan');
  await expect(page.getByLabel('Saralash')).toHaveValue('low');
  await page.getByLabel('Mebel qidirish').fill('missing');
  await expect(page).toHaveURL(/q=missing/);
  await page.reload();
  await expect(page.getByLabel('Mebel qidirish')).toHaveValue('missing');
  await page.getByRole('button', { name: 'Filtrlarni tozalash' }).click();
  await page
    .getByRole('navigation', { name: 'Asosiy navigatsiya' })
    .getByRole('button', { name: 'Biz haqimizda' })
    .click();
  await expect(page).toHaveURL(/#about$/);
  await expect(
    page
      .getByRole('navigation', { name: 'Asosiy navigatsiya' })
      .getByRole('button', { name: 'Biz haqimizda' }),
  ).toHaveAttribute('aria-current', 'location');
  await page.locator('#catalog').scrollIntoViewIfNeeded();
  await expect(page).toHaveURL(/#catalog$/);
});

test('newest carousel is limited to four and admin category search is URL-backed', async ({
  page,
}) => {
  const products = Array.from({ length: 7 }, (_, i) => ({
    ...product,
    id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
    name: `Product ${i}`,
    created_at: `2026-11-${String(20 + i).padStart(2, '0')}T10:00:00Z`,
  }));
  await mockBackend(page, { products });
  await page.goto('/');
  await expect(page.locator('#latest article')).toHaveCount(4);
  await expect(page.locator('#latest article').first()).toContainText('Product 6');
  await login(page);
  await page
    .getByRole('navigation', { name: 'Admin bo‘limlari' })
    .getByRole('link', { name: 'Kategoriyalar' })
    .click();
  await page.getByRole('button', { name: 'Kategoriya qo‘shish' }).click();
  await page.getByLabel('Nomi', { exact: true }).fill('Stollar');
  await page.getByRole('button', { name: 'Saqlash', exact: true }).click();
  await expect(page.getByText('Stollar', { exact: true })).toBeVisible();
  await page.getByLabel('Qidirish', { exact: true }).fill('Stollar');
  await expect(page).toHaveURL(/q=Stollar/);
  await page.reload();
  await expect(page.getByLabel('Qidirish', { exact: true })).toHaveValue('Stollar');
  await page
    .getByRole('navigation', { name: 'Admin bo‘limlari' })
    .getByRole('link', { name: 'Statistika' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Statistika', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Buyurtma turi').selectOption('pickup');
  await expect(page).toHaveURL(/delivery=pickup/);
});

test('location success persists coordinates; denied permission gives an error toast', async ({
  page,
  context,
}) => {
  const backend = await mockBackend(page);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 41.31, longitude: 69.28 });
  await page.goto('/');
  await page
    .locator('#catalog')
    .getByRole('button', { name: `${product.name} — savatga qo‘shish` })
    .click();
  await page.getByRole('button', { name: 'Savatni ochish' }).click();
  await page.getByRole('button', { name: 'Manzilimni aniqlash' }).click();
  await expect(page.getByLabel('Manzil', { exact: true })).toHaveValue(
    'Amir Temur xiyoboni, Toshkent',
  );
  await expect
    .poll(() => backend.getShopper().checkout.location)
    .toEqual({ lat: 41.31, lng: 69.28 });
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (_success, error) =>
      error?.({
        code: 1,
        message: 'Denied',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
  });
  await page.getByRole('button', { name: 'Manzilimni aniqlash' }).click();
  await expect(
    page.getByText('Joylashuvga ruxsat berilmadi. Manzilni qo‘lda kiriting.', {
      exact: true,
    }),
  ).toBeVisible();
});
