-- ============================================================================
-- Migration: Soft-Archive Support for In-App Notifications (`archived_at`)
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Description:
--   - Adds `archived_at timestamptz` to `public.notifications` so users can
--     clear their bell feed without hard-deleting audit/activity records
--     (RA 10173 "archive, never delete").
--   - Adds partial indexes for active & active-unread lookups.
--   - Updates `guard_notification_read_update()` so authenticated owners may
--     set `archived_at` once (preventing un-archive tampering) while keeping all
--     notification content fields immutable.
-- ============================================================================

alter table public.notifications
  add column if not exists archived_at timestamptz;

create index if not exists notifications_user_active_created_idx
  on public.notifications (user_id, created_at desc)
  where archived_at is null;

create index if not exists notifications_user_active_unread_idx
  on public.notifications (user_id, created_at desc)
  where archived_at is null and is_read = false;

create or replace function public.guard_notification_read_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    new.id is distinct from old.id
    or new.user_id is distinct from old.user_id
    or new.type is distinct from old.type
    or new.title is distinct from old.title
    or new.message is distinct from old.message
    or new.href is distinct from old.href
    or new.request_id is distinct from old.request_id
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Only read status and archive fields may be updated on notifications.';
  end if;

  if old.archived_at is not null and new.archived_at is null then
    raise exception 'Archived notifications cannot be unarchived.';
  end if;

  if new.archived_at is not null then
    new.is_read := true;
    new.read_at := coalesce(old.read_at, new.read_at, now());
    return new;
  end if;

  if new.is_read = true and old.is_read = false and new.read_at is null then
    new.read_at := now();
  elsif new.is_read = false then
    new.read_at := null;
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_notification_read_update() from public, anon, authenticated;
