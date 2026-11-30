-- OrZu Mebel: run once in a NEW Supabase project's SQL Editor.
-- This schema deliberately uses its own orzu_* tables. No existing shop data is changed.
begin;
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
commit;
