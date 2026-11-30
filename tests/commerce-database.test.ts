import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
test('commerce: receipt privacy, payment review, scheduled prices and guest transfer', async () => {
  const db = new PGlite();
  const admin = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    guest = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    other = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    product = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean not null default false);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated,service_role;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;`);
    for (const file of [
      'orzu-schema.sql',
      'orzu-design-upgrade.sql',
      'orzu-features-upgrade.sql',
      'orzu-commerce-upgrade.sql',
      'orzu-commerce-upgrade.sql',
      'orzu-notifications-upgrade.sql',
      'orzu-notifications-upgrade.sql',
      'orzu-promotion-types-upgrade.sql',
      'orzu-promotion-media-upgrade.sql',
      'orzu-promotion-types-upgrade.sql',
      'orzu-promotion-media-upgrade.sql',
      'orzu-promotion-products-upgrade.sql',
      'orzu-promotion-products-upgrade.sql',
      'orzu-admin-refinements-upgrade.sql',
      'orzu-admin-refinements-upgrade.sql',
      'orzu-customer-number-and-offers.sql',
    ])
      await db.exec(
        await readFile(new URL('../supabase/' + file, import.meta.url), 'utf8'),
      );
    await db.exec(`insert into auth.users values('${admin}',false),('${guest}',true),('${other}',false);
 insert into public.orzu_admins values('${admin}');insert into public.orzu_categories(name) values('Divan');
 insert into public.orzu_products(id,name,category,price,stock) values('${product}','Divan','Divan',1000,8);
 update public.orzu_settings set accepting_orders=true,payment_card_number='8600123412341234';
 insert into public.orzu_promotions(title,product_id,discount_percent,starts_at,ends_at) values
 ('Active','${product}',20,now()-interval '1 hour',now()+interval '1 hour'),
 ('Future','${product}',70,now()+interval '1 day',now()+interval '2 days'),
 ('Expired','${product}',80,now()-interval '2 days',now()-interval '1 day');`);
    async function asUser(id: string) {
      await db.exec(
        `reset role;select set_config('request.jwt.claim.sub','${id}',false);set role authenticated;`,
      );
    }
    const state = async (action = 'read', payload: unknown = {}) =>
      (
        await db.query<{ v: any }>('select public.orzu_update_shopper($1,$2) v', [
          action,
          JSON.stringify(payload),
        ])
      ).rows[0].v;
    await asUser(guest);
    const feed = async (filter = 'all') =>
      (
        await db.query<{ v: any }>('select public.orzu_notification_feed($1,1) v', [
          filter,
        ])
      ).rows[0].v;
    assert.equal((await feed()).unread, 3); // Product + active/future promotions; no expired notice.
    await db.query('select public.orzu_mark_notifications(null)');
    assert.equal((await feed()).unread, 0);
    await asUser(other);
    assert.equal((await feed()).unread, 3);
    await assert.rejects(
      db.query(
        'insert into public.orzu_notification_reads(user_id,notification_id) select $1,id from public.orzu_notifications',
        [guest],
      ),
      /permission denied/,
    );
    await db.query('insert into public.orzu_profiles(user_id,name) values($1,$2)', [
      other,
      'Customer',
    ]);
    await asUser(guest);
    assert.equal((await db.query('select * from public.orzu_profiles')).rows.length, 0);
    await assert.rejects(
      db.query('insert into public.orzu_profiles(user_id,name) values($1,$2)', [
        admin,
        'Fake',
      ]),
      /row-level/,
    );
    assert.equal(
      (
        await db.query<{ v: number }>('select public.orzu_sale_price($1,1000) v', [
          product,
        ])
      ).rows[0].v,
      800,
    );
    const input = {
      customer: 'Test user',
      phone: '+998901234567',
      delivery: 'pickup',
      address: '',
      note: '',
      payment_method: 'card',
      location: { lat: 41, lng: 69 },
      location_name: 'Test square',
    };
    const saved = await state('cart_delta', { id: product, delta: 1 });
    const place = async (customer: unknown = input) =>
      (
        await db.query<{ v: any }>('select public.orzu_place_order($1,$2,$3) v', [
          JSON.stringify(customer),
          JSON.stringify(saved.cart),
          saved.request_id,
        ])
      ).rows[0].v;
    await assert.rejects(place(), /chekini/);
    await assert.rejects(
      db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [
        'orzu-receipts',
        other + '/fake.pdf',
      ]),
      /row-level/,
    );
    const path = guest + '/receipt.pdf';
    await db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [
      'orzu-receipts',
      path,
    ]);
    const order = await place({ ...input, receipt_path: path });
    assert.equal(order.total, 800);
    assert.equal((await feed('unread')).items[0].kind, 'order');
    const privateId = (await feed('unread')).items[0].id;
    await asUser(other);
    await db.query('select public.orzu_mark_notifications($1)', [privateId]);
    assert.equal(
      (await feed()).items.some((n: any) => n.id === privateId),
      false,
    );
    await asUser(guest);
    assert.equal(order.payment_status, 'pending');
    assert.equal(order.location_name, 'Test square');
    assert.equal((await place({ ...input, receipt_path: path })).id, order.id);
    await assert.rejects(
      db.query('select public.orzu_review_payment($1,true)', [order.id]),
      /Administrator/,
    );
    await asUser(other);
    assert.equal((await db.query('select * from public.orzu_orders')).rows.length, 0);
    assert.equal((await db.query('select * from storage.objects')).rows.length, 0);
    await asUser(admin);
    assert.equal((await db.query('select * from storage.objects')).rows.length, 1);
    await assert.rejects(
      db.query('select public.orzu_change_status($1,$2)', [order.id, 'confirmed']),
      /Avval/,
    );
    await db.query('select public.orzu_review_payment($1,false,$2)', [
      order.id,
      'Chek noto‘g‘ri',
    ]);
    await assert.rejects(
      db.query('select public.orzu_review_payment($1,true)', [order.id]),
      /allaqachon/,
    );
    await asUser(guest);
    const second = guest + '/new.jpg';
    await db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [
      'orzu-receipts',
      second,
    ]);
    await db.query('select public.orzu_resubmit_receipt($1,$2)', [order.id, second]);
    await asUser(admin);
    await db.query('select public.orzu_review_payment($1,true)', [order.id]);
    await db.query('select public.orzu_change_status($1,$2)', [order.id, 'confirmed']);
    await assert.rejects(
      db.query('select public.orzu_change_status($1,$2)', [order.id, 'completed']),
      /holatga/,
    );
    await asUser(guest);
    await state('cart_delta', { id: product, delta: 1 });
    const claim = (await db.query<{ v: string }>('select public.orzu_prepare_claim() v'))
      .rows[0].v;
    await asUser(other);
    await db.query('select public.orzu_claim_guest($1)', [claim]);
    assert.equal((await state()).cart[0].qty, 1);
    assert.ok((await feed()).items.some((n: any) => n.kind === 'order'));
    assert.equal((await db.query('select * from public.orzu_orders')).rows.length, 1);
    await db.query('select public.orzu_claim_guest($1)', [claim]);
    assert.equal((await state()).cart[0].qty, 1);
    await asUser(guest);
    assert.equal((await db.query('select * from public.orzu_orders')).rows.length, 0);
    await assert.rejects(
      db.query('select public.orzu_geocode_slot()'),
      /permission denied/,
    );
    await asUser(admin);
    await db.query(
      "insert into public.orzu_promotions(title,product_id,discount_type,discount_percent,discount_amount,starts_at,ends_at) values('Fixed discount',$1,'fixed',10,350,now()-interval '1 hour',now()+interval '1 hour')",
      [product],
    );
    await asUser(guest);
    assert.equal(
      (
        await db.query<{ v: number }>('select public.orzu_sale_price($1,1000) v', [
          product,
        ])
      ).rows[0].v,
      650,
    );
    assert.ok(
      (await feed()).items.some((n: any) => n.body === 'Fixed discount · 350 so‘m'),
    );
    await asUser(admin);
    await db.query(
      "update public.orzu_products set availability='upcoming' where id=$1",
      [product],
    );
    await asUser(guest);
    await assert.rejects(state('cart_delta', { id: product, delta: 1 }), /sotuvda/);
    const futureRequest = (await state()).request_id;
    await assert.rejects(
      db.query('select public.orzu_place_order($1,$2,$3)', [
        JSON.stringify({ ...input, payment_method: 'cash' }),
        JSON.stringify([{ id: product, qty: 1 }]),
        futureRequest,
      ]),
      /sotuvda/,
    );
    assert.equal((await db.query('select public.orzu_catalog()')).rows.length, 1);
    await asUser(admin);
    await db.exec(
      "update public.orzu_products set availability='available';update public.orzu_categories set active=false;",
    );
    await asUser(guest);
    assert.equal((await db.query('select * from public.orzu_products')).rows.length, 0);
    assert.equal((await db.query('select * from public.orzu_promotions')).rows.length, 0);
    assert.equal((await db.query('select public.orzu_catalog()')).rows.length, 0);
    await assert.rejects(state('cart_delta', { id: product, delta: 1 }), /sotuvda/);
    await asUser(admin);
    await db.exec('update public.orzu_categories set active=true;');
    await asUser(guest);
    const ready = await state('cart_delta', { id: product, delta: 1 });
    const discounted = (
      await db.query<{ v: any }>('select public.orzu_place_order($1,$2,$3) v', [
        JSON.stringify({ ...input, payment_method: 'cash' }),
        JSON.stringify(ready.cart),
        ready.request_id,
      ])
    ).rows[0].v;
    assert.equal(discounted.total, 650);
    await asUser(admin);
    const extraProduct = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    await db.query(
      "insert into public.orzu_products(id,name,category,price,stock) values($1,'Second sofa','Divan',2000,5)",
      [extraProduct],
    );
    await db.query(
      "update public.orzu_promotions set product_ids=ARRAY[product_id,$1::uuid] where title='Fixed discount'",
      [extraProduct],
    );
    await asUser(guest);
    assert.equal(
      (
        await db.query<{ price: number }>(
          'select public.orzu_sale_price($1,2000) price',
          [extraProduct],
        )
      ).rows[0].price,
      1650,
    );
    const extraProductCart = await state('cart_delta', { id: extraProduct, delta: 1 });
    const extraProductOrder = (
      await db.query<{ v: any }>('select public.orzu_place_order($1,$2,$3) v', [
        JSON.stringify({ ...input, payment_method: 'cash' }),
        JSON.stringify(extraProductCart.cart),
        extraProductCart.request_id,
      ])
    ).rows[0].v;
    assert.equal(extraProductOrder.total, 1650);
    assert.equal(
      extraProductOrder.customer_order_number,
      discounted.customer_order_number + 1,
    );
    assert.ok(extraProductOrder.order_number > discounted.order_number);
    const tracked = (
      await db.query<{ v: any }>('select public.orzu_track_order($1) v', [
        extraProductOrder.tracking_token,
      ])
    ).rows[0].v;
    assert.equal(tracked.order_number, extraProductOrder.order_number);
    await assert.rejects(
      db.query('select public.orzu_delete_product($1)', [extraProduct]),
      /Administrator/,
    );
    await asUser(admin);
    await db.query(
      "update public.orzu_promotions set discount_type='special_price',discount_amount=999 where title='Fixed discount'",
    );
    assert.equal(
      (
        await db.query<{ v: number }>('select public.orzu_sale_price($1,2000) v', [
          extraProduct,
        ])
      ).rows[0].v,
      999,
    );
    await db.query('select public.orzu_delete_product($1)', [product]);
    assert.equal(
      (await db.query('select id from public.orzu_products where id=$1', [product])).rows
        .length,
      0,
    );
    assert.equal(
      (
        await db.query<{ product_id: string }>(
          "select product_id from public.orzu_promotions where title='Fixed discount'",
        )
      ).rows[0].product_id,
      extraProduct,
    );
    assert.equal(
      (
        await db.query<{ total: number }>(
          'select total from public.orzu_orders where id=$1',
          [discounted.id],
        )
      ).rows[0].total,
      650,
    );
  } finally {
    await db.close();
  }
});
