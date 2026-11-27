drop policy if exists "Restaurant managers upload menu photos" on storage.objects;
drop policy if exists "Restaurant managers replace menu photos" on storage.objects;
drop policy if exists "Restaurant managers remove menu photos" on storage.objects;

create policy "Restaurant managers upload menu photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'menu-item-photos'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  and public.is_restaurant_manager(((storage.foldername(name))[1])::uuid)
);

create policy "Restaurant managers replace menu photos"
on storage.objects for update to authenticated
using (
  bucket_id = 'menu-item-photos'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  and public.is_restaurant_manager(((storage.foldername(name))[1])::uuid)
)
with check (
  bucket_id = 'menu-item-photos'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  and public.is_restaurant_manager(((storage.foldername(name))[1])::uuid)
);

create policy "Restaurant managers remove menu photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'menu-item-photos'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  and public.is_restaurant_manager(((storage.foldername(name))[1])::uuid)
);
