-- ============================================================================
-- Migration 08: v2 Service Settings, Certificate Constraints & Multi-Intention Items
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Backward-compatible with v1: existing baptismal_cert & mass_intention rows
-- keep working seamlessly alongside the 5 new certificate services and
-- grouped multi-intention schedules.
-- ============================================================================

-- 1. Extend service_settings with category + display ordering and seed v2 services
-- ----------------------------------------------------------------------------
alter table public.service_settings
  add column if not exists service_category text not null default 'certificate'
    check (service_category in ('certificate', 'service')),
  add column if not exists sort_order integer not null default 100;

update public.service_settings
   set service_category = 'certificate',
       sort_order = 1
 where service_type = 'baptismal_cert';

update public.service_settings
   set service_category = 'service',
       sort_order = 2
 where service_type = 'mass_intention';

insert into public.service_settings (
  service_type,
  display_name,
  min_lead_days,
  processing_working_days,
  ticket_validity_working_days,
  default_capacity,
  is_accepting_requests,
  service_category,
  sort_order
)
values
  ('first_communion_cert', '1st Communion Certificate', 0, 3, 7, 15, true, 'certificate', 3),
  ('confirmation_cert', 'Confirmation (Kumpil) Certificate', 0, 3, 7, 15, true, 'certificate', 4),
  ('good_moral_cert', 'Certificate of Good Moral', 0, 3, 7, 15, true, 'certificate', 5),
  ('permission_cert', 'Parish Permission Letter', 0, 3, 7, 15, true, 'certificate', 6),
  ('no_record_cert', 'Certificate of No Record (Baptism / 1st Communion)', 0, 3, 7, 15, true, 'certificate', 7)
on conflict (service_type) do update
  set service_category = excluded.service_category,
      sort_order = excluded.sort_order;

-- 2. Allow all non-mass_intention service types in service_requests check constraint
-- ----------------------------------------------------------------------------
alter table public.service_requests
  drop constraint if exists service_requests_mass_fields_check;

alter table public.service_requests
  add constraint service_requests_mass_fields_check check (
    (service_type = 'mass_intention' and mass_schedule_id is not null and mass_date is not null)
    or (service_type <> 'mass_intention')
  );

alter table public.service_requests
  drop constraint if exists service_requests_staff_remarks_length_check;

alter table public.service_requests
  add constraint service_requests_staff_remarks_length_check check (
    staff_remarks is null or char_length(staff_remarks) <= 300
  ) not valid;

alter table public.request_documents
  drop constraint if exists request_documents_remarks_length_check;

alter table public.request_documents
  add constraint request_documents_remarks_length_check check (
    remarks is null or char_length(remarks) <= 300
  ) not valid;

-- 3. Normalized child table for grouped Multi-Intention Mass schedules
-- ----------------------------------------------------------------------------
create table if not exists public.mass_intention_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  sort_index smallint not null default 0 check (sort_index >= 0 and sort_index < 10),
  intention_type text not null check (
    intention_type in ('thanksgiving', 'healing', 'departed_souls', 'special_intention')
  ),
  intention_names text not null check (
    char_length(trim(intention_names)) >= 2 and char_length(intention_names) <= 300
  ),
  mass_date date not null,
  mass_schedule_id uuid not null references public.mass_schedules(id) on delete restrict,
  additional_notes text not null default '' check (char_length(additional_notes) <= 150),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mass_intention_items_request_id_idx
  on public.mass_intention_items (request_id, sort_index)
  where archived_at is null;

create index if not exists mass_intention_items_slot_idx
  on public.mass_intention_items (mass_schedule_id, mass_date)
  where archived_at is null;

alter table public.mass_intention_items enable row level security;

drop policy if exists "mass_intention_items_select_owner_or_staff" on public.mass_intention_items;
create policy "mass_intention_items_select_owner_or_staff"
  on public.mass_intention_items for select
  to authenticated
  using (
    (select private.is_staff_or_admin())
    or exists (
      select 1
      from public.service_requests sr
      where sr.id = mass_intention_items.request_id
        and sr.user_id = (select auth.uid())
    )
  );

drop policy if exists "mass_intention_items_insert_owner" on public.mass_intention_items;
create policy "mass_intention_items_insert_owner"
  on public.mass_intention_items for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.service_requests sr
      where sr.id = mass_intention_items.request_id
        and sr.user_id = (select auth.uid())
        and sr.service_type = 'mass_intention'::public.service_type
        and sr.status in ('pending'::public.request_status, 'returned'::public.request_status)
    )
  );

drop policy if exists "mass_intention_items_update_staff" on public.mass_intention_items;
drop policy if exists "mass_intention_items_update_owner_or_staff" on public.mass_intention_items;
create policy "mass_intention_items_update_owner_or_staff"
  on public.mass_intention_items for update
  to authenticated
  using (
    (select private.is_staff_or_admin())
    or exists (
      select 1
      from public.service_requests sr
      where sr.id = mass_intention_items.request_id
        and sr.user_id = (select auth.uid())
        and sr.service_type = 'mass_intention'::public.service_type
        and sr.status = 'returned'::public.request_status
        and sr.archived_at is null
    )
  )
  with check (
    (select private.is_staff_or_admin())
    or exists (
      select 1
      from public.service_requests sr
      where sr.id = mass_intention_items.request_id
        and sr.user_id = (select auth.uid())
        and sr.service_type = 'mass_intention'::public.service_type
        and sr.status = 'returned'::public.request_status
        and sr.archived_at is null
    )
  );

-- 4. Server-enforced lead-day, weekday & per-slot capacity triggers (Manila TZ)
-- ----------------------------------------------------------------------------
create or replace function public.before_insert_service_request()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_lead_days integer := 2;
  v_capacity integer := 15;
  v_schedule_dow smallint;
  v_today_manila date := (now() at time zone 'Asia/Manila')::date;
  v_item_count integer := 0;
  v_legacy_count integer := 0;
begin
  if new.reference_no is null or length(trim(new.reference_no)) = 0 then
    new.reference_no := 'PK-' || to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-' ||
      lpad(nextval('public.service_request_ref_seq')::text, 5, '0');
  end if;

  if new.service_type = 'mass_intention'::public.service_type then
    select coalesce(min_lead_days, 2)
      into v_lead_days
      from public.service_settings
     where service_type = 'mass_intention'::public.service_type;

    if new.mass_date < (v_today_manila + v_lead_days) then
      raise exception 'Mass intentions must be submitted at least % days before the mass date.', v_lead_days;
    end if;

    select intention_capacity, day_of_week
      into v_capacity, v_schedule_dow
      from public.mass_schedules
     where id = new.mass_schedule_id
       and is_active = true;

    if v_capacity is null then
      raise exception 'Selected mass schedule is not active or does not exist.';
    end if;

    if v_schedule_dow <> extract(dow from new.mass_date)::smallint then
      raise exception 'Selected mass schedule does not match the weekday of the chosen mass date.';
    end if;

    -- Count active multi-intention child items PLUS legacy single-row requests without child items
    select count(*)
      into v_item_count
      from public.mass_intention_items mi
      join public.service_requests sr on sr.id = mi.request_id
     where mi.mass_schedule_id = new.mass_schedule_id
       and mi.mass_date = new.mass_date
       and mi.archived_at is null
       and sr.status in ('pending', 'under_review', 'returned', 'approved', 'completed')
       and sr.archived_at is null;

    select count(*)
      into v_legacy_count
      from public.service_requests sr
     where sr.service_type = 'mass_intention'::public.service_type
       and sr.mass_schedule_id = new.mass_schedule_id
       and sr.mass_date = new.mass_date
       and sr.status in ('pending', 'under_review', 'returned', 'approved', 'completed')
       and sr.archived_at is null
       and not exists (
         select 1
         from public.mass_intention_items mi
         where mi.request_id = sr.id
           and mi.archived_at is null
       );

    if (v_item_count + v_legacy_count) >= v_capacity then
      raise exception 'This mass schedule has reached its maximum capacity of % intentions.', v_capacity;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.before_insert_mass_intention_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_lead_days integer := 2;
  v_capacity integer := 15;
  v_schedule_dow smallint;
  v_today_manila date := (now() at time zone 'Asia/Manila')::date;
  v_item_count integer := 0;
  v_legacy_count integer := 0;
begin
  -- Skip capacity checks when archiving an item
  if new.archived_at is not null then
    return new;
  end if;

  select coalesce(min_lead_days, 2)
    into v_lead_days
    from public.service_settings
   where service_type = 'mass_intention'::public.service_type;

  if new.mass_date < (v_today_manila + v_lead_days) then
    raise exception 'Each mass intention must be scheduled at least % days before the mass date.', v_lead_days;
  end if;

  select intention_capacity, day_of_week
    into v_capacity, v_schedule_dow
    from public.mass_schedules
   where id = new.mass_schedule_id
     and is_active = true;

  if v_capacity is null then
    raise exception 'Selected mass schedule is not active or does not exist.';
  end if;

  if v_schedule_dow <> extract(dow from new.mass_date)::smallint then
    raise exception 'Selected mass schedule does not match the weekday of the chosen mass date.';
  end if;

  -- Exclude the parent request itself from legacy count so item #1 is not double-counted
  select count(*)
    into v_item_count
    from public.mass_intention_items mi
    join public.service_requests sr on sr.id = mi.request_id
   where mi.mass_schedule_id = new.mass_schedule_id
     and mi.mass_date = new.mass_date
     and mi.archived_at is null
     and sr.status in ('pending', 'under_review', 'returned', 'approved', 'completed')
     and sr.archived_at is null;

  select count(*)
    into v_legacy_count
    from public.service_requests sr
   where sr.id <> new.request_id
     and sr.service_type = 'mass_intention'::public.service_type
     and sr.mass_schedule_id = new.mass_schedule_id
     and sr.mass_date = new.mass_date
     and sr.status in ('pending', 'under_review', 'returned', 'approved', 'completed')
     and sr.archived_at is null
     and not exists (
       select 1
       from public.mass_intention_items mi
       where mi.request_id = sr.id
         and mi.archived_at is null
     );

  if (v_item_count + v_legacy_count) >= v_capacity then
    raise exception 'Selected mass schedule on % has reached its maximum capacity of % intentions.', new.mass_date, v_capacity;
  end if;

  return new;
end;
$$;

create or replace function public.before_update_mass_intention_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_lead_days integer := 2;
  v_capacity integer := 15;
  v_schedule_dow smallint;
  v_today_manila date := (now() at time zone 'Asia/Manila')::date;
  v_item_count integer := 0;
  v_legacy_count integer := 0;
begin
  if new.archived_at is null and (
    new.mass_date is distinct from old.mass_date
    or new.mass_schedule_id is distinct from old.mass_schedule_id
    or old.archived_at is not null
  ) then
    select coalesce(min_lead_days, 2)
      into v_lead_days
      from public.service_settings
     where service_type = 'mass_intention'::public.service_type;

    if new.mass_date < (v_today_manila + v_lead_days) then
      raise exception 'Each mass intention must be scheduled at least % days before the mass date.', v_lead_days;
    end if;

    select intention_capacity, day_of_week
      into v_capacity, v_schedule_dow
      from public.mass_schedules
     where id = new.mass_schedule_id
       and is_active = true;

    if v_capacity is null then
      raise exception 'Selected mass schedule is not active or does not exist.';
    end if;

    if v_schedule_dow <> extract(dow from new.mass_date)::smallint then
      raise exception 'Selected mass schedule does not match the weekday of the chosen mass date.';
    end if;

    select count(*)
      into v_item_count
      from public.mass_intention_items mi
      join public.service_requests sr on sr.id = mi.request_id
     where mi.id <> new.id
       and mi.mass_schedule_id = new.mass_schedule_id
       and mi.mass_date = new.mass_date
       and mi.archived_at is null
       and sr.status in ('pending', 'under_review', 'returned', 'approved', 'completed')
       and sr.archived_at is null;

    select count(*)
      into v_legacy_count
      from public.service_requests sr
     where sr.id <> new.request_id
       and sr.service_type = 'mass_intention'::public.service_type
       and sr.mass_schedule_id = new.mass_schedule_id
       and sr.mass_date = new.mass_date
       and sr.status in ('pending', 'under_review', 'returned', 'approved', 'completed')
       and sr.archived_at is null
       and not exists (
         select 1
         from public.mass_intention_items mi
         where mi.request_id = sr.id
           and mi.archived_at is null
       );

    if (v_item_count + v_legacy_count) >= v_capacity then
      raise exception 'Selected mass schedule on % has reached its maximum capacity of % intentions.', new.mass_date, v_capacity;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tr_before_insert_mass_intention_item on public.mass_intention_items;
create trigger tr_before_insert_mass_intention_item
  before insert on public.mass_intention_items
  for each row execute function public.before_insert_mass_intention_item();

drop trigger if exists tr_before_update_mass_intention_item on public.mass_intention_items;
create trigger tr_before_update_mass_intention_item
  before update on public.mass_intention_items
  for each row execute function public.before_update_mass_intention_item();

revoke execute on function public.before_insert_service_request() from public, anon, authenticated;
revoke execute on function public.before_insert_mass_intention_item() from public, anon, authenticated;
revoke execute on function public.before_update_mass_intention_item() from public, anon, authenticated;

-- 5. Add mass_intention_items to supabase_realtime publication
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'mass_intention_items'
     ) then
    alter publication supabase_realtime add table public.mass_intention_items;
  end if;
end;
$$;
