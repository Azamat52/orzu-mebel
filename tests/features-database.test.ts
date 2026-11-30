import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('persistent shopping, owner isolation, stock limits, schedules and pickup transitions', async () => {
  const db = new PGlite();
  const admin = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    guest = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    other = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    product = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;`,
    );
    for (const file of [
      'orzu-schema.sql',
      'orzu-design-upgrade.sql',
      'orzu-features-upgrade.sql',
      'orzu-features-upgrade.sql',
    ])
      await db.exec(
        await readFile(new URL('../supabase/' + file, import.meta.url), 'utf8'),
      );
    await db.exec(
      `insert into auth.users values('${admin}'),('${guest}'),('${other}');insert into public.orzu_admins values('${admin}');insert into public.orzu_categories(name) values('Divanlar');insert into public.orzu_products(id,name,category,price,stock) values('${product}','Test divan','Divanlar',100,1);update public.orzu_settings set accepting_orders=true;`,
    );
    async function asUser(id: string) {
      await db.exec(
        `reset role;select set_config('request.jwt.claim.sub','${id}',false);set role authenticated;`,
      );
    }
    async function state(action = 'read', payload: unknown = {}) {
      return (
        await db.query<{ v: any }>('select public.orzu_update_shopper($1,$2::jsonb) v', [
          action,
          JSON.stringify(payload),
        ])
      ).rows[0].v;
    }
    await asUser(guest);
    let saved = await state('cart_delta', { id: product, delta: 1 });
    assert.deepEqual(saved.cart, [{ id: product, qty: 1 }]);
    await assert.rejects(state('cart_delta', { id: product, delta: 1 }), /Qoldiq/);
    await state('favorite', { id: product });
    const checkout = {
      customer: 'Test guest',
      phone: '+998901234567',
      address: 'Test street',
      delivery: 'pickup',
      note: '',
      location: { lat: 41.3, lng: 69.2 },
    };
    saved = await state('checkout', checkout);
    assert.equal(saved.checkout.location.lat, 41.3);
    assert.deepEqual((await state()).favorites, [product]);
    await asUser(other);
    assert.equal(
      (await db.query('select * from public.orzu_shopper_state')).rows.length,
      0,
    );
    await assert.rejects(
      db.query(`insert into public.orzu_categories(name) values('Unauthorized')`),
      /row-level security/,
    );
    await asUser(guest);
    const requestId = saved.request_id;
    const place = () =>
      db.query<{ v: any }>(
        'select public.orzu_place_order($1::jsonb,$2::jsonb,$3::uuid) v',
        [JSON.stringify(checkout), JSON.stringify([{ id: product, qty: 1 }]), requestId],
      );
    const order = (await place()).rows[0].v;
    assert.equal(order.delivery_fee, 0);
    assert.equal(order.user_id, guest);
    assert.equal((await state()).cart.length, 0);
    assert.equal((await state()).tracking_tokens[0], requestId);
    assert.equal((await place()).rows[0].v.id, order.id);
    await asUser(other);
    await assert.rejects(place(), /Buyurtma kodi/);
    await asUser(admin);
    for (const status of ['confirmed', 'preparing'])
      await db.query('select public.orzu_change_status($1,$2)', [order.id, status]);
    await assert.rejects(
      db.query('select public.orzu_change_status($1,$2)', [order.id, 'shipping']),
      /holatga/,
    );
    await db.query('select public.orzu_change_status($1,$2)', [order.id, 'ready']);
    await db.query('select public.orzu_change_status($1,$2,$3)', [
      order.id,
      'cancelled',
      'Test cancellation',
    ]);
    assert.equal(
      (await db.query<{ stock: number }>('select stock from public.orzu_products'))
        .rows[0].stock,
      1,
    );
    await assert.rejects(
      db.query('select public.orzu_change_status($1,$2,$3)', [
        order.id,
        'cancelled',
        'Again',
      ]),
      /holatga/,
    );
    assert.equal(
      (await db.query('select * from public.orzu_order_events')).rows.length,
      5,
    );
    await db.exec(
      "update public.orzu_settings set hours_enabled=true,opening_time='22:00',closing_time='06:00';",
    );
    assert.equal(
      (
        await db.query<{ v: boolean }>(
          "select public.orzu_shop_open('2026-11-27 18:00:00+00') v",
        )
      ).rows[0].v,
      true,
    );
    assert.equal(
      (
        await db.query<{ v: boolean }>(
          "select public.orzu_shop_open('2026-11-27 07:00:00+00') v",
        )
      ).rows[0].v,
      false,
    );
    await db.exec('update public.orzu_settings set accepting_orders=false;');
    await asUser(guest);
    saved = await state('cart_delta', { id: product, delta: 1 });
    await assert.rejects(
      db.query('select public.orzu_place_order($1::jsonb,$2::jsonb,$3::uuid)', [
        JSON.stringify(checkout),
        JSON.stringify(saved.cart),
        saved.request_id,
      ]),
      /qabul/,
    );
    await asUser(admin);
    await db.exec(
      "update public.orzu_categories set name='Yangi nom' where name='Divanlar';",
    );
    assert.equal(
      (await db.query<{ category: string }>('select category from public.orzu_products'))
        .rows[0].category,
      'Yangi nom',
    );
    await assert.rejects(db.exec('delete from public.orzu_categories'), /foreign key/);
  } finally {
    await db.close();
  }
});
