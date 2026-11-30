-- Run once in an empty hosted Supabase project.
BEGIN;

-- schema
create table public.orzu_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.orzu_admins enable row level security;
revoke all on public.orzu_admins from anon, authenticated;
grant select on public.orzu_admins to authenticated;
create policy "read own admin membership" on public.orzu_admins for select to authenticated using (user_id=(select auth.uid()));
create function public.orzu_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.orzu_admins where user_id=(select auth.uid()));
$$;
revoke all on function public.orzu_is_admin() from public;
grant execute on function public.orzu_is_admin() to authenticated;

create table public.orzu_products (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 2 and 160),
 category text not null check(length(trim(category)) between 1 and 100),
 price bigint not null check(price between 1 and 1000000000),
 old_price bigint check(old_price>price and old_price<=1000000000),
 image text not null default '' check(length(image)<=2000),
 description text not null default '' check(length(description)<=3000),
 material text not null default '' check(length(material)<=200),
 dimensions text not null default '' check(length(dimensions)<=160),
 stock integer not null default 0 check(stock between 0 and 100000),
 active boolean not null default true,
 featured boolean not null default false
);
alter table public.orzu_products enable row level security;
revoke all on public.orzu_products from anon,authenticated;
grant select on public.orzu_products to anon,authenticated;
grant insert,update,delete on public.orzu_products to authenticated;
create policy "public active catalog" on public.orzu_products for select to anon,authenticated using(active);
create policy "admin catalog" on public.orzu_products for all to authenticated using((select public.orzu_is_admin())) with check((select public.orzu_is_admin()));

create table public.orzu_settings (
 id integer primary key default 1 check(id=1),
 phone text not null check(length(phone) between 1 and 30),
 address text not null check(length(address) between 1 and 500),
 delivery_fee bigint not null default 0 check(delivery_fee between 0 and 100000000),
 accepting_orders boolean not null default true
);
insert into public.orzu_settings values(1,'Telefonni sozlang','Manzilni sozlang',0,false);
alter table public.orzu_settings enable row level security;
revoke all on public.orzu_settings from anon,authenticated;
grant select on public.orzu_settings to anon,authenticated;
grant update on public.orzu_settings to authenticated;
create policy "public store settings" on public.orzu_settings for select to anon,authenticated using(true);
create policy "admin store settings" on public.orzu_settings for update to authenticated using((select public.orzu_is_admin())) with check((select public.orzu_is_admin()));

create table public.orzu_orders (
 id uuid primary key default gen_random_uuid(),
 tracking_token uuid unique not null,
 customer text not null,
 phone text not null,
 address text not null default '',
 note text not null default '',
 delivery text not null check(delivery in ('delivery','pickup')),
 status text not null default 'new' check(status in ('new','confirmed','preparing','shipping','completed','cancelled')),
 cancel_reason text not null default '',
 items jsonb not null,
 subtotal bigint not null check(subtotal>=0),
 delivery_fee bigint not null check(delivery_fee>=0),
 total bigint not null check(total=subtotal+delivery_fee),
 created_at timestamptz not null default now()
);
create index orzu_orders_created_at on public.orzu_orders(created_at desc);
alter table public.orzu_orders enable row level security;
revoke all on public.orzu_orders from anon,authenticated;
grant select on public.orzu_orders to authenticated;
create policy "admin orders only" on public.orzu_orders for select to authenticated using((select public.orzu_is_admin()));

create function public.orzu_place_order(p_customer jsonb,p_items jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_settings public.orzu_settings%rowtype;
 v_product public.orzu_products%rowtype;
 v_order public.orzu_orders%rowtype;
 v_item jsonb;
 v_items jsonb := '[]';
 v_qty integer;
 v_subtotal bigint := 0;
 v_fee bigint;
 v_delivery text := p_customer->>'delivery';
begin
 if p_request_id is null then raise exception 'Buyurtma kodi talab qilinadi'; end if;
 -- Serialize retries of this particular request. UUID is also the private tracking capability.
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into v_order from public.orzu_orders where tracking_token=p_request_id;
 if found then return to_jsonb(v_order); end if;
 if jsonb_typeof(p_customer) is distinct from 'object'
  or coalesce(length(trim(p_customer->>'customer')),0) not between 2 and 100
  or coalesce(p_customer->>'phone','') !~ '^\+?[0-9 ()-]{7,20}$'
  or v_delivery is null or v_delivery not in ('delivery','pickup')
  or (v_delivery='delivery' and coalesce(length(trim(p_customer->>'address')),0)<5)
  or coalesce(length(p_customer->>'address'),0)>500
  or coalesce(length(p_customer->>'note'),0)>1000 then
  raise exception 'Buyurtma ma’lumotlarini tekshiring';
 end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Savat noto‘g‘ri'; end if;
 if jsonb_array_length(p_items) not between 1 and 50 then raise exception 'Savatda 1–50 mahsulot bo‘lishi kerak'; end if;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) then raise exception 'Takroriy yoki noto‘g‘ri mahsulot'; end if;
 select * into v_settings from public.orzu_settings where id=1 for share;
 if not found or not v_settings.accepting_orders then raise exception 'Hozir buyurtmalar qabul qilinmayapti'; end if;
 -- Stable locking order prevents concurrent carts from deadlocking.
 for v_item in select value from jsonb_array_elements(p_items) order by value->>'id' loop
  if coalesce(v_item->>'qty','') !~ '^[0-9]{1,2}$' then raise exception 'Miqdor noto‘g‘ri'; end if;
  v_qty := (v_item->>'qty')::integer;
  if v_qty not between 1 and 20 then raise exception 'Miqdor 1–20 oralig‘ida bo‘lishi kerak'; end if;
  select * into v_product from public.orzu_products where id=(v_item->>'id')::uuid and active for update;
  if not found then raise exception 'Mahsulot mavjud emas'; end if;
  if v_product.stock<v_qty then raise exception 'Mahsulot qoldig‘i yetarli emas: %',v_product.name; end if;
  v_subtotal := v_subtotal+v_product.price*v_qty;
  v_items := v_items || jsonb_build_array(jsonb_build_object('id',v_product.id,'name',v_product.name,'price',v_product.price,'qty',v_qty));
  update public.orzu_products set stock=stock-v_qty where id=v_product.id;
 end loop;
 v_fee := case when v_delivery='pickup' then 0 else v_settings.delivery_fee end;
 insert into public.orzu_orders(tracking_token,customer,phone,address,note,delivery,items,subtotal,delivery_fee,total)
 values(p_request_id,trim(p_customer->>'customer'),p_customer->>'phone',coalesce(p_customer->>'address',''),coalesce(p_customer->>'note',''),v_delivery,v_items,v_subtotal,v_fee,v_subtotal+v_fee)
 returning * into v_order;
 return to_jsonb(v_order);
end $$;
revoke all on function public.orzu_place_order(jsonb,jsonb,uuid) from public;
grant execute on function public.orzu_place_order(jsonb,jsonb,uuid) to anon,authenticated;

create function public.orzu_track_order(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',id,'status',status,'created_at',created_at,'cancel_reason',cancel_reason)
 from public.orzu_orders where tracking_token=p_token;
$$;
revoke all on function public.orzu_track_order(uuid) from public;
grant execute on function public.orzu_track_order(uuid) to anon,authenticated;

create function public.orzu_change_status(p_id uuid,p_status text,p_reason text default '') returns void
language plpgsql security definer set search_path='' as $$
declare v_order public.orzu_orders%rowtype; v_next text; v_item jsonb;
begin
 if not public.orzu_is_admin() then raise exception 'Administrator huquqi talab qilinadi'; end if;
 select * into v_order from public.orzu_orders where id=p_id for update;
 if not found then raise exception 'Buyurtma topilmadi'; end if;
 v_next := case v_order.status when 'new' then 'confirmed' when 'confirmed' then 'preparing' when 'preparing' then 'shipping' when 'shipping' then 'completed' else null end;
 if v_next is null or p_status is null or p_status not in (v_next,'cancelled') then raise exception 'Bu holatga o‘tish mumkin emas'; end if;
 if p_status='cancelled' then
  if coalesce(length(trim(p_reason)),0) not between 1 and 500 then raise exception 'Bekor qilish sababini kiriting'; end if;
  for v_item in select value from jsonb_array_elements(v_order.items) order by value->>'id' loop
   update public.orzu_products set stock=stock+(v_item->>'qty')::integer where id=(v_item->>'id')::uuid;
  end loop;
 end if;
 update public.orzu_orders set status=p_status,cancel_reason=case when p_status='cancelled' then trim(p_reason) else '' end where id=p_id;
end $$;
revoke all on function public.orzu_change_status(uuid,text,text) from public;
grant execute on function public.orzu_change_status(uuid,text,text) to authenticated;

-- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('orzu-products', 'orzu-products', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true, file_size_limit=5242880,
 allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "orzu admin image insert" on storage.objects;
create policy "orzu admin image insert" on storage.objects for insert to authenticated
 with check (bucket_id='orzu-products' and (select public.orzu_is_admin()));
drop policy if exists "orzu admin image select" on storage.objects;
create policy "orzu admin image select" on storage.objects for select to authenticated
 using (bucket_id='orzu-products' and (select public.orzu_is_admin()));
drop policy if exists "orzu admin image delete" on storage.objects;
create policy "orzu admin image delete" on storage.objects for delete to authenticated
 using (bucket_id='orzu-products' and (select public.orzu_is_admin()));

-- design-upgrade
alter table public.orzu_settings add column if not exists logo_url text not null default '' check(length(logo_url)<=2000 and (logo_url='' or logo_url like 'https://%'));

-- Login aliases are private. Only the Edge Function resolves them to Auth users.
create table if not exists public.orzu_admin_logins (
 user_id uuid primary key references public.orzu_admins(user_id) on delete cascade,
 username text not null unique check(username ~ '^[a-z0-9_]{3,32}$')
);
alter table public.orzu_admin_logins enable row level security;
revoke all on public.orzu_admin_logins from public, anon, authenticated;
grant select, insert, update, delete on public.orzu_admin_logins to service_role;

create or replace function public.orzu_my_login() returns text
language sql stable security definer set search_path='' as $$
 select username from public.orzu_admin_logins where user_id=(select auth.uid()) and public.orzu_is_admin();
$$;
revoke all on function public.orzu_my_login() from public, anon;
grant execute on function public.orzu_my_login() to authenticated;

create or replace function public.orzu_set_admin_login(p_username text) returns text
language plpgsql security definer set search_path='' as $$
declare v_username text := lower(trim(p_username));
begin
 if not public.orzu_is_admin() then raise exception 'Administrator huquqi talab qilinadi'; end if;
 if v_username is null or v_username !~ '^[a-z0-9_]{3,32}$' then raise exception 'Login 3–32 ta harf, raqam yoki pastki chiziqdan iborat bo‘lsin'; end if;
 insert into public.orzu_admin_logins(user_id,username) values(auth.uid(),v_username)
 on conflict(user_id) do update set username=excluded.username;
 return v_username;
end $$;
revoke all on function public.orzu_set_admin_login(text) from public, anon;
grant execute on function public.orzu_set_admin_login(text) to authenticated;

-- Atomic counters prevent concurrent requests from bypassing the login limit.
create table if not exists public.orzu_login_attempts (
 bucket text primary key,
 attempts integer not null,
 expires_at timestamptz not null
);
create index if not exists orzu_login_attempts_expires_at on public.orzu_login_attempts(expires_at);
alter table public.orzu_login_attempts enable row level security;
revoke all on public.orzu_login_attempts from public, anon, authenticated;
grant all on public.orzu_login_attempts to service_role;
create or replace function public.orzu_allow_login(p_bucket text, p_limit integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare v_attempts integer;
begin
 delete from public.orzu_login_attempts where expires_at<now();
 insert into public.orzu_login_attempts(bucket,attempts,expires_at) values(p_bucket,1,now()+interval '15 minutes')
 on conflict(bucket) do update set attempts=public.orzu_login_attempts.attempts+1
 returning attempts into v_attempts;
 return v_attempts<=p_limit;
end $$;
revoke all on function public.orzu_allow_login(text,integer) from public, anon, authenticated;
grant execute on function public.orzu_allow_login(text,integer) to service_role;

-- features-upgrade
alter table public.orzu_products add column if not exists created_at timestamptz not null default now();
create index if not exists orzu_products_recent on public.orzu_products(created_at desc,id);
create table if not exists public.orzu_categories (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(trim(name)) between 1 and 100),
 created_at timestamptz not null default now()
);
insert into public.orzu_categories(name) select distinct category from public.orzu_products on conflict(name) do nothing;
alter table public.orzu_categories enable row level security;
revoke all on public.orzu_categories from anon,authenticated;
grant select on public.orzu_categories to anon,authenticated;
grant insert,update,delete on public.orzu_categories to authenticated;
drop policy if exists "public categories" on public.orzu_categories;
create policy "public categories" on public.orzu_categories for select to anon,authenticated using(true);
drop policy if exists "admin categories" on public.orzu_categories;
create policy "admin categories" on public.orzu_categories for all to authenticated using(public.orzu_is_admin()) with check(public.orzu_is_admin());
do $$ begin
 if not exists(select 1 from pg_constraint where conname='orzu_product_category_fk') then
 alter table public.orzu_products add constraint orzu_product_category_fk foreign key(category) references public.orzu_categories(name) on update cascade on delete restrict;
 end if;
end $$;
alter table public.orzu_settings add column if not exists hours_enabled boolean not null default false;
alter table public.orzu_settings add column if not exists opening_time text not null default '09:00' check(opening_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.orzu_settings add column if not exists closing_time text not null default '18:00' check(closing_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.orzu_settings add column if not exists location jsonb;
create or replace function public.orzu_location_valid(p jsonb) returns boolean language sql immutable set search_path='' as $$
 select p is null or (jsonb_typeof(p)='object' and jsonb_typeof(p->'lat')='number' and jsonb_typeof(p->'lng')='number' and (p->>'lat')::numeric between -90 and 90 and (p->>'lng')::numeric between -180 and 180);
$$;
create or replace function public.orzu_shop_open(p_now timestamptz default now()) returns boolean language sql stable security definer set search_path='' as $$
 select accepting_orders and (not hours_enabled or opening_time=closing_time or
 case when opening_time<closing_time then to_char(p_now at time zone 'Asia/Tashkent','HH24:MI')>=opening_time and to_char(p_now at time zone 'Asia/Tashkent','HH24:MI')<closing_time
 else to_char(p_now at time zone 'Asia/Tashkent','HH24:MI')>=opening_time or to_char(p_now at time zone 'Asia/Tashkent','HH24:MI')<closing_time end)
 from public.orzu_settings where id=1;
$$;
alter table public.orzu_orders add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.orzu_orders add column if not exists location jsonb;
alter table public.orzu_orders drop constraint if exists orzu_orders_status_check;
alter table public.orzu_orders add constraint orzu_orders_status_check check(status in ('new','confirmed','preparing','shipping','ready','completed','cancelled'));
update public.orzu_orders set status='ready' where delivery='pickup' and status='shipping';

create table if not exists public.orzu_shopper_state (
 user_id uuid primary key references auth.users(id) on delete cascade,
 cart jsonb not null default '[]', favorites uuid[] not null default '{}',
 checkout jsonb not null default '{}', tracking_tokens uuid[] not null default '{}',
 request_id uuid not null default gen_random_uuid(), updated_at timestamptz not null default now()
);
alter table public.orzu_shopper_state enable row level security;
revoke all on public.orzu_shopper_state from public,anon,authenticated;
grant select on public.orzu_shopper_state to authenticated;
drop policy if exists "own shopper state" on public.orzu_shopper_state;
create policy "own shopper state" on public.orzu_shopper_state for select to authenticated using(user_id=(select auth.uid()));

create or replace function public.orzu_update_shopper(p_action text default 'read', p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare v public.orzu_shopper_state%rowtype; p public.orzu_products%rowtype; pid uuid; qty integer; delta integer; item jsonb; result jsonb:='[]';
begin
 if auth.uid() is null then raise exception 'Mehmon sessiyasi talab qilinadi'; end if;
 insert into public.orzu_shopper_state(user_id) values(auth.uid()) on conflict do nothing;
 select * into v from public.orzu_shopper_state where user_id=auth.uid() for update;
 if p_action is null then raise exception 'Amal noto‘g‘ri'; end if;
 if p_action in ('cart_delta','remove','favorite') and (p_payload->>'id') is null then raise exception 'Mahsulot talab qilinadi'; end if;
 if p_action='cart_delta' then
  pid:=(p_payload->>'id')::uuid; delta:=(p_payload->>'delta')::integer;
  if delta is null or delta not in (-1,1) then raise exception 'Miqdor noto‘g‘ri'; end if;
  qty:=coalesce((select (value->>'qty')::integer from jsonb_array_elements(v.cart) where value->>'id'=pid::text),0)+delta;
  if qty>0 then
   select * into p from public.orzu_products where id=pid and active;
   if not found then raise exception 'Mahsulot mavjud emas'; end if;
   if qty>least(20,p.stock) then raise exception 'Qoldiq yetarli emas. Mavjud: % dona',p.stock; end if;
  end if;
  select coalesce(jsonb_agg(value),'[]') into result from jsonb_array_elements(v.cart) where value->>'id'<>pid::text;
  if qty>0 then result:=result||jsonb_build_array(jsonb_build_object('id',pid,'qty',qty)); end if;
  if jsonb_array_length(result)>50 then raise exception 'Savatda ko‘pi bilan 50 mahsulot'; end if;
  v.cart:=result;
 elsif p_action='remove' then
  select coalesce(jsonb_agg(value),'[]') into v.cart from jsonb_array_elements(v.cart) where value->>'id'<>(p_payload->>'id');
 elsif p_action='repair' then
  for item in select value from jsonb_array_elements(v.cart) loop
   select * into p from public.orzu_products where id=(item->>'id')::uuid and active and stock>0;
   if found then result:=result||jsonb_build_array(jsonb_build_object('id',p.id,'qty',least(p.stock,(item->>'qty')::integer,20))); end if;
  end loop;
  v.cart:=result;
 elsif p_action='favorite' then
  pid:=(p_payload->>'id')::uuid;
  if pid=any(v.favorites) then v.favorites:=array_remove(v.favorites,pid);
  else
   if not exists(select 1 from public.orzu_products where id=pid and active) then raise exception 'Mahsulot mavjud emas'; end if;
   if cardinality(v.favorites)>=200 then raise exception 'Sevimlilar ro‘yxati to‘ldi'; end if;
   v.favorites:=array_append(v.favorites,pid);
  end if;
 elsif p_action='checkout' then
  if jsonb_typeof(p_payload) is distinct from 'object' or length(coalesce(p_payload->>'customer',''))>100 or length(coalesce(p_payload->>'phone',''))>30 or length(coalesce(p_payload->>'address',''))>500 or length(coalesce(p_payload->>'note',''))>1000 or coalesce(p_payload->>'delivery','delivery') not in ('delivery','pickup') or not coalesce(public.orzu_location_valid(nullif(p_payload->'location','null'::jsonb)),false) then raise exception 'Buyurtma ma’lumotlari noto‘g‘ri'; end if;
  v.checkout:=jsonb_build_object('customer',coalesce(p_payload->>'customer',''),'phone',coalesce(p_payload->>'phone',''),'address',coalesce(p_payload->>'address',''),'note',coalesce(p_payload->>'note',''),'delivery',coalesce(p_payload->>'delivery','delivery'),'location',p_payload->'location');
 elsif p_action<>'read' then raise exception 'Amal noto‘g‘ri';
 end if;
 update public.orzu_shopper_state set cart=v.cart,favorites=v.favorites,checkout=v.checkout,updated_at=now() where user_id=auth.uid() returning * into v;
 return to_jsonb(v)-'user_id';
end $$;
revoke all on function public.orzu_update_shopper(text,jsonb) from public,anon;
grant execute on function public.orzu_update_shopper(text,jsonb) to authenticated;

create table if not exists public.orzu_admin_preferences (
 user_id uuid primary key references public.orzu_admins(user_id) on delete cascade,
 notifications_enabled boolean not null default true,
 sound_enabled boolean not null default false,
 last_event_id bigint not null default 0
);
alter table public.orzu_admin_preferences enable row level security;
revoke all on public.orzu_admin_preferences from anon,authenticated;
grant select,insert,update on public.orzu_admin_preferences to authenticated;
drop policy if exists "own admin preferences" on public.orzu_admin_preferences;
create policy "own admin preferences" on public.orzu_admin_preferences for all to authenticated using(user_id=auth.uid() and public.orzu_is_admin()) with check(user_id=auth.uid() and public.orzu_is_admin());
create table if not exists public.orzu_order_events (
 id bigint generated always as identity primary key,
 order_id uuid not null references public.orzu_orders(id) on delete cascade,
 status text not null, created_at timestamptz not null default now()
);
alter table public.orzu_order_events enable row level security;
revoke all on public.orzu_order_events from anon,authenticated;
grant select on public.orzu_order_events to authenticated;
drop policy if exists "admin order events" on public.orzu_order_events;
create policy "admin order events" on public.orzu_order_events for select to authenticated using(public.orzu_is_admin());
create or replace function public.orzu_record_order_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' or NEW.status is distinct from OLD.status then insert into public.orzu_order_events(order_id,status) values(NEW.id,NEW.status); end if;
 return NEW;
end $$;
drop trigger if exists orzu_order_event on public.orzu_orders;
create trigger orzu_order_event after insert or update on public.orzu_orders for each row execute function public.orzu_record_order_event();
create or replace function public.orzu_place_order(p_customer jsonb,p_items jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_settings public.orzu_settings%rowtype;
 v_product public.orzu_products%rowtype;
 v_order public.orzu_orders%rowtype;
 v_item jsonb;
 v_items jsonb := '[]';
 v_qty integer;
 v_subtotal bigint := 0;
 v_fee bigint;
 v_delivery text := p_customer->>'delivery';
begin
 if auth.uid() is null then raise exception 'Mehmon sessiyasi talab qilinadi'; end if;
 perform public.orzu_update_shopper('read','{}');
 if p_request_id is null then raise exception 'Buyurtma kodi talab qilinadi'; end if;
 -- Serialize retries of this particular request. UUID is also the private tracking capability.
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into v_order from public.orzu_orders where tracking_token=p_request_id;
 if found then
  if v_order.user_id is distinct from auth.uid() then raise exception 'Buyurtma kodi noto‘g‘ri'; end if;
  return to_jsonb(v_order);
 end if;
 if jsonb_typeof(p_customer) is distinct from 'object'
  or coalesce(length(trim(p_customer->>'customer')),0) not between 2 and 100
  or coalesce(p_customer->>'phone','') !~ '^\+?[0-9 ()-]{7,20}$'
  or v_delivery is null or v_delivery not in ('delivery','pickup')
  or (v_delivery='delivery' and coalesce(length(trim(p_customer->>'address')),0)<5)
  or coalesce(length(p_customer->>'address'),0)>500
  or coalesce(length(p_customer->>'note'),0)>1000 then
  raise exception 'Buyurtma ma’lumotlarini tekshiring';
 end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Savat noto‘g‘ri'; end if;
 if jsonb_array_length(p_items) not between 1 and 50 then raise exception 'Savatda 1–50 mahsulot bo‘lishi kerak'; end if;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) then raise exception 'Takroriy yoki noto‘g‘ri mahsulot'; end if;
 select * into v_settings from public.orzu_settings where id=1 for share;
 if not found or not coalesce(public.orzu_shop_open(),false) then raise exception 'Hozir buyurtmalar qabul qilinmayapti'; end if;
 if not coalesce(public.orzu_location_valid(nullif(p_customer->'location','null'::jsonb)),false) then raise exception 'Joylashuv noto‘g‘ri'; end if;
 -- Stable locking order prevents concurrent carts from deadlocking.
 for v_item in select value from jsonb_array_elements(p_items) order by value->>'id' loop
  if coalesce(v_item->>'qty','') !~ '^[0-9]{1,2}$' then raise exception 'Miqdor noto‘g‘ri'; end if;
  v_qty := (v_item->>'qty')::integer;
  if v_qty not between 1 and 20 then raise exception 'Miqdor 1–20 oralig‘ida bo‘lishi kerak'; end if;
  select * into v_product from public.orzu_products where id=(v_item->>'id')::uuid and active for update;
  if not found then raise exception 'Mahsulot mavjud emas'; end if;
  if v_product.stock<v_qty then raise exception 'Mahsulot qoldig‘i yetarli emas: %',v_product.name; end if;
  v_subtotal := v_subtotal+v_product.price*v_qty;
  v_items := v_items || jsonb_build_array(jsonb_build_object('id',v_product.id,'name',v_product.name,'price',v_product.price,'qty',v_qty));
  update public.orzu_products set stock=stock-v_qty where id=v_product.id;
 end loop;
 v_fee := case when v_delivery='pickup' then 0 else v_settings.delivery_fee end;
 insert into public.orzu_orders(user_id,location,tracking_token,customer,phone,address,note,delivery,items,subtotal,delivery_fee,total)
 values(auth.uid(),nullif(p_customer->'location','null'::jsonb),p_request_id,trim(p_customer->>'customer'),p_customer->>'phone',coalesce(p_customer->>'address',''),coalesce(p_customer->>'note',''),v_delivery,v_items,v_subtotal,v_fee,v_subtotal+v_fee)
 returning * into v_order;
 update public.orzu_shopper_state set cart='[]',request_id=gen_random_uuid(),tracking_tokens=array_prepend(v_order.tracking_token,tracking_tokens[1:99]),checkout=p_customer,updated_at=now() where user_id=auth.uid();
 return to_jsonb(v_order);
end $$;
revoke all on function public.orzu_place_order(jsonb,jsonb,uuid) from public,anon;
grant execute on function public.orzu_place_order(jsonb,jsonb,uuid) to authenticated;

create or replace function public.orzu_change_status(p_id uuid,p_status text,p_reason text default '') returns void
language plpgsql security definer set search_path='' as $$
declare v_order public.orzu_orders%rowtype; v_next text; v_item jsonb;
begin
 if not public.orzu_is_admin() then raise exception 'Administrator huquqi talab qilinadi'; end if;
 select * into v_order from public.orzu_orders where id=p_id for update;
 if not found then raise exception 'Buyurtma topilmadi'; end if;
 v_next := case v_order.status when 'new' then 'confirmed' when 'confirmed' then 'preparing' when 'preparing' then case when v_order.delivery='pickup' then 'ready' else 'shipping' end when 'ready' then 'completed' when 'shipping' then 'completed' else null end;
 if v_next is null or p_status is null or p_status not in (v_next,'cancelled') then raise exception 'Bu holatga o‘tish mumkin emas'; end if;
 if p_status='cancelled' then
  if coalesce(length(trim(p_reason)),0) not between 1 and 500 then raise exception 'Bekor qilish sababini kiriting'; end if;
  for v_item in select value from jsonb_array_elements(v_order.items) order by value->>'id' loop
   update public.orzu_products set stock=stock+(v_item->>'qty')::integer where id=(v_item->>'id')::uuid;
  end loop;
 end if;
 update public.orzu_orders set status=p_status,cancel_reason=case when p_status='cancelled' then trim(p_reason) else '' end where id=p_id;
end $$;
revoke all on function public.orzu_change_status(uuid,text,text) from public;
grant execute on function public.orzu_change_status(uuid,text,text) to authenticated;
create or replace function public.orzu_track_order(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',id,'status',status,'delivery',delivery,'created_at',created_at,'cancel_reason',cancel_reason) from public.orzu_orders where tracking_token=p_token;
$$;
create or replace function public.orzu_ack_events(p_id bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.orzu_is_admin() then raise exception 'Administrator huquqi talab qilinadi'; end if;
 update public.orzu_admin_preferences set last_event_id=greatest(last_event_id,p_id) where user_id=auth.uid();
end $$;
revoke all on function public.orzu_ack_events(bigint) from public,anon;
grant execute on function public.orzu_ack_events(bigint) to authenticated;

-- commerce-upgrade
ALTER TABLE public.orzu_settings
    ADD COLUMN IF NOT EXISTS payment_card_number text NOT NULL DEFAULT '';
ALTER TABLE public.orzu_settings
    ADD COLUMN IF NOT EXISTS payment_card_holder text NOT NULL DEFAULT '';
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'card'));
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'confirmed', 'rejected'));
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS receipt_path text;
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS payment_note text NOT NULL DEFAULT '';
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS location_name text NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS orzu_unique_receipt ON public.orzu_orders (receipt_path)
WHERE
    receipt_path IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.orzu_promotions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid (),
    title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    product_id uuid NOT NULL REFERENCES public.orzu_products (id) ON DELETE CASCADE,
    discount_percent integer NOT NULL CHECK (discount_percent BETWEEN 1 AND 90),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    active boolean NOT NULL DEFAULT TRUE,
    CHECK (ends_at > starts_at)
);
ALTER TABLE public.orzu_promotions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS promotions_read ON public.orzu_promotions;
CREATE POLICY promotions_read ON public.orzu_promotions
    FOR SELECT TO anon, authenticated
        USING (TRUE);
DROP POLICY IF EXISTS promotions_admin ON public.orzu_promotions;
CREATE POLICY promotions_admin ON public.orzu_promotions
    FOR ALL TO authenticated
        USING (public.orzu_is_admin ())
        WITH CHECK (public.orzu_is_admin ());
GRANT SELECT ON public.orzu_promotions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.orzu_promotions TO authenticated;
CREATE OR REPLACE FUNCTION public.orzu_sale_price (p_id uuid, p_price bigint)
    RETURNS bigint
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        greatest (0, floor(p_price * (100 - coalesce(max(discount_percent), 0)) / 100.0))::bigint
    FROM
        public.orzu_promotions
    WHERE
        product_id = p_id
        AND active
        AND starts_at <= now()
        AND ends_at > now();
$$;
CREATE OR REPLACE FUNCTION public.orzu_catalog ()
    RETURNS SETOF jsonb
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        to_jsonb (p) || jsonb_build_object('price', public.orzu_sale_price (p.id, p.price), 'old_price', CASE WHEN public.orzu_sale_price (p.id, p.price) < p.price THEN
                p.price
            ELSE
                p.old_price
            END)
    FROM
        public.orzu_products p
    WHERE
        p.active;
$$;
GRANT EXECUTE ON FUNCTION public.orzu_catalog () TO anon, authenticated;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('orzu-receipts', 'orzu-receipts', FALSE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id)
    DO UPDATE SET
        public = FALSE,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
DROP POLICY IF EXISTS receipts_insert ON storage.objects;
CREATE POLICY receipts_insert ON storage.objects
    FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'orzu-receipts'
        AND (storage.foldername (name))[1] = auth.uid ()::text);
DROP POLICY IF EXISTS receipts_read ON storage.objects;
CREATE POLICY receipts_read ON storage.objects
    FOR SELECT TO authenticated
        USING (bucket_id = 'orzu-receipts'
            AND ((storage.foldername (name))[1] = auth.uid ()::text OR public.orzu_is_admin ()));
-- Immutable uploads: no update/delete policies, so submitted evidence cannot be replaced.
DROP POLICY IF EXISTS orders_owner_read ON public.orzu_orders;
CREATE POLICY orders_owner_read ON public.orzu_orders
    FOR SELECT TO authenticated
        USING (user_id = auth.uid ());
CREATE OR REPLACE FUNCTION public.orzu_update_shopper (p_action text DEFAULT 'read', p_payload jsonb DEFAULT '{}')
    RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v public.orzu_shopper_state%rowtype;
    p public.orzu_products%rowtype;
    pid uuid;
    qty integer;
    delta integer;
    item jsonb;
    result jsonb := '[]';
BEGIN
    IF auth.uid () IS NULL THEN
        RAISE EXCEPTION 'Mehmon sessiyasi talab qilinadi';
    END IF;
    INSERT INTO public.orzu_shopper_state (user_id)
        VALUES (auth.uid ())
    ON CONFLICT
        DO NOTHING;
    SELECT
        * INTO v
    FROM
        public.orzu_shopper_state
    WHERE
        user_id = auth.uid ()
    FOR UPDATE;
    IF p_action = 'read' THEN
        RETURN to_jsonb (v) - 'user_id';
    END IF;
    IF p_action IS NULL THEN
        RAISE EXCEPTION 'Amal noto‘g‘ri';
    END IF;
    IF p_action IN ('cart_delta', 'remove', 'favorite') AND (p_payload ->> 'id') IS NULL THEN
        RAISE EXCEPTION 'Mahsulot talab qilinadi';
    END IF;
    IF p_action = 'cart_delta' THEN
        pid := (p_payload ->> 'id')::uuid;
        delta := (p_payload ->> 'delta')::integer;
        IF delta IS NULL OR delta NOT IN (-1, 1) THEN
            RAISE EXCEPTION 'Miqdor noto‘g‘ri';
        END IF;
        qty := coalesce((
            SELECT
                (value ->> 'qty')::integer FROM jsonb_array_elements(v.cart)
            WHERE
                value ->> 'id' = pid::text), 0) + delta;
        IF qty > 0 THEN
            SELECT
                * INTO p
            FROM
                public.orzu_products
            WHERE
                id = pid
                AND active;
            IF NOT found THEN
                RAISE EXCEPTION 'Mahsulot mavjud emas';
            END IF;
            IF qty > least (20, p.stock) THEN
                RAISE EXCEPTION 'Qoldiq yetarli emas. Mavjud: % dona', p.stock;
            END IF;
        END IF;
        SELECT
            coalesce(jsonb_agg(value), '[]') INTO result
        FROM
            jsonb_array_elements(v.cart)
        WHERE
            value ->> 'id' <> pid::text;
        IF qty > 0 THEN
            result := result || jsonb_build_array(jsonb_build_object('id', pid, 'qty', qty));
        END IF;
        IF jsonb_array_length(result) > 50 THEN
            RAISE EXCEPTION 'Savatda ko‘pi bilan 50 mahsulot';
        END IF;
        v.cart := result;
    ELSIF p_action = 'remove' THEN
        SELECT
            coalesce(jsonb_agg(value), '[]') INTO v.cart
        FROM
            jsonb_array_elements(v.cart)
        WHERE
            value ->> 'id' <> (p_payload ->> 'id');
    ELSIF p_action = 'repair' THEN
        FOR item IN
        SELECT
            value
        FROM
            jsonb_array_elements(v.cart)
            LOOP
                SELECT
                    * INTO p
                FROM
                    public.orzu_products
                WHERE
                    id = (item ->> 'id')::uuid
                    AND active
                    AND stock > 0;
                IF found THEN
                    result := result || jsonb_build_array(jsonb_build_object('id', p.id, 'qty', least (p.stock, (item ->> 'qty')::integer, 20)));
                END IF;
            END LOOP;
        v.cart := result;
    ELSIF p_action = 'favorite' THEN
        pid := (p_payload ->> 'id')::uuid;
        IF pid = ANY (v.favorites) THEN
            v.favorites := array_remove(v.favorites, pid);
        ELSE
            IF NOT EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_products
                WHERE
                    id = pid
                    AND active) THEN
            RAISE EXCEPTION 'Mahsulot mavjud emas';
        END IF;
        IF cardinality(v.favorites) >= 200 THEN
            RAISE EXCEPTION 'Sevimlilar ro‘yxati to‘ldi';
        END IF;
        v.favorites := array_append(v.favorites, pid);
    END IF;
ELSIF p_action = 'checkout' THEN
    IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR length(coalesce(p_payload ->> 'customer', ''))>100 or length(coalesce(p_payload->>'phone','')) > 30 OR length(coalesce(p_payload ->> 'address', ''))>500 or length(coalesce(p_payload->>'note','')) > 1000 OR coalesce(p_payload ->> 'delivery', 'delivery')
        NOT IN ('delivery', 'pickup') OR NOT coalesce(public.orzu_location_valid (nullif (p_payload -> 'location', 'null'::jsonb)), FALSE) THEN
        RAISE EXCEPTION 'Buyurtma ma’lumotlari noto‘g‘ri';
    END IF;
    v.checkout := jsonb_build_object('customer', coalesce(p_payload ->> 'customer', ''),'phone',coalesce(p_payload->>'phone',''), 'address', coalesce(p_payload ->> 'address', ''),'note',coalesce(p_payload->>'note',''), 'delivery', coalesce(p_payload ->> 'delivery', 'delivery'), 'location', p_payload -> 'location', 'location_name',
    LEFT (coalesce(p_payload ->> 'location_name', ''), 500), 'payment_method', CASE WHEN p_payload ->> 'payment_method' = 'card' THEN
        'card'
    ELSE
        'cash'
    END, 'receipt_path', p_payload ->> 'receipt_path');
ELSIF p_action <> 'read' THEN
    RAISE EXCEPTION 'Amal noto‘g‘ri';
END IF;
    UPDATE
        public.orzu_shopper_state
    SET
        cart = v.cart,
        favorites = v.favorites,
        checkout = v.checkout,
        updated_at = now()
    WHERE
        user_id = auth.uid ()
    RETURNING
        * INTO v;
    RETURN to_jsonb (v) - 'user_id';
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_place_order (p_customer jsonb, p_items jsonb, p_request_id uuid)
    RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v_settings public.orzu_settings%rowtype;
    v_product public.orzu_products%rowtype;
    v_order public.orzu_orders%rowtype;
    v_item jsonb;
    v_items jsonb := '[]';
    v_qty integer;
    v_subtotal bigint := 0;
    v_fee bigint;
    v_delivery text := p_customer ->> 'delivery';
BEGIN
    IF auth.uid () IS NULL THEN
        RAISE EXCEPTION 'Mehmon sessiyasi talab qilinadi';
    END IF;
    PERFORM
        public.orzu_update_shopper ('read', '{}');
    IF p_request_id IS NULL THEN
        RAISE EXCEPTION 'Buyurtma kodi talab qilinadi';
    END IF;
    -- Serialize retries of this particular request. UUID is also the private tracking capability.
    PERFORM
        pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
    SELECT
        * INTO v_order
    FROM
        public.orzu_orders
    WHERE
        tracking_token = p_request_id;
    IF found THEN
        IF v_order.user_id IS DISTINCT FROM auth.uid () THEN
            RAISE EXCEPTION 'Buyurtma kodi noto‘g‘ri';
        END IF;
        RETURN to_jsonb (v_order);
    END IF;
    IF jsonb_typeof(p_customer) IS DISTINCT FROM 'object' OR coalesce(length(trim(p_customer ->> 'customer')), 0)
        NOT BETWEEN 2 AND 100 OR coalesce(p_customer ->> 'phone', '') !~ '^\+?[0-9 ()-]{7,20}$' OR v_delivery IS NULL OR v_delivery NOT IN ('delivery', 'pickup') OR (v_delivery = 'delivery' AND coalesce(length(trim(p_customer ->> 'address')), 0) < 5) OR coalesce(length(p_customer ->> 'address'), 0) > 500 OR coalesce(length(p_customer ->> 'note'), 0) > 1000 THEN
        RAISE EXCEPTION 'Buyurtma ma’lumotlarini tekshiring';
    END IF;
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Savat noto‘g‘ri';
    END IF;
    IF jsonb_array_length(p_items)
        NOT BETWEEN 1 AND 50 THEN
        RAISE EXCEPTION 'Savatda 1–50 mahsulot bo‘lishi kerak';
    END IF;
    IF (
        SELECT
            count(DISTINCT value ->> 'id')
        FROM
            jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) THEN
        RAISE EXCEPTION 'Takroriy yoki noto‘g‘ri mahsulot';
    END IF;
    SELECT
        * INTO v_settings
    FROM
        public.orzu_settings
    WHERE
        id = 1 FOR share;
    IF NOT found OR NOT coalesce(public.orzu_shop_open (), FALSE) THEN
        RAISE EXCEPTION 'Hozir buyurtmalar qabul qilinmayapti';
    END IF;
    IF NOT coalesce(public.orzu_location_valid (nullif (p_customer -> 'location', 'null'::jsonb)), FALSE) THEN
        RAISE EXCEPTION 'Joylashuv noto‘g‘ri';
    END IF;
    IF coalesce(p_customer ->> 'payment_method', 'cash')
        NOT IN ('cash', 'card') THEN
        RAISE EXCEPTION 'To‘lov usuli noto‘g‘ri';
    END IF;
    IF p_customer ->> 'payment_method' = 'card' THEN
        IF length(regexp_replace(v_settings.payment_card_number, '[^0-9]', '', 'g'))
            NOT BETWEEN 16 AND 19 THEN
            RAISE EXCEPTION 'Do‘kon kartasi sozlanmagan';
        END IF;
        IF NOT EXISTS (
            SELECT
                1
            FROM
                storage.objects
            WHERE
                bucket_id = 'orzu-receipts'
                AND name = p_customer ->> 'receipt_path'
                AND (storage.foldername (name))[1] = auth.uid ()::text) THEN
        RAISE EXCEPTION 'To‘lov chekini yuklang';
    END IF;
END IF;
    -- Stable locking order prevents concurrent carts from deadlocking.
    FOR v_item IN
    SELECT
        value
    FROM
        jsonb_array_elements(p_items)
    ORDER BY
        value ->> 'id' LOOP
            IF coalesce(v_item ->> 'qty', '') !~ '^[0-9]{1,2}$' THEN
                RAISE EXCEPTION 'Miqdor noto‘g‘ri';
            END IF;
            v_qty := (v_item ->> 'qty')::integer;
            IF v_qty NOT BETWEEN 1 AND 20 THEN
                RAISE EXCEPTION 'Miqdor 1–20 oralig‘ida bo‘lishi kerak';
            END IF;
            SELECT
                * INTO v_product
            FROM
                public.orzu_products
            WHERE
                id = (v_item ->> 'id')::uuid
                AND active
            FOR UPDATE;
            IF NOT found THEN
                RAISE EXCEPTION 'Mahsulot mavjud emas';
            END IF;
            IF v_product.stock < v_qty THEN
                RAISE EXCEPTION 'Mahsulot qoldig‘i yetarli emas: %', v_product.name;
            END IF;
            v_product.price := public.orzu_sale_price (v_product.id, v_product.price);
            v_subtotal := v_subtotal + v_product.price * v_qty;
            v_items := v_items || jsonb_build_array(jsonb_build_object('id', v_product.id, 'name', v_product.name, 'price', v_product.price, 'qty', v_qty));
            UPDATE
                public.orzu_products
            SET
                stock = stock - v_qty
            WHERE
                id = v_product.id;
        END LOOP;
    v_fee := CASE WHEN v_delivery = 'pickup' THEN
        0
    ELSE
        v_settings.delivery_fee
    END;
INSERT INTO public.orzu_orders (payment_method, receipt_path, location_name, user_id, location, tracking_token, customer, phone, address, note, delivery, items, subtotal, delivery_fee, total)
    VALUES (coalesce(p_customer ->> 'payment_method', 'cash'), CASE WHEN p_customer ->> 'payment_method' = 'card' THEN
            p_customer ->> 'receipt_path'
        END,
    LEFT (coalesce(p_customer ->> 'location_name', ''),500),auth.uid(),nullif(p_customer->'location','null'::jsonb),p_request_id,trim(p_customer->>'customer'),p_customer->>'phone',coalesce(p_customer->>'address',''), coalesce(p_customer ->> 'note', ''), v_delivery, v_items, v_subtotal, v_fee, v_subtotal + v_fee)
RETURNING
    * INTO v_order;
    UPDATE
        public.orzu_shopper_state
    SET
        cart = '[]',
        request_id = gen_random_uuid (),
        tracking_tokens = array_prepend(v_order.tracking_token, tracking_tokens[1:99]),
        checkout = p_customer - 'receipt_path',
        updated_at = now()
    WHERE
        user_id = auth.uid ();
    RETURN to_jsonb (v_order);
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_change_status (p_id uuid, p_status text, p_reason text DEFAULT '')
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v_order public.orzu_orders%rowtype;
    v_next text;
    v_item jsonb;
BEGIN
    IF NOT public.orzu_is_admin () THEN
        RAISE EXCEPTION 'Administrator huquqi talab qilinadi';
    END IF;
    SELECT
        * INTO v_order
    FROM
        public.orzu_orders
    WHERE
        id = p_id
    FOR UPDATE;
    IF NOT found THEN
        RAISE EXCEPTION 'Buyurtma topilmadi';
    END IF;
    IF v_order.payment_method = 'card' AND v_order.payment_status <> 'confirmed' AND p_status <> 'cancelled' THEN
        RAISE EXCEPTION 'Avval to‘lov chekini tasdiqlang';
    END IF;
    v_next := CASE v_order.status
    WHEN 'new' THEN
        'confirmed'
    WHEN 'confirmed' THEN
        'preparing'
    WHEN 'preparing' THEN
        CASE WHEN v_order.delivery = 'pickup' THEN
            'ready'
        ELSE
            'shipping'
        END
    WHEN 'ready' THEN
        'completed'
    WHEN 'shipping' THEN
        'completed'
    ELSE
        NULL
    END;
    IF v_next IS NULL OR p_status IS NULL OR p_status NOT IN (v_next, 'cancelled') THEN
        RAISE EXCEPTION 'Bu holatga o‘tish mumkin emas';
    END IF;
    IF p_status = 'cancelled' THEN
        IF coalesce(length(trim(p_reason)), 0)
            NOT BETWEEN 1 AND 500 THEN
            RAISE EXCEPTION 'Bekor qilish sababini kiriting';
        END IF;
        FOR v_item IN
        SELECT
            value
        FROM
            jsonb_array_elements(v_order.items)
        ORDER BY
            value ->> 'id' LOOP
                UPDATE
                    public.orzu_products
                SET
                    stock = stock + (v_item ->> 'qty')::integer
                WHERE
                    id = (v_item ->> 'id')::uuid;
            END LOOP;
    END IF;
    UPDATE
        public.orzu_orders
    SET
        status = p_status,
        cancel_reason = CASE WHEN p_status = 'cancelled' THEN
            trim(p_reason)
        ELSE
            ''
        END
    WHERE
        id = p_id;
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_review_payment (p_id uuid, p_confirm boolean, p_note text DEFAULT '')
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    o public.orzu_orders%rowtype;
BEGIN
    IF NOT public.orzu_is_admin () THEN
        RAISE EXCEPTION 'Administrator huquqi talab qilinadi';
    END IF;
    SELECT
        * INTO o
    FROM
        public.orzu_orders
    WHERE
        id = p_id
    FOR UPDATE;
    IF NOT found OR o.payment_method <> 'card' OR o.status IN ('cancelled', 'completed') THEN
        RAISE EXCEPTION 'To‘lovni tekshirib bo‘lmaydi';
    END IF;
    IF o.payment_status <> 'pending' OR p_confirm IS NULL THEN
        RAISE EXCEPTION 'To‘lov allaqachon tekshirilgan';
    END IF;
    IF NOT p_confirm AND length(trim(p_note))
        NOT BETWEEN 1 AND 500 THEN
        RAISE EXCEPTION 'Rad etish sababini kiriting';
    END IF;
    UPDATE
        public.orzu_orders
    SET
        payment_status = CASE WHEN p_confirm THEN
            'confirmed'
        ELSE
            'rejected'
        END,
        payment_note =
    LEFT (p_note,
        500)
WHERE
    id = p_id;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_review_payment (uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_review_payment (uuid, boolean, text) TO authenticated;
CREATE OR REPLACE FUNCTION public.orzu_resubmit_receipt (p_id uuid, p_path text)
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    o public.orzu_orders%rowtype;
BEGIN
    SELECT
        * INTO o
    FROM
        public.orzu_orders
    WHERE
        id = p_id
        AND user_id = auth.uid ()
    FOR UPDATE;
    IF NOT found OR o.payment_method <> 'card' OR o.payment_status <> 'rejected' OR o.status IN ('cancelled', 'completed') THEN
        RAISE EXCEPTION 'Chekni almashtirib bo‘lmaydi';
    END IF;
    IF NOT EXISTS (
        SELECT
            1
        FROM
            storage.objects
        WHERE
            bucket_id = 'orzu-receipts'
            AND name = p_path
            AND (storage.foldername (name))[1] = auth.uid ()::text) THEN
    RAISE EXCEPTION 'Chek topilmadi';
END IF;
    UPDATE
        public.orzu_orders
    SET
        receipt_path = p_path,
        payment_status = 'pending',
        payment_note = ''
    WHERE
        id = p_id;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_resubmit_receipt (uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_resubmit_receipt (uuid, text) TO authenticated;
DO $$
DECLARE
    t text;
BEGIN
    IF EXISTS (
        SELECT
            1
        FROM
            pg_publication
        WHERE
            pubname = 'supabase_realtime') THEN
    foreach t IN ARRAY ARRAY['orzu_products', 'orzu_settings', 'orzu_categories', 'orzu_promotions', 'orzu_orders', 'orzu_shopper_state', 'orzu_order_events', 'orzu_admin_preferences'] LOOP
        IF NOT EXISTS (
            SELECT
                1
            FROM
                pg_publication_tables
            WHERE
                pubname = 'supabase_realtime'
                AND schemaname = 'public'
                AND tablename = t) THEN
        EXECUTE format('alter publication supabase_realtime add table public.%I', t);
    END IF;
END LOOP;
END IF;
END
$$;
-- One-time bearer token safely transfers guest shopping state after account sign-in.
CREATE TABLE IF NOT EXISTS public.orzu_guest_claims (
    token uuid PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
ALTER TABLE public.orzu_guest_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orzu_guest_claims FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.orzu_prepare_claim ()
    RETURNS uuid
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    result uuid;
BEGIN
    IF NOT EXISTS (
        SELECT
            1
        FROM
            auth.users
        WHERE
            id = auth.uid ()
            AND is_anonymous) THEN
    RETURN NULL;
END IF;
    DELETE FROM public.orzu_guest_claims
    WHERE user_id = auth.uid ()
        OR expires_at < now();
INSERT INTO public.orzu_guest_claims (user_id)
    VALUES (auth.uid ())
RETURNING
    token INTO result;
    RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_claim_guest (p_token uuid)
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    guest_id uuid;
    source public.orzu_shopper_state%rowtype;
    target public.orzu_shopper_state%rowtype;
    merged jsonb;
BEGIN
    IF auth.uid () IS NULL OR NOT EXISTS (
        SELECT
            1
        FROM
            auth.users
        WHERE
            id = auth.uid () AND NOT is_anonymous) THEN
        RAISE EXCEPTION 'Hisobga kiring';
    END IF;
    SELECT
        user_id INTO guest_id
    FROM
        public.orzu_guest_claims
    WHERE
        token = p_token
        AND expires_at > now()
    FOR UPDATE;
    IF guest_id IS NULL THEN
        RETURN;
    END IF;
    PERFORM
        public.orzu_update_shopper ('read', '{}');
    SELECT
        * INTO target
    FROM
        public.orzu_shopper_state
    WHERE
        user_id = auth.uid ()
    FOR UPDATE;
    SELECT
        * INTO source
    FROM
        public.orzu_shopper_state
    WHERE
        user_id = guest_id
    FOR UPDATE;
    IF source.user_id IS NOT NULL THEN
        SELECT
            coalesce(jsonb_agg(jsonb_build_object('id', id, 'qty', qty)), '[]') INTO merged
        FROM (
            SELECT
                p.id,
                least (max((i ->> 'qty')::integer), p.stock, 20) qty
            FROM
                jsonb_array_elements(target.cart || source.cart) i
                JOIN public.orzu_products p ON p.id = (i ->> 'id')::uuid
            WHERE
                p.active
                AND p.stock > 0
            GROUP BY
                p.id,
                p.stock
            LIMIT 50) m;
        UPDATE
            public.orzu_shopper_state
        SET
            cart = merged,
            favorites = ARRAY ( SELECT DISTINCT
                    x
                FROM
                    unnest(target.favorites || source.favorites) x
                LIMIT 200),
        tracking_tokens = ARRAY ( SELECT DISTINCT
                x
            FROM
                unnest(target.tracking_tokens || source.tracking_tokens) x
            LIMIT 100),
    checkout = CASE WHEN target.checkout = '{}' THEN
        source.checkout - 'receipt_path'
    ELSE
        target.checkout
    END,
    updated_at = now()
WHERE
    user_id = auth.uid ();
        UPDATE
            public.orzu_orders
        SET
            user_id = auth.uid ()
        WHERE
            user_id = guest_id;
        DELETE FROM public.orzu_shopper_state
        WHERE user_id = guest_id;
    END IF;
    DELETE FROM public.orzu_guest_claims
    WHERE user_id = guest_id;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_prepare_claim () FROM public, anon;
REVOKE ALL ON FUNCTION public.orzu_claim_guest (uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_prepare_claim (), public.orzu_claim_guest (uuid) TO authenticated;
CREATE TABLE IF NOT EXISTS public.orzu_geocode_cache (
    id text PRIMARY KEY,
    label text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.orzu_geocode_limit (
    id boolean PRIMARY KEY DEFAULT TRUE CHECK (id),
    next_at timestamptz NOT NULL
);
ALTER TABLE public.orzu_geocode_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orzu_geocode_limit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orzu_geocode_cache, public.orzu_geocode_limit FROM anon, authenticated;
GRANT ALL ON public.orzu_geocode_cache, public.orzu_geocode_limit TO service_role;
INSERT INTO public.orzu_geocode_limit (id, next_at)
    VALUES (TRUE, now())
ON CONFLICT
    DO NOTHING;
CREATE OR REPLACE FUNCTION public.orzu_geocode_slot ()
    RETURNS boolean
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
BEGIN
    UPDATE
        public.orzu_geocode_limit
    SET
        next_at = clock_timestamp() + interval '1100 milliseconds'
    WHERE
        id
        AND next_at <= clock_timestamp();
    RETURN found;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_geocode_slot () FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.orzu_geocode_slot () TO service_role;

-- notifications-upgrade
create table if not exists public.orzu_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 name text not null default '' check(length(name)<=100),
 phone text not null default '' check(length(phone)<=30),
 address text not null default '' check(length(address)<=500)
);
alter table public.orzu_profiles enable row level security;
drop policy if exists profile_owner on public.orzu_profiles;
create policy profile_owner on public.orzu_profiles for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update on public.orzu_profiles to authenticated;
create table if not exists public.orzu_notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid references auth.users(id) on delete cascade,
 kind text not null check(kind in ('product','promotion','order')),
 title text not null, body text not null default '', href text not null,
 created_at timestamptz not null default now()
);
create index if not exists orzu_notifications_recipient on public.orzu_notifications(recipient_id,created_at desc);
alter table public.orzu_notifications enable row level security;
drop policy if exists notification_visible on public.orzu_notifications;
create policy notification_visible on public.orzu_notifications for select to authenticated using(recipient_id is null or recipient_id=auth.uid());
grant select on public.orzu_notifications to authenticated;
create table if not exists public.orzu_notification_reads (
 user_id uuid not null references auth.users(id) on delete cascade,
 notification_id uuid not null references public.orzu_notifications(id) on delete cascade,
 read_at timestamptz not null default now(), primary key(user_id,notification_id)
);
alter table public.orzu_notification_reads enable row level security;
drop policy if exists reads_owner on public.orzu_notification_reads;
create policy reads_owner on public.orzu_notification_reads for select to authenticated using(user_id=auth.uid());
grant select on public.orzu_notification_reads to authenticated;
create or replace function public.orzu_notification_feed(p_filter text default 'all',p_page integer default 1) returns jsonb
language sql stable security invoker set search_path='' as $$
 with visible as (
  select n.*,r.read_at from public.orzu_notifications n left join public.orzu_notification_reads r on r.notification_id=n.id and r.user_id=auth.uid()
 ), filtered as (select * from visible where p_filter<>'unread' or read_at is null),
 page as (select * from filtered order by created_at desc,id limit 20 offset (greatest(1,least(p_page,100000))-1)*20)
 select jsonb_build_object('items',coalesce((select jsonb_agg(page order by created_at desc,id) from page),'[]'::jsonb),'unread',(select count(*) from visible where read_at is null),'total',(select count(*) from filtered));
$$;
revoke all on function public.orzu_notification_feed(text,integer) from public,anon;
grant execute on function public.orzu_notification_feed(text,integer) to authenticated;
create or replace function public.orzu_mark_notifications(p_id uuid default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Hisobga kiring'; end if;
 insert into public.orzu_notification_reads(user_id,notification_id)
 select auth.uid(),id from public.orzu_notifications where (recipient_id is null or recipient_id=auth.uid()) and (p_id is null or id=p_id)
 on conflict do nothing;
end $$;
revoke all on function public.orzu_mark_notifications(uuid) from public,anon;
grant execute on function public.orzu_mark_notifications(uuid) to authenticated;
create or replace function public.orzu_create_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare label text;
begin
 if tg_table_name='orzu_products' then
  if new.active and (tg_op='INSERT' or not old.active) then
   insert into public.orzu_notifications(kind,title,body,href) values('product','Yangi mahsulot',new.name,'/#catalog');
  end if;
 elsif tg_table_name='orzu_promotions' then
  if new.active and new.ends_at>now() and (tg_op='INSERT' or not old.active) then
   insert into public.orzu_notifications(kind,title,body,href) values('promotion','Yangi aksiya',new.title||' · '||new.discount_percent||'%','/promotions');
  end if;
 else
  if new.user_id is null then return new; end if;
  label:=case new.status when 'new' then 'Buyurtma qabul qilindi' when 'confirmed' then 'Buyurtma tasdiqlandi' when 'preparing' then 'Buyurtma tayyorlanmoqda' when 'shipping' then 'Buyurtma yetkazilmoqda' when 'ready' then 'Olib ketishga tayyor' when 'completed' then 'Buyurtma yakunlandi' else 'Buyurtma bekor qilindi' end;
  if tg_op='INSERT' or new.status is distinct from old.status or new.payment_status is distinct from old.payment_status then
   if tg_op='UPDATE' and new.payment_status is distinct from old.payment_status then
    label:=case new.payment_status when 'confirmed' then 'To‘lov tasdiqlandi' when 'rejected' then 'To‘lov cheki rad etildi' else 'To‘lov cheki tekshirilmoqda' end;
   end if;
   insert into public.orzu_notifications(recipient_id,kind,title,body,href) values(new.user_id,'order',label,'Buyurtma #'||upper(left(new.id::text,8)),'/account/orders?order='||new.id);
  end if;
 end if;
 return new;
end $$;
revoke all on function public.orzu_create_notification() from public,anon,authenticated;
drop trigger if exists orzu_notify_product on public.orzu_products;
create trigger orzu_notify_product after insert or update of active on public.orzu_products for each row execute function public.orzu_create_notification();
drop trigger if exists orzu_notify_promotion on public.orzu_promotions;
create trigger orzu_notify_promotion after insert or update of active on public.orzu_promotions for each row execute function public.orzu_create_notification();
drop trigger if exists orzu_notify_order on public.orzu_orders;
create trigger orzu_notify_order after insert or update of status,payment_status on public.orzu_orders for each row execute function public.orzu_create_notification();
-- Transfer the existing private notification history when guest orders move to an account.
create or replace function public.orzu_move_order_notifications() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.user_id is distinct from old.user_id then
  update public.orzu_notifications set recipient_id=new.user_id where recipient_id=old.user_id and kind='order' and href='/account/orders?order='||new.id;
 end if;
 return new;
end $$;
revoke all on function public.orzu_move_order_notifications() from public,anon,authenticated;
drop trigger if exists orzu_move_notifications on public.orzu_orders;
create trigger orzu_move_notifications after update of user_id on public.orzu_orders for each row execute function public.orzu_move_order_notifications();
do $$ declare t text; begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 foreach t in array array['orzu_notifications','orzu_notification_reads','orzu_profiles'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;
 end loop;end if;
end $$;

-- promotion-types-upgrade
ALTER TABLE public.orzu_categories
    ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT TRUE;
ALTER TABLE public.orzu_products
    ADD COLUMN IF NOT EXISTS availability text NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'upcoming'));
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent', 'fixed'));
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS discount_amount bigint NOT NULL DEFAULT 0 CHECK (discount_amount BETWEEN 0 AND 1000000000);
DROP POLICY IF EXISTS "public categories" ON public.orzu_categories;
CREATE POLICY "public categories" ON public.orzu_categories
    FOR SELECT TO anon, authenticated
        USING (active);
DROP POLICY IF EXISTS "public active catalog" ON public.orzu_products;
CREATE POLICY "public active catalog" ON public.orzu_products
    FOR SELECT TO anon, authenticated
        USING (active
            AND EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_categories c
                WHERE
                    c.name = category AND c.active));
DROP POLICY IF EXISTS promotions_read ON public.orzu_promotions;
CREATE POLICY promotions_read ON public.orzu_promotions
    FOR SELECT TO anon, authenticated
        USING (active
            AND EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_products p
                    JOIN public.orzu_categories c ON c.name = p.category
                WHERE
                    p.id = product_id AND p.active AND c.active));
CREATE OR REPLACE FUNCTION public.orzu_sale_price (p_id uuid, p_price bigint)
    RETURNS bigint
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        greatest (1, least (p_price, coalesce(min(
                        CASE WHEN discount_type = 'fixed' THEN
                            p_price - discount_amount
                        ELSE
                            floor(p_price * (100 - discount_percent) / 100.0)::bigint
                        END), p_price)))
    FROM
        public.orzu_promotions
    WHERE
        product_id = p_id
        AND active
        AND starts_at <= now()
        AND ends_at > now();
$$;
CREATE OR REPLACE FUNCTION public.orzu_catalog ()
    RETURNS SETOF jsonb
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        to_jsonb (p) || jsonb_build_object('price', public.orzu_sale_price (p.id, p.price), 'base_price', p.price, 'old_price', CASE WHEN public.orzu_sale_price (p.id, p.price) < p.price THEN
                p.price
            ELSE
                p.old_price
            END)
    FROM
        public.orzu_products p
        JOIN public.orzu_categories c ON c.name = p.category
    WHERE
        p.active
        AND c.active;
$$;
CREATE OR REPLACE FUNCTION public.orzu_validate_promotion ()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SET search_path = ''
    AS $$
BEGIN
    IF NEW.discount_type = 'fixed' AND NEW.discount_amount <= 0 THEN
        RAISE EXCEPTION 'Chegirma summasi noldan katta bo‘lsin';
    END IF;
    RETURN new;
END
$$;
DROP TRIGGER IF EXISTS orzu_validate_promotion ON public.orzu_promotions;
CREATE TRIGGER orzu_validate_promotion
    BEFORE INSERT OR UPDATE ON public.orzu_promotions FOR EACH ROW
    EXECUTE FUNCTION public.orzu_validate_promotion ();
CREATE OR REPLACE FUNCTION public.orzu_update_shopper (p_action text DEFAULT 'read', p_payload jsonb DEFAULT '{}')
    RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v public.orzu_shopper_state%rowtype;
    p public.orzu_products%rowtype;
    pid uuid;
    qty integer;
    delta integer;
    item jsonb;
    result jsonb := '[]';
BEGIN
    IF auth.uid () IS NULL THEN
        RAISE EXCEPTION 'Mehmon sessiyasi talab qilinadi';
    END IF;
    INSERT INTO public.orzu_shopper_state (user_id)
        VALUES (auth.uid ())
    ON CONFLICT
        DO NOTHING;
    SELECT
        * INTO v
    FROM
        public.orzu_shopper_state
    WHERE
        user_id = auth.uid ()
    FOR UPDATE;
    IF p_action = 'read' THEN
        RETURN to_jsonb (v) - 'user_id';
    END IF;
    IF p_action IS NULL THEN
        RAISE EXCEPTION 'Amal noto‘g‘ri';
    END IF;
    IF p_action IN ('cart_delta', 'remove', 'favorite') AND (p_payload ->> 'id') IS NULL THEN
        RAISE EXCEPTION 'Mahsulot talab qilinadi';
    END IF;
    IF p_action = 'cart_delta' THEN
        pid := (p_payload ->> 'id')::uuid;
        delta := (p_payload ->> 'delta')::integer;
        IF delta IS NULL OR delta NOT IN (-1, 1) THEN
            RAISE EXCEPTION 'Miqdor noto‘g‘ri';
        END IF;
        qty := coalesce((
            SELECT
                (value ->> 'qty')::integer FROM jsonb_array_elements(v.cart)
            WHERE
                value ->> 'id' = pid::text), 0) + delta;
        IF qty > 0 THEN
            SELECT
                * INTO p
            FROM
                public.orzu_products
            WHERE
                id = pid
                AND active;
            IF NOT found THEN
                RAISE EXCEPTION 'Mahsulot mavjud emas';
            END IF;
            IF p.availability = 'upcoming' OR NOT EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_categories c
                WHERE
                    c.name = p.category AND c.active) THEN
                RAISE EXCEPTION 'Mahsulot hozir sotuvda emas';
            END IF;
            IF qty > least (20, p.stock) THEN
                RAISE EXCEPTION 'Qoldiq yetarli emas. Mavjud: % dona', p.stock;
            END IF;
        END IF;
        SELECT
            coalesce(jsonb_agg(value), '[]') INTO result
        FROM
            jsonb_array_elements(v.cart)
        WHERE
            value ->> 'id' <> pid::text;
        IF qty > 0 THEN
            result := result || jsonb_build_array(jsonb_build_object('id', pid, 'qty', qty));
        END IF;
        IF jsonb_array_length(result) > 50 THEN
            RAISE EXCEPTION 'Savatda ko‘pi bilan 50 mahsulot';
        END IF;
        v.cart := result;
    ELSIF p_action = 'remove' THEN
        SELECT
            coalesce(jsonb_agg(value), '[]') INTO v.cart
        FROM
            jsonb_array_elements(v.cart)
        WHERE
            value ->> 'id' <> (p_payload ->> 'id');
    ELSIF p_action = 'repair' THEN
        FOR item IN
        SELECT
            value
        FROM
            jsonb_array_elements(v.cart)
            LOOP
                SELECT
                    * INTO p
                FROM
                    public.orzu_products
                WHERE
                    id = (item ->> 'id')::uuid
                    AND active
                    AND stock > 0;
                IF found AND p.availability = 'available' AND EXISTS (
                    SELECT
                        1
                    FROM
                        public.orzu_categories c
                    WHERE
                        c.name = p.category AND c.active) THEN
                    result := result || jsonb_build_array(jsonb_build_object('id', p.id, 'qty', least (p.stock, (item ->> 'qty')::integer, 20)));
                END IF;
            END LOOP;
        v.cart := result;
    ELSIF p_action = 'favorite' THEN
        pid := (p_payload ->> 'id')::uuid;
        IF pid = ANY (v.favorites) THEN
            v.favorites := array_remove(v.favorites, pid);
        ELSE
            IF NOT EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_products
                WHERE
                    id = pid
                    AND active) THEN
            RAISE EXCEPTION 'Mahsulot mavjud emas';
        END IF;
        IF cardinality(v.favorites) >= 200 THEN
            RAISE EXCEPTION 'Sevimlilar ro‘yxati to‘ldi';
        END IF;
        v.favorites := array_append(v.favorites, pid);
    END IF;
ELSIF p_action = 'checkout' THEN
    IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR length(coalesce(p_payload ->> 'customer', ''))>100 or length(coalesce(p_payload->>'phone','')) > 30 OR length(coalesce(p_payload ->> 'address', ''))>500 or length(coalesce(p_payload->>'note','')) > 1000 OR coalesce(p_payload ->> 'delivery', 'delivery')
        NOT IN ('delivery', 'pickup') OR NOT coalesce(public.orzu_location_valid (nullif (p_payload -> 'location', 'null'::jsonb)), FALSE) THEN
        RAISE EXCEPTION 'Buyurtma ma’lumotlari noto‘g‘ri';
    END IF;
    v.checkout := jsonb_build_object('customer', coalesce(p_payload ->> 'customer', ''),'phone',coalesce(p_payload->>'phone',''), 'address', coalesce(p_payload ->> 'address', ''),'note',coalesce(p_payload->>'note',''), 'delivery', coalesce(p_payload ->> 'delivery', 'delivery'), 'location', p_payload -> 'location', 'location_name',
    LEFT (coalesce(p_payload ->> 'location_name', ''), 500), 'payment_method', CASE WHEN p_payload ->> 'payment_method' = 'card' THEN
        'card'
    ELSE
        'cash'
    END, 'receipt_path', p_payload ->> 'receipt_path');
ELSIF p_action <> 'read' THEN
    RAISE EXCEPTION 'Amal noto‘g‘ri';
END IF;
    UPDATE
        public.orzu_shopper_state
    SET
        cart = v.cart,
        favorites = v.favorites,
        checkout = v.checkout,
        updated_at = now()
    WHERE
        user_id = auth.uid ()
    RETURNING
        * INTO v;
    RETURN to_jsonb (v) - 'user_id';
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_place_order (p_customer jsonb, p_items jsonb, p_request_id uuid)
    RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v_settings public.orzu_settings%rowtype;
    v_product public.orzu_products%rowtype;
    v_order public.orzu_orders%rowtype;
    v_item jsonb;
    v_items jsonb := '[]';
    v_qty integer;
    v_subtotal bigint := 0;
    v_fee bigint;
    v_delivery text := p_customer ->> 'delivery';
BEGIN
    IF auth.uid () IS NULL THEN
        RAISE EXCEPTION 'Mehmon sessiyasi talab qilinadi';
    END IF;
    PERFORM
        public.orzu_update_shopper ('read', '{}');
    IF p_request_id IS NULL THEN
        RAISE EXCEPTION 'Buyurtma kodi talab qilinadi';
    END IF;
    -- Serialize retries of this particular request. UUID is also the private tracking capability.
    PERFORM
        pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
    SELECT
        * INTO v_order
    FROM
        public.orzu_orders
    WHERE
        tracking_token = p_request_id;
    IF found THEN
        IF v_order.user_id IS DISTINCT FROM auth.uid () THEN
            RAISE EXCEPTION 'Buyurtma kodi noto‘g‘ri';
        END IF;
        RETURN to_jsonb (v_order);
    END IF;
    IF jsonb_typeof(p_customer) IS DISTINCT FROM 'object' OR coalesce(length(trim(p_customer ->> 'customer')), 0)
        NOT BETWEEN 2 AND 100 OR coalesce(p_customer ->> 'phone', '') !~ '^\+?[0-9 ()-]{7,20}$' OR v_delivery IS NULL OR v_delivery NOT IN ('delivery', 'pickup') OR (v_delivery = 'delivery' AND coalesce(length(trim(p_customer ->> 'address')), 0) < 5) OR coalesce(length(p_customer ->> 'address'), 0) > 500 OR coalesce(length(p_customer ->> 'note'), 0) > 1000 THEN
        RAISE EXCEPTION 'Buyurtma ma’lumotlarini tekshiring';
    END IF;
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Savat noto‘g‘ri';
    END IF;
    IF jsonb_array_length(p_items)
        NOT BETWEEN 1 AND 50 THEN
        RAISE EXCEPTION 'Savatda 1–50 mahsulot bo‘lishi kerak';
    END IF;
    IF (
        SELECT
            count(DISTINCT value ->> 'id')
        FROM
            jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) THEN
        RAISE EXCEPTION 'Takroriy yoki noto‘g‘ri mahsulot';
    END IF;
    SELECT
        * INTO v_settings
    FROM
        public.orzu_settings
    WHERE
        id = 1 FOR share;
    IF NOT found OR NOT coalesce(public.orzu_shop_open (), FALSE) THEN
        RAISE EXCEPTION 'Hozir buyurtmalar qabul qilinmayapti';
    END IF;
    IF NOT coalesce(public.orzu_location_valid (nullif (p_customer -> 'location', 'null'::jsonb)), FALSE) THEN
        RAISE EXCEPTION 'Joylashuv noto‘g‘ri';
    END IF;
    IF coalesce(p_customer ->> 'payment_method', 'cash')
        NOT IN ('cash', 'card') THEN
        RAISE EXCEPTION 'To‘lov usuli noto‘g‘ri';
    END IF;
    IF p_customer ->> 'payment_method' = 'card' THEN
        IF length(regexp_replace(v_settings.payment_card_number, '[^0-9]', '', 'g'))
            NOT BETWEEN 16 AND 19 THEN
            RAISE EXCEPTION 'Do‘kon kartasi sozlanmagan';
        END IF;
        IF NOT EXISTS (
            SELECT
                1
            FROM
                storage.objects
            WHERE
                bucket_id = 'orzu-receipts'
                AND name = p_customer ->> 'receipt_path'
                AND (storage.foldername (name))[1] = auth.uid ()::text) THEN
        RAISE EXCEPTION 'To‘lov chekini yuklang';
    END IF;
END IF;
    -- Stable locking order prevents concurrent carts from deadlocking.
    FOR v_item IN
    SELECT
        value
    FROM
        jsonb_array_elements(p_items)
    ORDER BY
        value ->> 'id' LOOP
            IF coalesce(v_item ->> 'qty', '') !~ '^[0-9]{1,2}$' THEN
                RAISE EXCEPTION 'Miqdor noto‘g‘ri';
            END IF;
            v_qty := (v_item ->> 'qty')::integer;
            IF v_qty NOT BETWEEN 1 AND 20 THEN
                RAISE EXCEPTION 'Miqdor 1–20 oralig‘ida bo‘lishi kerak';
            END IF;
            SELECT
                * INTO v_product
            FROM
                public.orzu_products
            WHERE
                id = (v_item ->> 'id')::uuid
                AND active
            FOR UPDATE;
            IF NOT found THEN
                RAISE EXCEPTION 'Mahsulot mavjud emas';
            END IF;
            IF v_product.availability = 'upcoming' OR NOT EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_categories c
                WHERE
                    c.name = v_product.category AND c.active) THEN
                RAISE EXCEPTION 'Mahsulot hozir sotuvda emas';
            END IF;
            IF v_product.stock < v_qty THEN
                RAISE EXCEPTION 'Mahsulot qoldig‘i yetarli emas: %', v_product.name;
            END IF;
            v_product.price := public.orzu_sale_price (v_product.id, v_product.price);
            v_subtotal := v_subtotal + v_product.price * v_qty;
            v_items := v_items || jsonb_build_array(jsonb_build_object('id', v_product.id, 'name', v_product.name, 'price', v_product.price, 'qty', v_qty));
            UPDATE
                public.orzu_products
            SET
                stock = stock - v_qty
            WHERE
                id = v_product.id;
        END LOOP;
    v_fee := CASE WHEN v_delivery = 'pickup' THEN
        0
    ELSE
        v_settings.delivery_fee
    END;
INSERT INTO public.orzu_orders (payment_method, receipt_path, location_name, user_id, location, tracking_token, customer, phone, address, note, delivery, items, subtotal, delivery_fee, total)
    VALUES (coalesce(p_customer ->> 'payment_method', 'cash'), CASE WHEN p_customer ->> 'payment_method' = 'card' THEN
            p_customer ->> 'receipt_path'
        END,
    LEFT (coalesce(p_customer ->> 'location_name', ''),500),auth.uid(),nullif(p_customer->'location','null'::jsonb),p_request_id,trim(p_customer->>'customer'),p_customer->>'phone',coalesce(p_customer->>'address',''), coalesce(p_customer ->> 'note', ''), v_delivery, v_items, v_subtotal, v_fee, v_subtotal + v_fee)
RETURNING
    * INTO v_order;
    UPDATE
        public.orzu_shopper_state
    SET
        cart = '[]',
        request_id = gen_random_uuid (),
        tracking_tokens = array_prepend(v_order.tracking_token, tracking_tokens[1:99]),
        checkout = p_customer - 'receipt_path',
        updated_at = now()
    WHERE
        user_id = auth.uid ();
    RETURN to_jsonb (v_order);
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_create_notification ()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    label text;
BEGIN
    IF tg_table_name = 'orzu_products' THEN
        IF NEW.active AND (tg_op = 'INSERT' OR NOT OLD.active) THEN
            INSERT INTO public.orzu_notifications (kind, title, body, href)
                VALUES ('product', 'Yangi mahsulot', NEW.name, '/#catalog');
        END IF;
    ELSIF tg_table_name = 'orzu_promotions' THEN
        IF NEW.active AND NEW.ends_at > now() AND (tg_op = 'INSERT' OR NOT OLD.active) THEN
            INSERT INTO public.orzu_notifications (kind, title, body, href)
                VALUES ('promotion', 'Yangi aksiya', NEW.title || ' · ' || CASE WHEN NEW.discount_type = 'fixed' THEN
                        NEW.discount_amount || ' so‘m'
                    ELSE
                        NEW.discount_percent || '%'
                    END, '/promotions');
        END IF;
    ELSE
        IF NEW.user_id IS NULL THEN
            RETURN new;
        END IF;
        label := CASE NEW.status
        WHEN 'new' THEN
            'Buyurtma qabul qilindi'
        WHEN 'confirmed' THEN
            'Buyurtma tasdiqlandi'
        WHEN 'preparing' THEN
            'Buyurtma tayyorlanmoqda'
        WHEN 'shipping' THEN
            'Buyurtma yetkazilmoqda'
        WHEN 'ready' THEN
            'Olib ketishga tayyor'
        WHEN 'completed' THEN
            'Buyurtma yakunlandi'
        ELSE
            'Buyurtma bekor qilindi'
        END;
        IF tg_op = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status OR NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
            IF tg_op = 'UPDATE' AND NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
                label := CASE NEW.payment_status
                WHEN 'confirmed' THEN
                    'To‘lov tasdiqlandi'
                WHEN 'rejected' THEN
                    'To‘lov cheki rad etildi'
                ELSE
                    'To‘lov cheki tekshirilmoqda'
                END;
            END IF;
            INSERT INTO public.orzu_notifications (recipient_id, kind, title, body, href)
                VALUES (NEW.user_id, 'order', label, 'Buyurtma #' || upper(
                    LEFT (NEW.id::text, 8)), '/account/orders?order=' || NEW.id);
        END IF;
    END IF;
    RETURN new;
END
$$;

-- promotion-media-upgrade
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS image text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';

-- promotion-products-upgrade
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS product_ids uuid[] NOT NULL DEFAULT '{}';
UPDATE
    public.orzu_promotions
SET
    product_ids = ARRAY[product_id]
WHERE
    cardinality(product_ids) = 0;
CREATE OR REPLACE FUNCTION public.orzu_validate_promotion ()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SET search_path = ''
    AS $$
BEGIN
    IF NEW.discount_type = 'fixed' AND NEW.discount_amount <= 0 THEN
        RAISE EXCEPTION 'Chegirma summasi noldan katta bo‘lsin';
    END IF;
    IF cardinality(NEW.product_ids) = 0 THEN
        NEW.product_ids := ARRAY[NEW.product_id];
    END IF;
    IF cardinality(NEW.product_ids) > 100 OR EXISTS (
        SELECT
            1
        FROM
            unnest(NEW.product_ids) AS item (id)
    WHERE
        item.id IS NULL OR NOT EXISTS (
        SELECT
            1
        FROM
            public.orzu_products p
        WHERE
            p.id = item.id)) THEN
        RAISE EXCEPTION 'Aksiya uchun mavjud mahsulotlarni tanlang (100 tagacha)';
    END IF;
    NEW.product_id := NEW.product_ids[1];
    RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION public.orzu_sale_price (p_id uuid, p_price bigint)
    RETURNS bigint
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        greatest (1, least (p_price, coalesce(min(
                        CASE WHEN discount_type = 'fixed' THEN
                            p_price - discount_amount
                        ELSE
                            floor(p_price * (100 - discount_percent) / 100.0)::bigint
                        END), p_price)))
    FROM
        public.orzu_promotions
    WHERE (product_id = p_id
        OR p_id = ANY (product_ids))
    AND active
    AND starts_at <= now()
    AND ends_at > now();
$$;
DROP POLICY IF EXISTS promotions_read ON public.orzu_promotions;
CREATE POLICY promotions_read ON public.orzu_promotions
    FOR SELECT TO anon, authenticated
        USING (active
            AND EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_products p
                    JOIN public.orzu_categories c ON c.name = p.category
                WHERE (p.id = product_id OR p.id = ANY (product_ids)) AND p.active AND c.active));

-- admin-refinements-upgrade
LOCK TABLE public.orzu_orders IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS order_number bigint;
CREATE SEQUENCE IF NOT EXISTS public.orzu_order_number_seq;
WITH numbered AS (
    SELECT
        id,
        row_number() OVER (ORDER BY created_at,
            id) + (
        SELECT
            coalesce(max(order_number), 0)
        FROM public.orzu_orders) AS number
FROM
    public.orzu_orders
    WHERE
        order_number IS NULL)
UPDATE
    public.orzu_orders o
SET
    order_number = n.number
FROM
    numbered n
WHERE
    o.id = n.id;
SELECT
    setval('public.orzu_order_number_seq', greatest (coalesce(max(order_number), 0), 1), count(*) > 0)
FROM
    public.orzu_orders;
ALTER SEQUENCE public.orzu_order_number_seq OWNED BY public.orzu_orders.order_number;
ALTER TABLE public.orzu_orders
    ALTER COLUMN order_number SET DEFAULT nextval('public.orzu_order_number_seq');
ALTER TABLE public.orzu_orders
    ALTER COLUMN order_number SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orzu_order_number_unique ON public.orzu_orders (order_number);
CREATE OR REPLACE FUNCTION public.orzu_track_order (p_token uuid)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = ''
    AS $$
    SELECT
        jsonb_build_object('id', id, 'order_number', order_number, 'status', status, 'delivery', delivery, 'created_at', created_at, 'cancel_reason', cancel_reason)
    FROM
        public.orzu_orders
    WHERE
        tracking_token = p_token;
$$;
CREATE OR REPLACE FUNCTION public.orzu_delete_product (p_id uuid)
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    offer public.orzu_promotions%rowtype;
    remaining uuid[];
BEGIN
    IF NOT public.orzu_is_admin () THEN
        RAISE EXCEPTION 'Administrator huquqi talab qilinadi';
    END IF;
    PERFORM
        1
    FROM
        public.orzu_products
    WHERE
        id = p_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Mahsulot topilmadi';
    END IF;
    FOR offer IN
    SELECT
        *
    FROM
        public.orzu_promotions
    WHERE
        product_id = p_id
        OR p_id = ANY (product_ids)
    FOR UPDATE LOOP
        SELECT
            coalesce(array_agg(DISTINCT id), '{}') INTO remaining
        FROM
            unnest(offer.product_ids || ARRAY[offer.product_id]) id
WHERE
    id <> p_id;
        IF cardinality(remaining) = 0 THEN
            DELETE FROM public.orzu_promotions
            WHERE id = offer.id;
        ELSE
            UPDATE
                public.orzu_promotions
            SET
                product_ids = remaining,
                product_id = remaining[1]
            WHERE
                id = offer.id;
        END IF;
    END LOOP;
    DELETE FROM public.orzu_products
    WHERE id = p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.orzu_delete_product (uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_delete_product (uuid) TO authenticated;

-- customer-number-and-offers
LOCK TABLE public.orzu_orders IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.orzu_orders ADD COLUMN IF NOT EXISTS customer_order_number bigint;
WITH ranked AS (
 SELECT id, row_number() OVER(PARTITION BY user_id ORDER BY created_at,id) AS n
 FROM public.orzu_orders
)
UPDATE public.orzu_orders o SET customer_order_number=r.n FROM ranked r
WHERE r.id=o.id AND o.customer_order_number IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orzu_customer_number_unique ON public.orzu_orders(user_id,customer_order_number);
CREATE TABLE IF NOT EXISTS public.orzu_customer_order_counters(user_id uuid PRIMARY KEY, last_number bigint NOT NULL);
REVOKE ALL ON public.orzu_customer_order_counters FROM PUBLIC, anon, authenticated;
INSERT INTO public.orzu_customer_order_counters SELECT user_id,max(customer_order_number) FROM public.orzu_orders WHERE user_id IS NOT NULL GROUP BY user_id
ON CONFLICT(user_id) DO UPDATE SET last_number=greatest(excluded.last_number,orzu_customer_order_counters.last_number);
CREATE OR REPLACE FUNCTION public.orzu_assign_customer_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.user_id IS NOT NULL AND (TG_OP='INSERT' OR OLD.user_id IS DISTINCT FROM NEW.user_id) THEN
 INSERT INTO public.orzu_customer_order_counters VALUES(NEW.user_id,1)
 ON CONFLICT(user_id) DO UPDATE SET last_number=orzu_customer_order_counters.last_number+1
 RETURNING last_number INTO NEW.customer_order_number;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orzu_assign_customer_number ON public.orzu_orders;
CREATE TRIGGER orzu_assign_customer_number BEFORE INSERT OR UPDATE OF user_id ON public.orzu_orders FOR EACH ROW EXECUTE FUNCTION public.orzu_assign_customer_number();
CREATE OR REPLACE FUNCTION public.orzu_sync_notification_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE public.orzu_notifications SET body='Buyurtma No'||NEW.customer_order_number WHERE kind='order' AND href='/account/orders?order='||NEW.id;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orzu_sync_number ON public.orzu_orders;
CREATE TRIGGER orzu_sync_number AFTER UPDATE OF user_id ON public.orzu_orders FOR EACH ROW EXECUTE FUNCTION public.orzu_sync_notification_number();
UPDATE public.orzu_notifications n SET body='Buyurtma No'||o.customer_order_number FROM public.orzu_orders o WHERE n.kind='order' AND n.href='/account/orders?order='||o.id;
ALTER TABLE public.orzu_promotions DROP CONSTRAINT IF EXISTS orzu_promotions_discount_type_check;
ALTER TABLE public.orzu_promotions ADD CONSTRAINT orzu_promotions_discount_type_check CHECK(discount_type IN ('percent','fixed','special_price') AND (discount_type <> 'special_price' OR discount_amount>0));
CREATE OR REPLACE FUNCTION public.orzu_track_order (p_token uuid)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = ''
    AS $$
    SELECT
        jsonb_build_object('id', id, 'order_number', order_number, 'customer_order_number',customer_order_number, 'status', status, 'delivery', delivery, 'created_at', created_at, 'cancel_reason', cancel_reason)
    FROM
        public.orzu_orders
    WHERE
        tracking_token = p_token;
$$;
CREATE OR REPLACE FUNCTION public.orzu_sale_price (p_id uuid, p_price bigint)
    RETURNS bigint
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        greatest (1, least (p_price, coalesce(min(
                        CASE WHEN discount_type='special_price' THEN discount_amount WHEN discount_type = 'fixed' THEN
                            p_price - discount_amount
                        ELSE
                            floor(p_price * (100 - discount_percent) / 100.0)::bigint
                        END), p_price)))
    FROM
        public.orzu_promotions
    WHERE (product_id = p_id
        OR p_id = ANY (product_ids))
    AND active
    AND starts_at <= now()
    AND ends_at > now();
$$;
CREATE OR REPLACE FUNCTION public.orzu_create_notification ()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    label text;
BEGIN
    IF tg_table_name = 'orzu_products' THEN
        IF NEW.active AND (tg_op = 'INSERT' OR NOT OLD.active) THEN
            INSERT INTO public.orzu_notifications (kind, title, body, href)
                VALUES ('product', 'Yangi mahsulot', NEW.name, '/#catalog');
        END IF;
    ELSIF tg_table_name = 'orzu_promotions' THEN
        IF NEW.active AND NEW.ends_at > now() AND (tg_op = 'INSERT' OR NOT OLD.active) THEN
            INSERT INTO public.orzu_notifications (kind, title, body, href)
                VALUES ('promotion', 'Yangi aksiya', NEW.title || ' · ' || CASE WHEN NEW.discount_type IN ('special_price','fixed') THEN
                        NEW.discount_amount || ' so‘m'
                    ELSE
                        NEW.discount_percent || '%'
                    END, '/promotions');
        END IF;
    ELSE
        IF NEW.user_id IS NULL THEN
            RETURN new;
        END IF;
        label := CASE NEW.status
        WHEN 'new' THEN
            'Buyurtma qabul qilindi'
        WHEN 'confirmed' THEN
            'Buyurtma tasdiqlandi'
        WHEN 'preparing' THEN
            'Buyurtma tayyorlanmoqda'
        WHEN 'shipping' THEN
            'Buyurtma yetkazilmoqda'
        WHEN 'ready' THEN
            'Olib ketishga tayyor'
        WHEN 'completed' THEN
            'Buyurtma yakunlandi'
        ELSE
            'Buyurtma bekor qilindi'
        END;
        IF tg_op = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status OR NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
            IF tg_op = 'UPDATE' AND NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
                label := CASE NEW.payment_status
                WHEN 'confirmed' THEN
                    'To‘lov tasdiqlandi'
                WHEN 'rejected' THEN
                    'To‘lov cheki rad etildi'
                ELSE
                    'To‘lov cheki tekshirilmoqda'
                END;
            END IF;
            INSERT INTO public.orzu_notifications (recipient_id, kind, title, body, href)
                VALUES (NEW.user_id, 'order', label, 'Buyurtma No' || NEW.customer_order_number, '/account/orders?order=' || NEW.id);
        END IF;
    END IF;
    RETURN new;
END
$$;

COMMIT;
