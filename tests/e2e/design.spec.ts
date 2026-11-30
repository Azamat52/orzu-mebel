import { test, expect, type Page } from '@playwright/test';
import { mockBackend, login } from './fixtures';

test('storefront theme persists, follows system, and works in another tab', async ({
  page,
  context,
}) => {
  const { errors } = await mockBackend(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(
    page.locator('#catalog').getByRole('heading', { name: 'Zamonaviy divan' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Qorong‘i', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  const other = await context.newPage();
  await mockBackend(other);
  await other.goto('/');
  await page.getByRole('button', { name: 'Yorug‘', exact: true }).click();
  await expect(other.locator('html')).not.toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Tizim', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.screenshot({ path: '/tmp/orzu-storefront-dark.png', fullPage: true });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  expect(errors).toEqual([]);
});

test('username login, settings, logo, and account controls', async ({ page }) => {
  const { errors, getSettings } = await mockBackend(page);
  await login(page);
  await expect(page.getByText('private-admin@example.test')).toHaveCount(0);
  await page.getByRole('link', { name: 'Sozlamalar', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Logotip va brend' })).toBeVisible();
  await page
    .getByLabel('Yoki rasm havolasi')
    .fill('https://images.example.test/logo.png');
  await page.getByRole('button', { name: 'Logotipni saqlash' }).click();
  await expect
    .poll(() => getSettings().logo_url)
    .toBe('https://images.example.test/logo.png');
  await page.getByRole('switch', { name: 'Onlayn buyurtmalarni qabul qilish' }).click();
  await page.getByRole('button', { name: 'Sozlamalarni saqlash' }).click();
  await expect.poll(() => getSettings().accepting_orders).toBe(false);
  expect(getSettings().logo_url).toBe('https://images.example.test/logo.png');
  await page.getByLabel('Login', { exact: true }).fill('new_admin');
  await page.getByLabel('Joriy parol', { exact: true }).first().fill('test-password-123');
  await page.getByRole('button', { name: 'Loginni yangilash' }).click();
  await expect(page.getByText('Login nomi yangilandi.')).toBeVisible();
  await page.screenshot({ path: '/tmp/orzu-settings.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('mobile bottom navigation, dialog dismissal, and reduced motion', async ({
  page,
}) => {
  const { errors } = await mockBackend(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await login(page);
  await expect(
    page.getByRole('navigation', { name: 'Mobil admin bo‘limlari' }),
  ).toBeVisible();
  await page.screenshot({ path: '/tmp/orzu-admin-mobile.png', fullPage: true });
  await page
    .getByRole('navigation', { name: 'Mobil admin bo‘limlari' })
    .getByRole('link', { name: 'Mahsulotlar' })
    .click();
  await page.getByRole('button', { name: 'Mahsulot qo‘shish' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mahsulot qo‘shish' })).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await page.goto('/');
  await expect(
    page.locator('#catalog').getByRole('heading', { name: 'Zamonaviy divan' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Menyu', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Yorug‘', exact: true }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Savatni ochish' }).click();
  await expect(page.getByText('Savat hozircha bo‘sh')).toBeVisible();
  expect(errors).toEqual([]);
});

test('invalid username password stays on login with a useful error', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/admin');
  await page.getByLabel('Login', { exact: true }).fill('admin');
  await page.getByLabel('Parol', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(page.locator('form').getByRole('alert')).toHaveText(
    'Login yoki parol noto‘g‘ri.',
  );
  await expect(page.getByLabel('Login', { exact: true })).toBeEnabled();
});

test('catalog cards reveal with full-size photos and layouts fit narrow screens', async ({
  page,
}) => {
  const { errors } = await mockBackend(page);
  await page.goto('/');
  const card = page.locator('#catalog article.product').first();
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveClass(/reveal-visible/);
  await expect(card).toHaveCSS('opacity', '1');
  const photo = await card.locator('.photo-button').boundingBox();
  expect(photo?.height).toBeGreaterThan(100);
  const container = await page.locator('.site-container').first().boundingBox();
  expect(container?.x).toBeGreaterThan(10);
  await page.screenshot({ path: '/tmp/orzu-catalog.png' });
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  await login(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await page.screenshot({ path: '/tmp/orzu-admin-narrow.png' });
  expect(errors).toEqual([]);
});
