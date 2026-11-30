import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('upgrade preserves data, isolates usernames, and restricts login counters', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
 grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;`);
    await db.exec(
      await readFile(new URL('../supabase/orzu-schema.sql', import.meta.url), 'utf8'),
    );
    const admin = '22222222-2222-4222-8222-222222222222',
      other = '33333333-3333-4333-8333-333333333333';
    await db.exec(`insert into auth.users values('${admin}'),('${other}');insert into public.orzu_admins values('${admin}');
 insert into public.orzu_products(name,category,price,stock) values('Real furniture','Divanlar',100,5);`);
    const upgrade = await readFile(
      new URL('../supabase/orzu-design-upgrade.sql', import.meta.url),
      'utf8',
    );
    await db.exec(upgrade);
    await db.exec(upgrade);
    assert.equal(
      (await db.query('select stock from public.orzu_products')).rows[0].stock,
      5,
    );
    await db.exec(`set role anon;`);
    await assert.rejects(
      db.query('select * from public.orzu_admin_logins'),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select public.orzu_allow_login('key',1)"),
      /permission denied/,
    );
    await db.exec(
      `reset role;select set_config('request.jwt.claim.sub','${other}',false);set role authenticated;`,
    );
    await assert.rejects(
      db.query("select public.orzu_set_admin_login('attacker')"),
      /Administrator/,
    );
    await db.exec(
      `reset role;select set_config('request.jwt.claim.sub','${admin}',false);set role authenticated;`,
    );
    assert.equal(
      (await db.query("select public.orzu_set_admin_login(' My_Admin ') as username"))
        .rows[0].username,
      'my_admin',
    );
    await assert.rejects(
      db.query("select public.orzu_set_admin_login('bad email@')"),
      /3–32/,
    );
    assert.equal(
      (await db.query('select public.orzu_my_login() as username')).rows[0].username,
      'my_admin',
    );
    await assert.rejects(
      db.query('select * from public.orzu_admin_logins'),
      /permission denied/,
    );
    await db.exec('reset role;set role service_role;');
    assert.equal(
      (await db.query("select public.orzu_allow_login('test',2) as allowed")).rows[0]
        .allowed,
      true,
    );
    assert.equal(
      (await db.query("select public.orzu_allow_login('test',2) as allowed")).rows[0]
        .allowed,
      true,
    );
    assert.equal(
      (await db.query("select public.orzu_allow_login('test',2) as allowed")).rows[0]
        .allowed,
      false,
    );
    await db.exec(
      "update public.orzu_login_attempts set expires_at=now()-interval '1 second';",
    );
    assert.equal(
      (await db.query("select public.orzu_allow_login('test',2) as allowed")).rows[0]
        .allowed,
      true,
    );
  } finally {
    await db.close();
  }
});
