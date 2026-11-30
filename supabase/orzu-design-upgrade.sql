-- Run once after orzu-schema.sql. Safe to rerun; preserves products and orders.
begin;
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
commit;

-- After running this script, run a separate query with YOUR existing Auth user UUID:
-- insert into public.orzu_admin_logins(user_id, username)
-- values ('YOUR_AUTH_USER_UUID', 'admin')
-- on conflict (user_id) do update set username=excluded.username;
