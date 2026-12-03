-- ============================================================================
-- Migration 10: Optional Cover Images for Parish Announcements
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Adds image_path + image_alt on public.announcements and provisions a public
-- 'announcement-images' Storage bucket with staff/admin-only write RLS.
-- ============================================================================

-- 1. Extend public.announcements with optional cover image fields
-- ----------------------------------------------------------------------------
alter table public.announcements
  add column if not exists image_path text,
  add column if not exists image_alt text;

alter table public.announcements
  drop constraint if exists announcements_image_alt_length_check;

alter table public.announcements
  add constraint announcements_image_alt_length_check check (
    image_alt is null or char_length(image_alt) <= 200
  ) not valid;

-- 2. Public Storage bucket for published announcement cover posters
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'announcement-images',
  'announcement-images',
  true,
  5242880, -- 5 MB max
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- 3. Storage RLS on storage.objects using private.is_staff_or_admin()
-- ----------------------------------------------------------------------------
drop policy if exists "storage_announcement_images_select_public" on storage.objects;
create policy "storage_announcement_images_select_public"
  on storage.objects for select
  to anon, authenticated
  using (
    bucket_id = 'announcement-images'
    and (
      (select private.is_staff_or_admin())
      or exists (
        select 1
        from public.announcements a
        where a.image_path = storage.objects.name
          and a.is_published = true
          and a.archived_at is null
      )
    )
  );

drop policy if exists "storage_announcement_images_insert_staff" on storage.objects;
create policy "storage_announcement_images_insert_staff"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'announcement-images'
    and (select private.is_staff_or_admin())
  );

drop policy if exists "storage_announcement_images_update_staff" on storage.objects;
create policy "storage_announcement_images_update_staff"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'announcement-images'
    and (select private.is_staff_or_admin())
  )
  with check (
    bucket_id = 'announcement-images'
    and (select private.is_staff_or_admin())
  );

drop policy if exists "storage_announcement_images_delete_staff" on storage.objects;
create policy "storage_announcement_images_delete_staff"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'announcement-images'
    and (select private.is_staff_or_admin())
  );
