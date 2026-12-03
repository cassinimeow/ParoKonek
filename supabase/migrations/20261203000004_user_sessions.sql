-- ============================================================================
-- Migration: Phase 14 — Active Device Sessions & Remote Sign-Out
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Description:
--   - Adds `public.user_sessions` keyed by Supabase JWT `session_id` UUID
--     storing parsed device label, browser/OS summary, masked IP, and revocation state.
--   - Enables strict RLS (`(select auth.uid()) = user_id` for SELECT/INSERT/UPDATE;
--     no DELETE policy per RA 10173 archive/audit rules).
--   - Adds `public.revoke_user_auth_session(p_user_id, p_session_id)` callable
--     exclusively via `service_role` to terminate remote refresh tokens in `auth.sessions`.
-- ============================================================================

create table if not exists public.user_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  device_label text not null check (char_length(device_label) between 1 and 120),
  device_type text not null default 'desktop' check (
    device_type in ('desktop', 'mobile', 'tablet', 'unknown')
  ),
  browser_name text not null default 'Browser' check (
    char_length(browser_name) between 1 and 60
  ),
  os_name text not null default 'Unknown OS' check (
    char_length(os_name) between 1 and 60
  ),
  ip_masked text check (ip_masked is null or char_length(ip_masked) <= 64),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_reason text check (
    revoked_reason is null
    or revoked_reason in (
      'user_sign_out',
      'remote_sign_out',
      'sign_out_others',
      'mpin_reset',
      'kiosk_clear'
    )
  )
);

-- Covering partial indexes for active session listings and fast middleware revocation checks
create index if not exists user_sessions_user_active_last_seen_idx
  on public.user_sessions (user_id, last_seen_at desc)
  where revoked_at is null;

create index if not exists user_sessions_revoked_lookup_idx
  on public.user_sessions (session_id)
  where revoked_at is not null;

alter table public.user_sessions enable row level security;

create policy "user_sessions_select_own"
  on public.user_sessions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "user_sessions_insert_own"
  on public.user_sessions
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "user_sessions_update_own"
  on public.user_sessions
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.revoke_user_auth_session(
  p_user_id uuid,
  p_session_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer := 0;
begin
  delete from auth.sessions
   where id = p_session_id
     and user_id = p_user_id;

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.revoke_user_auth_session(uuid, uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_auth_session(uuid, uuid) to service_role;
