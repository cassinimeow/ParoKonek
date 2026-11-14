-- ============================================================================
-- Migration 06: Enable Supabase Realtime Publications Across Parish Tables
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Notes:
--   - Adds parishioner, staff, scheduling, and public announcement tables to the
--     `supabase_realtime` publication so Postgres Changes stream automatically.
--   - All subscribed tables retain their existing RLS policies; Realtime filters
--     row change events per connected user's role (`anon` or `authenticated`).
--   - `public.login_attempts` is intentionally excluded (server-only via service_role).
-- ============================================================================

do $$
declare
  target_table text;
  realtime_tables text[] := array[
    'service_requests',
    'tickets',
    'request_documents',
    'announcements',
    'mass_schedules',
    'office_hours',
    'closed_dates',
    'service_settings',
    'profiles',
    'audit_logs'
  ];
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  foreach target_table in array realtime_tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = target_table
    ) then
      execute format(
        'alter publication supabase_realtime add table public.%I',
        target_table
      );
    end if;
  end loop;
end
$$;
