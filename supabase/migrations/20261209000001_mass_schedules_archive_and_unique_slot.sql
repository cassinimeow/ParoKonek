-- ============================================================================
-- Migration: Soft-archive and unique active (day_of_week, mass_time) slot
--            for public.mass_schedules
-- Ensures admins can archive/restore schedules without hard-deleting rows
-- referenced by existing requests, and prevents duplicate active time slots
-- on the same day of the week.
-- ============================================================================

alter table public.mass_schedules
  add column if not exists archived_at timestamptz;

-- Defensively soft-archive any duplicate (day_of_week, mass_time) active rows
-- before creating the partial unique index, keeping the active/oldest row.
with ranked as (
  select
    id,
    row_number() over (
      partition by day_of_week, mass_time
      order by is_active desc, created_at asc, id asc
    ) as rn
  from public.mass_schedules
  where archived_at is null
)
update public.mass_schedules ms
set
  archived_at = now(),
  is_active = false
from ranked r
where ms.id = r.id
  and r.rn > 1;

alter table public.mass_schedules
  drop constraint if exists mass_schedules_day_time_label_key;

create unique index if not exists mass_schedules_active_day_time_idx
  on public.mass_schedules (day_of_week, mass_time)
  where archived_at is null;

create index if not exists mass_schedules_active_lookup_idx
  on public.mass_schedules (day_of_week, mass_time)
  where is_active = true and archived_at is null;
