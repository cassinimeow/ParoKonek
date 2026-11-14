-- ============================================================================
-- Migration 05: Security, Search Path, Private Helper Schema & RLS Hardening
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Resolves Supabase security and performance advisor findings:
--   - Moves internal role helper functions to an unexposed `private` schema
--   - Pins immutable `search_path = ''` across trigger & helper functions
--   - Revokes direct anon/authenticated PostgREST RPC access to trigger and
--     MPIN lockout functions (restricting lockout RPCs strictly to service_role)
--   - Optimizes RLS expressions with `(select auth.uid())` initplan caching
--   - Consolidates overlapping permissive UPDATE policies on service_requests
--   - Adds covering indexes for foreign key columns
-- ============================================================================

-- 1. Create unexposed `private` schema for internal SECURITY DEFINER helpers
create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

create or replace function private.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create or replace function private.is_staff_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.current_user_role() in ('staff'::public.user_role, 'admin'::public.user_role),
    false
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'admin'::public.user_role, false);
$$;

revoke all on function private.current_user_role() from public, anon;
revoke all on function private.is_staff_or_admin() from public, anon;
revoke all on function private.is_admin() from public, anon;

grant execute on function private.current_user_role() to authenticated, service_role;
grant execute on function private.is_staff_or_admin() to authenticated, service_role;
grant execute on function private.is_admin() to authenticated, service_role;

-- 2. Pin immutable search_path and lock down trigger/RPC execution privileges
alter function public.handle_updated_at() set search_path = '';
alter function public.before_insert_service_request() set search_path = '';

create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() then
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

-- Trigger & event-trigger functions execute internally and must not be exposed as client RPCs
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
revoke execute on function public.handle_service_request_status_change() from public, anon, authenticated;
revoke execute on function public.protect_profile_privileged_fields() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- MPIN lockout helpers must run only from trusted Next.js server actions via service_role
revoke execute on function public.check_login_lockout(text) from public, anon, authenticated;
revoke execute on function public.record_login_attempt(text, boolean) from public, anon, authenticated;
grant execute on function public.check_login_lockout(text) to service_role;
grant execute on function public.record_login_attempt(text, boolean) to service_role;

-- Explicit client deny policy on login_attempts (managed exclusively via service_role RPCs)
drop policy if exists "login_attempts_deny_clients" on public.login_attempts;
create policy "login_attempts_deny_clients"
  on public.login_attempts for all
  to anon, authenticated
  using (false)
  with check (false);

-- 3. Recreate RLS policies using `(select auth.uid())`, `(select private.*)`,
--    and single permissive policies per role + command

-- 3.1 profiles
drop policy if exists "profiles_select_own_or_staff" on public.profiles;
create policy "profiles_select_own_or_staff"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or (select private.is_staff_or_admin()));

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

-- 3.2 mass_schedules
drop policy if exists "mass_schedules_insert_admin" on public.mass_schedules;
create policy "mass_schedules_insert_admin"
  on public.mass_schedules for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "mass_schedules_update_admin" on public.mass_schedules;
create policy "mass_schedules_update_admin"
  on public.mass_schedules for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- 3.3 office_hours
drop policy if exists "office_hours_insert_admin" on public.office_hours;
create policy "office_hours_insert_admin"
  on public.office_hours for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "office_hours_update_admin" on public.office_hours;
create policy "office_hours_update_admin"
  on public.office_hours for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- 3.4 closed_dates
drop policy if exists "closed_dates_insert_admin" on public.closed_dates;
create policy "closed_dates_insert_admin"
  on public.closed_dates for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "closed_dates_update_admin" on public.closed_dates;
create policy "closed_dates_update_admin"
  on public.closed_dates for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- 3.5 service_settings
drop policy if exists "service_settings_insert_admin" on public.service_settings;
create policy "service_settings_insert_admin"
  on public.service_settings for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "service_settings_update_admin" on public.service_settings;
create policy "service_settings_update_admin"
  on public.service_settings for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- 3.6 service_requests (unified UPDATE policy for authenticated)
drop policy if exists "service_requests_select_own_or_staff" on public.service_requests;
create policy "service_requests_select_own_or_staff"
  on public.service_requests for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff_or_admin()));

drop policy if exists "service_requests_insert_own" on public.service_requests;
create policy "service_requests_insert_own"
  on public.service_requests for insert
  to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending'::public.request_status);

drop policy if exists "service_requests_update_own_limited" on public.service_requests;
drop policy if exists "service_requests_update_staff" on public.service_requests;
drop policy if exists "service_requests_update_own_or_staff" on public.service_requests;
create policy "service_requests_update_own_or_staff"
  on public.service_requests for update
  to authenticated
  using (
    (select private.is_staff_or_admin())
    or (
      user_id = (select auth.uid())
      and status in ('pending'::public.request_status, 'returned'::public.request_status)
    )
  )
  with check (
    (select private.is_staff_or_admin())
    or (
      user_id = (select auth.uid())
      and status in ('cancelled'::public.request_status, 'under_review'::public.request_status)
    )
  );

-- 3.7 request_documents
drop policy if exists "request_documents_select_owner_or_staff" on public.request_documents;
create policy "request_documents_select_owner_or_staff"
  on public.request_documents for select
  to authenticated
  using (
    (select private.is_staff_or_admin())
    or exists (
      select 1 from public.service_requests sr
      where sr.id = request_documents.request_id
        and sr.user_id = (select auth.uid())
    )
  );

drop policy if exists "request_documents_insert_owner" on public.request_documents;
create policy "request_documents_insert_owner"
  on public.request_documents for insert
  to authenticated
  with check (
    exists (
      select 1 from public.service_requests sr
      where sr.id = request_documents.request_id
        and sr.user_id = (select auth.uid())
        and sr.status in ('pending'::public.request_status, 'returned'::public.request_status)
    )
  );

drop policy if exists "request_documents_update_staff" on public.request_documents;
create policy "request_documents_update_staff"
  on public.request_documents for update
  to authenticated
  using ((select private.is_staff_or_admin()))
  with check ((select private.is_staff_or_admin()));

-- 3.8 tickets
drop policy if exists "tickets_select_owner_or_staff" on public.tickets;
create policy "tickets_select_owner_or_staff"
  on public.tickets for select
  to authenticated
  using (
    (select private.is_staff_or_admin())
    or exists (
      select 1 from public.service_requests sr
      where sr.id = tickets.request_id
        and sr.user_id = (select auth.uid())
    )
  );

drop policy if exists "tickets_insert_staff" on public.tickets;
create policy "tickets_insert_staff"
  on public.tickets for insert
  to authenticated
  with check ((select private.is_staff_or_admin()));

drop policy if exists "tickets_update_staff" on public.tickets;
create policy "tickets_update_staff"
  on public.tickets for update
  to authenticated
  using ((select private.is_staff_or_admin()))
  with check ((select private.is_staff_or_admin()));

-- 3.9 announcements (role-scoped SELECT so anon never evaluates private.*)
drop policy if exists "announcements_select_published_or_staff" on public.announcements;
drop policy if exists "announcements_select_anon" on public.announcements;
create policy "announcements_select_anon"
  on public.announcements for select
  to anon
  using (is_published = true and archived_at is null);

drop policy if exists "announcements_select_authenticated" on public.announcements;
create policy "announcements_select_authenticated"
  on public.announcements for select
  to authenticated
  using (
    (is_published = true and archived_at is null)
    or (select private.is_staff_or_admin())
  );

drop policy if exists "announcements_insert_staff" on public.announcements;
create policy "announcements_insert_staff"
  on public.announcements for insert
  to authenticated
  with check ((select private.is_staff_or_admin()));

drop policy if exists "announcements_update_staff" on public.announcements;
create policy "announcements_update_staff"
  on public.announcements for update
  to authenticated
  using ((select private.is_staff_or_admin()))
  with check ((select private.is_staff_or_admin()));

-- 3.10 audit_logs
drop policy if exists "audit_logs_select_admin" on public.audit_logs;
create policy "audit_logs_select_admin"
  on public.audit_logs for select
  to authenticated
  using ((select private.is_admin()));

-- 3.11 storage.objects (private request-documents bucket)
drop policy if exists "storage_request_docs_select_owner_or_staff" on storage.objects;
create policy "storage_request_docs_select_owner_or_staff"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'request-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_staff_or_admin())
    )
  );

drop policy if exists "storage_request_docs_insert_owner" on storage.objects;
create policy "storage_request_docs_insert_owner"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'request-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 4. Drop obsolete public role helpers now that all policies reference private.*
drop function if exists public.is_admin();
drop function if exists public.is_staff_or_admin();
drop function if exists public.current_user_role();

-- 5. Add covering B-tree indexes for unindexed foreign keys
create index if not exists announcements_posted_by_idx
  on public.announcements (posted_by);

create index if not exists audit_logs_actor_id_idx
  on public.audit_logs (actor_id);

create index if not exists closed_dates_created_by_idx
  on public.closed_dates (created_by);

create index if not exists service_requests_reviewed_by_idx
  on public.service_requests (reviewed_by);

create index if not exists tickets_scanned_by_idx
  on public.tickets (scanned_by);
