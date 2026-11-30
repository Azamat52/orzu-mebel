import { test, expect } from '@playwright/test';
import { login, mockBackend, product } from './fixtures';
test('visibility eye controls toggle categories/products/promotions and stay saved', async ({
  page,
}) => {
  const backend = await mockBackend(page);
  await login(page);
  await page.goto('/admin/categories');
  await page.getByRole('button', { name: 'Divanlar yashirish', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Divanlar ko‘rsatish', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Divanlar ko‘rsatish', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Divanlar ko‘rsatish', exact: true }).click();
  await page.goto('/admin/products');
  await page
    .getByRole('button', { name: product.name + ' yashirish', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: product.name + ' ko‘rsatish', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await page
    .getByRole('button', { name: product.name + ' ko‘rsatish', exact: true })
    .click();
  backend.getPromotions().push({
    id: '99999999-9999-4999-8999-999999999999',
    title: 'Summer sale',
    product_id: product.id,
    discount_percent: 10,
    starts_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 86400000).toISOString(),
    active: true,
  });
  await page.goto('/admin/promotions');
  await page.getByRole('button', { name: 'Summer sale yashirish', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Summer sale ko‘rsatish', exact: true }),
  ).toBeVisible();
  await page.goto('/promotions');
  await expect(
    page.getByRole('heading', { name: 'Summer sale', exact: true }),
  ).toHaveCount(0);
  expect(backend.errors).toEqual([]);
});
test('fixed discounts can target upcoming products and countdown transitions from soon to active to ended', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-01T00:00:00Z') });
  const backend = await mockBackend(page, {
    products: [
      product,
      {
        ...product,
        id: '88888888-8888-4888-8888-888888888888',
        name: 'Future sofa',
        availability: 'upcoming',
      },
    ],
  });
  await login(page);
  await page.goto('/admin/promotions');
  await page.getByRole('button', { name: 'Aksiya qo‘shish' }).click();
  await page.getByLabel('Nomi', { exact: true }).fill('Fixed offer');
  await page.getByLabel('Tavsif', { exact: true }).fill('Special offer description');
  await page
    .getByLabel('Aksiya rasmi', { exact: true })
    .fill('https://example.test/offer.jpg');
  await page
    .getByRole('checkbox', { name: 'Future sofa aksiyaga qo‘shish', exact: true })
    .check();
  await page
    .getByRole('combobox', { name: 'Aksiya turi', exact: true })
    .selectOption('fixed');
  await page.getByLabel('Chegirma (so‘m)').fill('500000');
  await page.getByRole('button', { name: 'Saqlash', exact: true }).click();
  await expect.poll(() => backend.getPromotions()[0]?.discount_type).toBe('fixed');
  const offer = backend.getPromotions()[0];
  expect(offer.description).toBe('Special offer description');
  expect(offer.image).toBe('https://example.test/offer.jpg');
  await page.clock.setSystemTime(new Date('2026-12-01T00:00:00Z'));
  offer.starts_at = '2026-12-01T00:00:10Z';
  offer.ends_at = '2026-12-01T00:00:20Z';
  await page.goto('/admin/promotions');
  await expect(page.locator('[data-phase="upcoming"]')).toBeVisible();
  await page.clock.fastForward(11000);
  await expect(page.locator('[data-phase="active"]')).toBeVisible();
  await page.clock.fastForward(10000);
  await expect(page.locator('[data-phase="ended"]')).toBeVisible();
  await page.goto('/promotions');
  await expect(
    page.getByRole('heading', { name: 'Fixed offer', exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-phase]')).toHaveCount(0);
  expect(offer.product_ids).toContain('88888888-8888-4888-8888-888888888888');
  expect(offer.product_ids).toContain(product.id);
  await page.goto('/?q=Future#catalog');
  await expect(
    page.locator('#catalog').getByRole('button', { name: 'Tez kunda', exact: true }),
  ).toBeDisabled();
  expect(backend.errors).toEqual([]);
});

test('product and promotion detail URLs keep modals and survive refresh', async ({
  page,
}) => {
  const backend = await mockBackend(page);
  backend.getPromotions().push({
    id: '99999999-9999-4999-8999-999999999999',
    title: 'Picture offer',
    product_id: product.id,
    discount_percent: 10,
    starts_at: new Date(Date.now() - 86400000).toISOString(),
    ends_at: new Date(Date.now() + 86400000).toISOString(),
    active: true,
    image: product.image,
    description: 'Special furniture offer',
  });
  await page.goto('/?q=Zamonaviy#catalog');
  await page
    .locator('#catalog')
    .getByRole('button', { name: product.name + ' tafsilotlari' })
    .click();
  await expect(page).toHaveURL(new RegExp('/productdetail/' + product.id));
  await expect(page.getByRole('dialog', { name: product.name })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/q=Zamonaviy/);
  await page.goto('/productdetail/' + product.id);
  await page.reload();
  await expect(page.getByRole('dialog', { name: product.name })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/promotions');
  await page.getByRole('link', { name: 'Picture offer', exact: true }).last().click();
  await expect(page).toHaveURL(/\/promotiondetail\//);
  await expect(page.getByRole('dialog', { name: 'Picture offer' })).toBeVisible();
  await expect(
    page.getByText('Special furniture offer', { exact: true }).last(),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Picture offer' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: '/tmp/orzu-promotion-modal-mobile.png' });
  await page.goto('/productdetail/not-a-real-id');
  await expect(page.getByText('Topilmadi yoki yashirilgan')).toBeVisible();
  expect(backend.errors).toEqual([]);
});
