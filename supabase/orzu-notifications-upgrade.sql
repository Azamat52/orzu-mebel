begin;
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
commit;
