alter table public.menu_items
  add column if not exists portion text not null default '',
  add column if not exists spice_level text,
  add column if not exists dietary_tags text[] not null default '{}',
  add column if not exists allergens text[] not null default '{}',
  add column if not exists photo_url text;

alter table public.menu_items
  add constraint menu_items_spice_level_check
  check (spice_level is null or spice_level in ('Mild', 'Medium', 'Hot'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-item-photos', 'menu-item-photos', true, 4194304, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 4194304, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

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
