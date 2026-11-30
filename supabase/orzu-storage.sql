-- Run after orzu-schema.sql. Safe to rerun; does not delete images.
begin;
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
commit;
