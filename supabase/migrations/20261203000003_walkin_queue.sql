-- ============================================================================
-- Migration 11: Elderly Walk-In Kiosk Queue & Privacy-Safe Office TV Display
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Adds walk-in submission support on public.service_requests, atomic daily
-- W-001 queue numbering (Asia/Manila), and a zero-PII queue_display_entries
-- mirror table for public real-time updates on /queue-display.
-- ============================================================================

-- 1. Allow walk-in requests without auth accounts & add queue/counter columns
-- ----------------------------------------------------------------------------
alter table public.service_requests
  alter column user_id drop not null;

alter table public.service_requests
  add column if not exists submission_channel text not null default 'online',
  add column if not exists walk_in_full_name text,
  add column if not exists walk_in_contact_number text,
  add column if not exists walk_in_email text,
  add column if not exists queue_date date,
  add column if not exists queue_seq integer,
  add column if not exists queue_number text,
  add column if not exists queue_status text,
  add column if not exists called_at timestamptz,
  add column if not exists counter_amount_received numeric(10, 2),
  add column if not exists counter_completed_by uuid references public.profiles(id) on delete set null,
  add column if not exists counter_completed_at timestamptz;

alter table public.service_requests
  drop constraint if exists service_requests_submission_channel_check;
alter table public.service_requests
  add constraint service_requests_submission_channel_check check (
    submission_channel in ('online', 'walk_in')
  );

alter table public.service_requests
  drop constraint if exists service_requests_queue_status_check;
alter table public.service_requests
  add constraint service_requests_queue_status_check check (
    queue_status is null or queue_status in ('waiting', 'now_serving', 'completed', 'skipped')
  );

alter table public.service_requests
  drop constraint if exists service_requests_counter_amount_check;
alter table public.service_requests
  add constraint service_requests_counter_amount_check check (
    counter_amount_received is null or counter_amount_received >= 0
  );

alter table public.service_requests
  drop constraint if exists service_requests_channel_identity_check;
alter table public.service_requests
  add constraint service_requests_channel_identity_check check (
    (submission_channel = 'online' and user_id is not null)
    or (
      submission_channel = 'walk_in'
      and walk_in_full_name is not null
      and char_length(trim(walk_in_full_name)) >= 2
      and walk_in_contact_number is not null
      and walk_in_contact_number ~ '^\+639[0-9]{9}$'
    )
  );

alter table public.service_requests
  drop constraint if exists service_requests_walkin_queue_fields_check;
alter table public.service_requests
  add constraint service_requests_walkin_queue_fields_check check (
    submission_channel = 'online'
    or (
      submission_channel = 'walk_in'
      and queue_date is not null
      and queue_seq is not null
      and queue_seq > 0
      and queue_number is not null
      and queue_status is not null
    )
  );

-- Scope "one active request per service type per user" strictly to online users
drop index if exists public.service_requests_one_active_per_type_idx;
create unique index service_requests_one_active_per_type_idx
  on public.service_requests (user_id, service_type)
  where submission_channel = 'online'
    and user_id is not null
    and status in ('pending', 'under_review', 'returned', 'approved')
    and archived_at is null;

-- Walk-in queue uniqueness & active staff/display indexes
create unique index if not exists service_requests_walkin_queue_date_seq_idx
  on public.service_requests (queue_date, queue_seq)
  where submission_channel = 'walk_in';

create index if not exists service_requests_walkin_active_queue_idx
  on public.service_requests (queue_date, queue_status, queue_seq)
  where submission_channel = 'walk_in'
    and archived_at is null;

create index if not exists service_requests_counter_completed_by_idx
  on public.service_requests (counter_completed_by)
  where counter_completed_by is not null;

-- 2. Atomic daily queue sequence counter table (server-only via triggers)
-- ----------------------------------------------------------------------------
create table if not exists public.walk_in_queue_counters (
  queue_date date primary key,
  last_seq integer not null default 0 check (last_seq >= 0)
);

alter table public.walk_in_queue_counters enable row level security;

drop policy if exists "walk_in_queue_counters_deny_clients" on public.walk_in_queue_counters;
create policy "walk_in_queue_counters_deny_clients"
  on public.walk_in_queue_counters for all
  to anon, authenticated
  using (false)
  with check (false);

-- 3. Trigger functions: atomic W-001 numbering + walk-in-safe audit & state machine
-- ----------------------------------------------------------------------------
create or replace function public.before_insert_service_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead_days integer := 2;
  v_capacity integer := 15;
  v_schedule_dow smallint;
  v_today_manila date := (now() at time zone 'Asia/Manila')::date;
  v_item_count integer := 0;
  v_legacy_count integer := 0;
  v_next_seq integer;
begin
  if new.reference_no is null or length(trim(new.reference_no)) = 0 then
    new.reference_no := 'PK-' || to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-' ||
      lpad(nextval('public.service_request_ref_seq')::text, 5, '0');
  end if;

  if new.submission_channel = 'walk_in' then
    new.queue_date := v_today_manila;

    insert into public.walk_in_queue_counters (queue_date, last_seq)
    values (v_today_manila, 1)
    on conflict (queue_date) do update
      set last_seq = public.walk_in_queue_counters.last_seq + 1
    returning last_seq into v_next_seq;

    new.queue_seq := v_next_seq;
    new.queue_number := 'W-' ||
      case
        when v_next_seq < 1000 then lpad(v_next_seq::text, 3, '0')
        else v_next_seq::text
      end;
    new.queue_status := coalesce(new.queue_status, 'waiting');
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

revoke execute on function public.before_insert_service_request() from public, anon, authenticated;

create or replace function public.handle_service_request_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs (
      actor_id,
      action,
      entity,
      entity_id,
      old_status,
      new_status,
      metadata
    )
    values (
      coalesce((select auth.uid()), new.user_id),
      'request_created',
      'service_requests',
      new.id,
      null,
      new.status::text,
      jsonb_build_object(
        'submission_channel', new.submission_channel,
        'queue_number', new.queue_number
      )
    );
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    if not (
      (old.status = 'pending' and new.status in ('under_review', 'cancelled'))
      or (old.status = 'under_review' and new.status in ('approved', 'returned', 'declined'))
      or (old.status = 'returned' and new.status in ('under_review', 'cancelled'))
      or (old.status = 'approved' and new.status in ('completed', 'expired'))
    ) then
      raise exception 'Invalid status transition from % to %.', old.status, new.status;
    end if;

    insert into public.audit_logs (actor_id, action, entity, entity_id, old_status, new_status, metadata)
    values (
      (select auth.uid()),
      'status_changed',
      'service_requests',
      new.id,
      old.status::text,
      new.status::text,
      jsonb_build_object('remarks', new.staff_remarks, 'claim_date', new.claim_date)
    );
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_service_request_status_change() from public, anon, authenticated;

-- 4. Privacy-safe zero-PII TV queue display mirror table & Realtime publication
-- ----------------------------------------------------------------------------
create table if not exists public.queue_display_entries (
  request_id uuid primary key references public.service_requests(id) on delete cascade,
  queue_date date not null,
  queue_seq integer not null,
  queue_number text not null,
  service_type public.service_type not null,
  request_status public.request_status not null,
  queue_status text not null check (queue_status in ('waiting', 'now_serving', 'completed', 'skipped')),
  called_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists queue_display_entries_date_status_seq_idx
  on public.queue_display_entries (queue_date, queue_status, queue_seq);

alter table public.queue_display_entries enable row level security;

drop policy if exists "queue_display_entries_select_today_public" on public.queue_display_entries;
create policy "queue_display_entries_select_today_public"
  on public.queue_display_entries for select
  to anon, authenticated
  using (queue_date = (now() at time zone 'Asia/Manila')::date);

create or replace function public.sync_queue_display_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.submission_channel <> 'walk_in' then
    return new;
  end if;

  if new.archived_at is not null
     or new.status in (
       'cancelled'::public.request_status,
       'declined'::public.request_status,
       'expired'::public.request_status
     ) then
    delete from public.queue_display_entries where request_id = new.id;
    return new;
  end if;

  insert into public.queue_display_entries (
    request_id,
    queue_date,
    queue_seq,
    queue_number,
    service_type,
    request_status,
    queue_status,
    called_at,
    updated_at
  )
  values (
    new.id,
    new.queue_date,
    new.queue_seq,
    new.queue_number,
    new.service_type,
    new.status,
    coalesce(new.queue_status, 'waiting'),
    new.called_at,
    now()
  )
  on conflict (request_id) do update
    set queue_date = excluded.queue_date,
        queue_seq = excluded.queue_seq,
        queue_number = excluded.queue_number,
        service_type = excluded.service_type,
        request_status = excluded.request_status,
        queue_status = excluded.queue_status,
        called_at = excluded.called_at,
        updated_at = excluded.updated_at;

  return new;
end;
$$;

revoke execute on function public.sync_queue_display_entry() from public, anon, authenticated;

drop trigger if exists tr_sync_queue_display_entry on public.service_requests;
create trigger tr_sync_queue_display_entry
  after insert or update on public.service_requests
  for each row execute function public.sync_queue_display_entry();

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'queue_display_entries'
  ) then
    execute 'alter publication supabase_realtime add table public.queue_display_entries';
  end if;
end
$$;
