import { test, expect } from '@playwright/test';
import { mockBackend, login } from './fixtures';
function luminance(hex: string) {
  const rgb = hex
    .trim()
    .replace('#', '')
    .match(/.{2}/g)!
    .map((x) => parseInt(x, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
test('brand themes keep readable contrast and scroll progress follows document position and size', async ({
  page,
}) => {
  await mockBackend(page);
  await page.goto('/');
  const progress = page.getByRole('progressbar', { name: 'Sahifa o‘qilish jarayoni' });
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  for (const mode of ['Yorug‘', 'Qorong‘i']) {
    await page.getByRole('button', { name: mode, exact: true }).click();
    const colors = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return Object.fromEntries(
        [
          'primary',
          'primary-foreground',
          'background',
          'foreground',
          'muted-foreground',
          'card',
        ].map((n) => [n, style.getPropertyValue('--' + n).trim()]),
      );
    });
    expect(contrast(colors.primary, colors['primary-foreground'])).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrast(colors.background, colors.foreground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.card, colors['muted-foreground'])).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({
      animations: 'disabled',
      path: mode === 'Yorug‘' ? '/tmp/orzu-red-light.png' : '/tmp/orzu-red-dark.png',
    });
  }
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  );
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  await page.evaluate(() => {
    const extra = document.createElement('div');
    extra.id = 'test-extra-height';
    extra.style.height = '1000px';
    document.body.append(extra);
  });
  await expect
    .poll(async () => Number(await progress.getAttribute('aria-valuenow')))
    .toBeLessThan(100);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await page.goto('/auth');
  const back = page.getByRole('link', { name: 'Do‘konga qaytish', exact: true });
  await expect(back.locator('svg')).toBeVisible();
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await page.screenshot({ path: '/tmp/orzu-red-auth-mobile.png' });
});
test('admin promotion controls have panel padding and reconnect refreshes data', async ({
  page,
}) => {
  const backend = await mockBackend(page);
  await login(page);
  await page.goto('/admin/promotions');
  const panel = page.locator('section.panel').first();
  const input = page.getByLabel('Aksiya qidirish');
  await expect(input).toBeVisible();
  const p = (await panel.boundingBox())!,
    i = (await input.boundingBox())!;
  expect(i.x - p.x).toBeGreaterThanOrEqual(20);
  expect(i.y - p.y).toBeGreaterThanOrEqual(20);
  backend.getPromotions().push({
    id: '99999999-9999-4999-8999-999999999999',
    title: 'Reconnect offer',
    product_id: '11111111-1111-4111-8111-111111111111',
    discount_percent: 10,
    starts_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 86400000).toISOString(),
    active: true,
  });
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('heading', { name: /Reconnect offer/ })).toBeVisible({
    timeout: 4000,
  });
  await page.screenshot({ path: '/tmp/orzu-red-admin.png' });
  expect(backend.errors).toEqual([]);
});
