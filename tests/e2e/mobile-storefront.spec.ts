import { expect, test } from '@playwright/test';
import { login, mockBackend } from './fixtures';

for (const width of [320, 390, 639]) {
  test(`mobile shopping navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockBackend(page);
    await page.goto('/');
    const dock = page.getByRole('navigation', { name: 'Do‘kon bo‘limlari' });
    await expect(page.locator('.market-home h1')).toBeVisible();
    for (const section of ['#latest', '#catalog']) {
      const photo = page.locator(section + ' .photo-button img').first();
      await expect(photo).toBeVisible();
      expect((await photo.boundingBox())!.width).toBeLessThanOrEqual(96);
      expect((await photo.boundingBox())!.height).toBeLessThanOrEqual(96);
    }
    await expect(page.locator('#favorites')).toHaveCount(0);
    await dock.getByRole('button', { name: 'Mahsulotlar' }).click();
    await expect(page).toHaveURL(/#catalog$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole('button', { name: /Savatni ochish/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await dock.getByRole('button', { name: 'Biz haqimizda' }).click();
    await expect(page).toHaveURL(/#about$/);
    await dock.getByRole('button', { name: 'Bosh sahifa' }).click();
    await page.locator('.market-offers').click();
    await expect(page).toHaveURL(/\/promotions$/);
  });
}

test('admin tabs fit and return to the themed shop menu', async ({ page }) => {
  await page.setViewportSize({ width: 414, height: 624 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await mockBackend(page);
  await login(page);
  const tabs = page.getByRole('navigation', { name: 'Mobil admin bo‘limlari' });
  await expect(tabs.getByRole('link', { name: 'Mahsulotlar' })).toHaveText('Mahsulotlar');
  expect(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await tabs.getByRole('button', { name: 'Bo‘limlar' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('link', { name: 'Sozlamalar' }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);
  await page.getByRole('link', { name: 'Do‘kon', exact: true }).click();
  await page.getByRole('button', { name: 'Menyu', exact: true }).click();
  for (const theme of ['Yorug‘', 'Qorong‘i']) {
    await sheet.getByRole('button', { name: theme }).click();
    expect(
      await page
        .locator('.storefront')
        .evaluate(
          (el) =>
            getComputedStyle(el).getPropertyValue('--primary') ===
            getComputedStyle(document.documentElement).getPropertyValue('--primary'),
        ),
    ).toBe(true);
  }
  await sheet.getByRole('button', { name: 'Biz haqimizda' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/#about$/);
});

test('product choices stay inside the mobile editor', async ({ page }) => {
  await page.setViewportSize({ width: 414, height: 624 });
  await mockBackend(page);
  await login(page);
  await page
    .getByRole('navigation', { name: 'Mobil admin bo‘limlari' })
    .getByRole('link', { name: 'Mahsulotlar' })
    .click();
  const row = page.locator('.productspage tbody tr').first();
  await expect(row).toBeVisible();
  const cells = await row
    .locator('td')
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
  for (const [i, a] of cells.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.right).toBeLessThanOrEqual(414);
    for (const b of cells.slice(i + 1)) {
      expect(
        a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
      ).toBe(true);
    }
  }
  await page.getByRole('button', { name: 'Mahsulot qo‘shish' }).click();
  const dialog = page.getByRole('dialog');
  for (const name of ['Divanlar', 'Tez kunda', 'Sotuvda mavjud']) {
    const choice = dialog.getByRole('radio', { name, exact: true });
    await choice.check();
    await expect(choice).toBeChecked();
    const bounds = await choice.boundingBox();
    const sheet = await dialog.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(sheet!.x);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(sheet!.x + sheet!.width);
  }
});

test('compact order filters, header logos and tracking tab', async ({ page }) => {
  await page.setViewportSize({ width: 414, height: 624 });
  await mockBackend(page);
  await login(page);
  await page
    .getByRole('navigation', { name: 'Mobil admin bo‘limlari' })
    .getByRole('link', { name: 'Buyurtmalar' })
    .click();
  await expect(page.getByLabel('Buyurtma turi')).toBeVisible();
  const boxes = await page
    .locator('.orders-panel .table-tools > *')
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
  expect(boxes).toHaveLength(3);
  for (const [i, box] of boxes.entries()) {
    expect(box.height).toBeLessThanOrEqual(32);
    expect(box.x).toBe(boxes[0].x);
    if (i) expect(box.top).toBeGreaterThanOrEqual(boxes[i - 1].bottom);
  }
  const shop = page.getByRole('link', { name: 'Do‘kon', exact: true });
  await expect(shop.locator('[data-brand-logo]')).toBeVisible();
  await shop.click();
  await expect(page.locator('.storefront > header [data-brand-logo]').first()).toBeVisible();
  await page
    .locator('.mobile-dock')
    .getByRole('button', { name: 'Buyurtmani kuzatish' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Buyurtmani kuzatish' })).toBeVisible();
});
