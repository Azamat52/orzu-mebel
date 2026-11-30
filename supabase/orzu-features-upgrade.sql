-- Run after orzu-design-upgrade.sql. Preserves existing shop data.
begin;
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
commit;
