import { test, expect } from '@playwright/test';
import { login, mockBackend } from './fixtures';
async function customerLogin(page: import('@playwright/test').Page) {
  await page.goto('/auth?tab=login');
  await page.getByLabel('Email', { exact: true }).fill('customer@example.test');
  await page.getByLabel('Parol', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/account/profile');
}
test('admin route guard uses login URL, restores destination, and protects back after logout', async ({
  page,
}) => {
  await mockBackend(page);
  await page.goto('/admin/products?q=divan');
  await expect(page).toHaveURL(/\/admin\/login\?next=/);
  await page.getByLabel('Login', { exact: true }).fill('admin');
  await page.getByLabel('Parol', { exact: true }).fill('test-password-123');
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/products\?q=divan$/);
  await expect(
    page.getByRole('heading', { name: 'Mahsulotlar', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Chiqish', exact: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto('/admin/orders');
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole('heading', { name: 'Xush kelibsiz.' })).toBeVisible();
});
test('hero clears hash and active section; customer auth defaults to register with Google first', async ({
  page,
}) => {
  await mockBackend(page);
  await page.goto('/#catalog');
  await expect(page).toHaveURL(/#catalog$/);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.getElementById('catalog')?.getBoundingClientRect().top ?? 10000,
      ),
    )
    .toBeLessThan(200);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page).toHaveURL('http://127.0.0.1:4178/');
  await expect(
    page
      .getByRole('navigation', { name: 'Asosiy navigatsiya' })
      .locator('[aria-current="location"]'),
  ).toHaveCount(0);
  await page.goto('/auth');
  await expect(page.getByRole('tab', { name: 'Ro‘yxatdan o‘tish' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const google = page.getByRole('button', { name: 'Google bilan ro‘yxatdan o‘tish' });
  await expect(google.locator('svg')).toBeVisible();
  await expect(page.getByPlaceholder('siz@example.com')).toBeVisible();
  await expect(page.getByPlaceholder('Kamida 8 belgili parol')).toBeVisible();
  expect((await google.boundingBox())!.y).toBeLessThan(
    (await page.getByLabel('Email', { exact: true }).boundingBox())!.y,
  );
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await page.screenshot({ path: '/tmp/orzu-register-mobile.png' });
  await page.goto('/account/orders');
  await expect(page).toHaveURL(/\/auth\?tab=login&next=/);
});
test('notification badge, per-item/all read, profile persistence, and active order filter', async ({
  page,
}) => {
  const notifications = ['product', 'promotion', 'order'].map((kind, i) => ({
    id: `99999999-9999-4999-8999-${String(i).padStart(12, '0')}`,
    kind,
    title: ['Yangi mahsulot', 'Yangi aksiya', 'Buyurtma tasdiqlandi'][i],
    body: 'Test xabar',
    href: kind === 'order' ? '/account/orders' : '/promotions',
    created_at: new Date().toISOString(),
    read_at: null,
  }));
  const backend = await mockBackend(page, { notifications });
  await customerLogin(page);
  await page.getByLabel('Ismingiz', { exact: true }).fill('Azamat');
  await page.getByRole('button', { name: 'Profilni saqlash' }).click();
  await expect.poll(() => backend.getProfile()?.name).toBe('Azamat');
  await page.reload();
  await expect(page.getByLabel('Ismingiz', { exact: true })).toHaveValue('Azamat');
  await expect(page.getByLabel('3 ta o‘qilmagan bildirishnoma')).toBeVisible();
  await page.getByRole('link', { name: /Xabarlar/ }).click();
  await expect(page).toHaveURL(/\/account\/notifications$/);
  await page
    .getByRole('button', { name: 'O‘qilgan deb belgilash', exact: true })
    .first()
    .click();
  await expect(page.getByLabel('2 ta o‘qilmagan bildirishnoma')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('2 ta o‘qilmagan bildirishnoma')).toBeVisible();
  await page.getByRole('button', { name: 'Barchasini o‘qilgan qilish' }).click();
  await expect(page.getByLabel(/ta o‘qilmagan bildirishnoma/)).toHaveCount(0);
  expect(backend.getNotifications().every((n) => !!n.read_at)).toBe(true);
  await page.getByRole('link', { name: 'Buyurtmalar', exact: true }).click();
  await page.getByRole('button', { name: /Yakunlangan/ }).click();
  await expect(page).toHaveURL(/filter=history/);
  await page.reload();
  await expect(page.getByRole('button', { name: /Yakunlangan/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(backend.errors).toEqual([]);
});
test('admin sound activation persists preference and a new order plays even if desktop notification throws', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).__tones = 0;
    class FakeAudio {
      state = 'suspended';
      currentTime = 0;
      destination = {};
      async resume() {
        this.state = 'running';
      }
      createOscillator() {
        return {
          frequency: { value: 0 },
          connect() {},
          disconnect() {},
          start() {
            (window as any).__tones++;
          },
          stop() {},
          onended: null,
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
          disconnect() {},
        };
      }
    }
    (window as any).AudioContext = FakeAudio;
    (window as any).Notification = class {
      static permission = 'granted';
      constructor() {
        throw new Error('Unsupported desktop notification');
      }
    };
  });
  await page.clock.install();
  const backend = await mockBackend(page);
  await login(page);
  await page.getByRole('button', { name: 'Ovozni yoqish', exact: true }).click();
  await expect.poll(() => backend.getPreferences().sound_enabled).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__tones)).toBe(3);
  backend.events.push({
    id: 1,
    order_id: '55555555-5555-4555-8555-555555555555',
    status: 'new',
    created_at: new Date().toISOString(),
  });
  await page.clock.fastForward(11000);
  await expect(page.getByText('Yangi buyurtma keldi', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__tones)).toBe(6);
  await page.clock.fastForward(11000);
  expect(await page.evaluate(() => (window as any).__tones)).toBe(6);
  expect(backend.errors).toEqual([]);
});

test('profile hover menu saves detected location and supports escape and touch click', async ({
  page,
  context,
}) => {
  const backend = await mockBackend(page);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 41.31, longitude: 69.28 });
  await page.goto('/auth?tab=login');
  await page.getByLabel('Email', { exact: true }).fill('customer@example.test');
  await page.getByLabel('Parol', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  const profile = page.getByRole('button', { name: 'Hisobim', exact: true });
  await profile.hover();
  await expect(page.getByRole('link', { name: 'Profil', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Manzilimni aniqlash' }).click();
  await expect
    .poll(() => backend.getShopper().checkout.location)
    .toEqual({ lat: 41.31, lng: 69.28 });
  await page.keyboard.press('Escape');
  await expect(profile).toHaveAttribute('aria-expanded', 'false');
  await profile.press('Enter');
  await expect(profile).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('link', { name: 'Buyurtmalar', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/orders$/);
  expect(backend.errors).toEqual([]);
});

test('floating admin shortcut opens the protected panel from storefront', async ({
  page,
}) => {
  await mockBackend(page);
  await page.goto('/');
  const shortcut = page.getByRole('link', { name: 'Admin panel', exact: true });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shortcut.click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole('heading', { name: 'Xush kelibsiz.' })).toBeVisible();
});

test('customer retains the compact storefront after login on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 414, height: 624 });
  await mockBackend(page);
  await customerLogin(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Hisobim', exact: true })).toBeVisible();
  await expect(page.locator('.market-home h1')).toBeVisible();
  await expect(page.locator('.hero')).toBeHidden();
  await expect(page.locator('.admin-shortcut')).toBeHidden();
  await page.getByRole('button', { name: 'Menyu', exact: true }).click();
  await expect(
    page.getByRole('dialog').getByRole('link', { name: 'Hisobim' }),
  ).toHaveAttribute('href', '/account/profile');
  await page.keyboard.press('Escape');
  await page.locator('.mobile-dock').getByRole('button', { name: 'Mahsulotlar' }).click();
  const photo = page.locator('#catalog .photo-button img').first();
  await expect(photo).toBeVisible();
  expect((await photo.boundingBox())!.width).toBeLessThanOrEqual(96);
  await page
    .locator('.mobile-dock')
    .getByRole('button', { name: 'Buyurtmani kuzatish' })
    .click();
  await expect(page.getByRole('dialog', { name: 'Buyurtmani kuzatish' })).toBeVisible();
});
