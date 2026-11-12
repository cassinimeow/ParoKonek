-- ============================================================================
-- Migration 01: Initial Schema, Constraints, and Business-Rule Triggers
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- ============================================================================

-- 1. ENUM TYPES
-- ----------------------------------------------------------------------------
create type public.user_role as enum (
  'parishioner',
  'staff',
  'admin'
);

create type public.service_type as enum (
  'baptismal_cert',
  'mass_intention'
);

create type public.request_status as enum (
  'pending',
  'under_review',
  'returned',
  'approved',
  'completed',
  'declined',
  'expired',
  'cancelled'
);

create type public.document_review_status as enum (
  'pending',
  'accepted',
  'rejected'
);

create type public.ticket_status as enum (
  'active',
  'used',
  'expired'
);

-- 2. TABLES
-- ----------------------------------------------------------------------------

-- 2.1 profiles: 1-to-1 extension of auth.users
create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  email text not null,
  full_name text not null default '',
  contact_number text,
  role public.user_role not null default 'parishioner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.2 mass_schedules: weekly mass times and intention capacity
create table public.mass_schedules (
  id uuid primary key default gen_random_uuid(),
  day_of_week smallint not null check (day_of_week between 0 and 6), -- 0 = Sunday .. 6 = Saturday
  mass_time time not null,
  label text not null, -- e.g. 'Tagalog Mass', 'English Mass', 'Devotional Mass'
  language text not null default 'Tagalog',
  intention_capacity integer not null default 15 check (intention_capacity > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mass_schedules_day_time_label_key unique (day_of_week, mass_time, label)
);

-- 2.3 office_hours: parish office operating days, hours, and lunch break
create table public.office_hours (
  day_of_week smallint primary key check (day_of_week between 0 and 6),
  day_name text not null,
  is_open boolean not null default true,
  open_time time not null default '09:00:00',
  close_time time not null default '18:00:00',
  break_start time default '12:00:00',
  break_end time default '14:00:00',
  updated_at timestamptz not null default now(),
  constraint office_hours_valid_window check (close_time > open_time),
  constraint office_hours_valid_break check (
    (break_start is null and break_end is null)
    or (break_start is not null and break_end is not null and break_end > break_start)
  )
);

-- 2.4 closed_dates: holidays and special closed dates blocked for claiming
create table public.closed_dates (
  id uuid primary key default gen_random_uuid(),
  closed_date date not null unique,
  reason text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 2.5 service_settings: configurable rules per service type + parish metadata
create table public.service_settings (
  service_type public.service_type primary key,
  display_name text not null,
  min_lead_days integer not null default 0 check (min_lead_days >= 0),
  processing_working_days integer not null default 3 check (processing_working_days >= 0),
  ticket_validity_working_days integer not null default 7 check (ticket_validity_working_days >= 1),
  default_capacity integer not null default 15 check (default_capacity >= 1),
  is_accepting_requests boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Sequence for human-friendly request numbers (e.g., PK-2026-00001)
create sequence public.service_request_ref_seq start 1;

-- 2.6 service_requests: Baptismal Certificate requests and Mass Intentions
create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique,
  user_id uuid not null references public.profiles(id) on delete restrict,
  service_type public.service_type not null,
  status public.request_status not null default 'pending',
  form_payload jsonb not null default '{}'::jsonb,
  mass_schedule_id uuid references public.mass_schedules(id) on delete restrict,
  mass_date date,
  staff_remarks text,
  claim_date date,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_requests_mass_fields_check check (
    (service_type = 'mass_intention' and mass_schedule_id is not null and mass_date is not null)
    or (service_type = 'baptismal_cert')
  ),
  constraint service_requests_declined_or_returned_remarks check (
    (status in ('declined', 'returned') and staff_remarks is not null and length(trim(staff_remarks)) > 0)
    or (status not in ('declined', 'returned'))
  ),
  constraint service_requests_approved_claim_date check (
    (status = 'approved' and claim_date is not null)
    or (status <> 'approved')
  )
);

-- Enforce at most ONE active request per service type per user
create unique index service_requests_one_active_per_type_idx
  on public.service_requests (user_id, service_type)
  where status in ('pending', 'under_review', 'returned', 'approved')
    and archived_at is null;

create index service_requests_user_id_idx on public.service_requests (user_id);
create index service_requests_status_idx on public.service_requests (status);
create index service_requests_mass_slot_idx on public.service_requests (mass_schedule_id, mass_date);

-- 2.7 request_documents: uploaded requirement files metadata
create table public.request_documents (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete restrict,
  storage_path text not null unique,
  label text not null,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880), -- max 5 MB
  review_status public.document_review_status not null default 'pending',
  remarks text,
  uploaded_at timestamptz not null default now()
);

create index request_documents_request_id_idx on public.request_documents (request_id);

-- 2.8 tickets: single-use QR code tickets generated on approval
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.service_requests(id) on delete restrict,
  ticket_code text not null unique, -- random code only, NO personal data
  status public.ticket_status not null default 'active',
  valid_until timestamptz not null,
  amount_received numeric(10, 2) check (amount_received is null or amount_received >= 0),
  scanned_by uuid references public.profiles(id) on delete set null,
  scanned_at timestamptz,
  created_at timestamptz not null default now()
);

create index tickets_ticket_code_idx on public.tickets (ticket_code);

-- 2.9 announcements: public parish news and schedule updates
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  body text not null check (length(trim(body)) > 0),
  posted_by uuid references public.profiles(id) on delete set null,
  is_published boolean not null default false,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index announcements_published_idx
  on public.announcements (is_published, published_at desc)
  where archived_at is null;

-- 2.10 audit_logs: immutable record of status and entity changes
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid not null,
  old_status text,
  new_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);

-- 3. HELPER FUNCTIONS & TRIGGERS
-- ----------------------------------------------------------------------------

-- 3.1 Keep updated_at current on row updates
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

create trigger set_mass_schedules_updated_at
  before update on public.mass_schedules
  for each row execute function public.handle_updated_at();

create trigger set_office_hours_updated_at
  before update on public.office_hours
  for each row execute function public.handle_updated_at();

create trigger set_service_settings_updated_at
  before update on public.service_settings
  for each row execute function public.handle_updated_at();

create trigger set_service_requests_updated_at
  before update on public.service_requests
  for each row execute function public.handle_updated_at();

create trigger set_announcements_updated_at
  before update on public.announcements
  for each row execute function public.handle_updated_at();

-- 3.2 Automatically create a parishioner profile when an auth user signs up
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, contact_number, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'contact_number',
    'parishioner' -- Public sign-ups are always parishioner
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert or update of email on auth.users
  for each row execute function public.handle_new_auth_user();

-- 3.3 Generate human-friendly reference_no (e.g. PK-2026-00001) on new requests
--     and validate Mass Intention lead time (2 days) + schedule capacity
create or replace function public.before_insert_service_request()
returns trigger
language plpgsql
as $$
declare
  v_lead_days integer := 2;
  v_capacity integer := 15;
  v_current_count integer := 0;
begin
  if new.reference_no is null or length(trim(new.reference_no)) = 0 then
    new.reference_no := 'PK-' || to_char(now(), 'YYYY') || '-' ||
      lpad(nextval('public.service_request_ref_seq')::text, 5, '0');
  end if;

  -- Enforce Mass Intention business rules: >= 2 days lead time and capacity cap
  if new.service_type = 'mass_intention' then
    select coalesce(min_lead_days, 2)
      into v_lead_days
      from public.service_settings
     where service_type = 'mass_intention';

    if new.mass_date < (current_date + v_lead_days) then
      raise exception 'Mass intentions must be submitted at least % days before the mass date.', v_lead_days;
    end if;

    select intention_capacity
      into v_capacity
      from public.mass_schedules
     where id = new.mass_schedule_id
       and is_active = true;

    if v_capacity is null then
      raise exception 'Selected mass schedule is not active or does not exist.';
    end if;

    select count(*)
      into v_current_count
      from public.service_requests
     where mass_schedule_id = new.mass_schedule_id
       and mass_date = new.mass_date
       and status in ('pending', 'under_review', 'returned', 'approved', 'completed')
       and archived_at is null;

    if v_current_count >= v_capacity then
      raise exception 'This mass schedule has reached its maximum capacity of % intentions.', v_capacity;
    end if;
  end if;

  return new;
end;
$$;

create trigger tr_before_insert_service_request
  before insert on public.service_requests
  for each row execute function public.before_insert_service_request();

-- 3.4 Validate request status lifecycle transitions & write to audit_logs
create or replace function public.handle_service_request_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs (actor_id, action, entity, entity_id, old_status, new_status)
    values (coalesce(auth.uid(), new.user_id), 'request_created', 'service_requests', new.id, null, new.status::text);
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    -- Validate allowed state transitions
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
      auth.uid(),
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

create trigger tr_service_request_status_audit
  after insert or update on public.service_requests
  for each row execute function public.handle_service_request_status_change();

