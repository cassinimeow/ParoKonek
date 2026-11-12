-- ============================================================================
-- Migration 02: Row Level Security (RLS) Policies & Private Storage Bucket
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Aligned with Republic Act No. 10173 (Data Privacy Act of 2012)
-- ============================================================================

-- 1. ROLE HELPER FUNCTIONS (SECURITY DEFINER to avoid RLS recursion)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_staff_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('staff', 'admin'), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

-- Prevent non-admins from changing a profile's role or email directly
create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only administrators can change user roles.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Email cannot be modified directly on profiles.';
    end if;
  end if;
  return new;
end;
$$;

create trigger tr_protect_profile_privileged_fields
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_fields();

-- 2. ENABLE ROW LEVEL SECURITY ON EVERY TABLE
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.mass_schedules enable row level security;
alter table public.office_hours enable row level security;
alter table public.closed_dates enable row level security;
alter table public.service_settings enable row level security;
alter table public.service_requests enable row level security;
alter table public.request_documents enable row level security;
alter table public.tickets enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_logs enable row level security;

-- 3. RLS POLICIES (NO DELETE POLICIES — records are archived, never deleted)
-- ----------------------------------------------------------------------------

-- 3.1 profiles
create policy "profiles_select_own_or_staff"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_staff_or_admin());

create policy "profiles_update_own_or_admin"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- 3.2 mass_schedules (publicly readable; admin manages)
create policy "mass_schedules_select_all"
  on public.mass_schedules for select
  to anon, authenticated
  using (true);

create policy "mass_schedules_insert_admin"
  on public.mass_schedules for insert
  to authenticated
  with check (public.is_admin());

create policy "mass_schedules_update_admin"
  on public.mass_schedules for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3.3 office_hours (publicly readable; admin manages)
create policy "office_hours_select_all"
  on public.office_hours for select
  to anon, authenticated
  using (true);

create policy "office_hours_insert_admin"
  on public.office_hours for insert
  to authenticated
  with check (public.is_admin());

create policy "office_hours_update_admin"
  on public.office_hours for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3.4 closed_dates (publicly readable; admin manages)
create policy "closed_dates_select_all"
  on public.closed_dates for select
  to anon, authenticated
  using (true);

create policy "closed_dates_insert_admin"
  on public.closed_dates for insert
  to authenticated
  with check (public.is_admin());

create policy "closed_dates_update_admin"
  on public.closed_dates for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3.5 service_settings (publicly readable; admin manages)
create policy "service_settings_select_all"
  on public.service_settings for select
  to anon, authenticated
  using (true);

create policy "service_settings_insert_admin"
  on public.service_settings for insert
  to authenticated
  with check (public.is_admin());

create policy "service_settings_update_admin"
  on public.service_settings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3.6 service_requests
create policy "service_requests_select_own_or_staff"
  on public.service_requests for select
  to authenticated
  using (user_id = auth.uid() or public.is_staff_or_admin());

create policy "service_requests_insert_own"
  on public.service_requests for insert
  to authenticated
  with check (user_id = auth.uid() and status = 'pending');

-- Parishioners may only cancel while Pending or resubmit when Returned
create policy "service_requests_update_own_limited"
  on public.service_requests for update
  to authenticated
  using (user_id = auth.uid() and status in ('pending', 'returned'))
  with check (
    user_id = auth.uid()
    and status in ('cancelled', 'under_review')
  );

-- Staff and Admin can update any request (review, schedule, complete, archive)
create policy "service_requests_update_staff"
  on public.service_requests for update
  to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

-- 3.7 request_documents
create policy "request_documents_select_owner_or_staff"
  on public.request_documents for select
  to authenticated
  using (
    public.is_staff_or_admin()
    or exists (
      select 1 from public.service_requests sr
      where sr.id = request_documents.request_id
        and sr.user_id = auth.uid()
    )
  );

create policy "request_documents_insert_owner"
  on public.request_documents for insert
  to authenticated
  with check (
    exists (
      select 1 from public.service_requests sr
      where sr.id = request_documents.request_id
        and sr.user_id = auth.uid()
        and sr.status in ('pending', 'returned')
    )
  );

create policy "request_documents_update_staff"
  on public.request_documents for update
  to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

-- 3.8 tickets
create policy "tickets_select_owner_or_staff"
  on public.tickets for select
  to authenticated
  using (
    public.is_staff_or_admin()
    or exists (
      select 1 from public.service_requests sr
      where sr.id = tickets.request_id
        and sr.user_id = auth.uid()
    )
  );

create policy "tickets_insert_staff"
  on public.tickets for insert
  to authenticated
  with check (public.is_staff_or_admin());

create policy "tickets_update_staff"
  on public.tickets for update
  to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

-- 3.9 announcements (published announcements are readable by everyone)
create policy "announcements_select_published_or_staff"
  on public.announcements for select
  to anon, authenticated
  using (
    (is_published = true and archived_at is null)
    or public.is_staff_or_admin()
  );

create policy "announcements_insert_staff"
  on public.announcements for insert
  to authenticated
  with check (public.is_staff_or_admin());

create policy "announcements_update_staff"
  on public.announcements for update
  to authenticated
  using (public.is_staff_or_admin())
  with check (public.is_staff_or_admin());

-- 3.10 audit_logs (read-only for administrators)
create policy "audit_logs_select_admin"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- 4. PRIVATE STORAGE BUCKET FOR REQUIREMENT DOCUMENTS
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'request-documents',
  'request-documents',
  false, -- Private bucket: requires signed URLs
  5242880, -- 5 MB max
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf'];

-- Storage RLS: files live at "<user_id>/<request_id>/<filename>"
create policy "storage_request_docs_select_owner_or_staff"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'request-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_staff_or_admin()
    )
  );

create policy "storage_request_docs_insert_owner"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'request-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

