-- ============================================================================
-- Migration 09: Composite & Partial Indexes for Phase 11 Filtered Pagination
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Additive, non-breaking performance indexes for /ticket, /staff/requests,
-- /staff/users, and /staff/scanner history/queue queries.
-- ============================================================================

create index if not exists service_requests_user_active_created_idx
  on public.service_requests (user_id, created_at desc)
  where archived_at is null;

create index if not exists service_requests_status_service_created_idx
  on public.service_requests (status, service_type, created_at desc)
  where archived_at is null;

create index if not exists tickets_used_scanned_at_idx
  on public.tickets (scanned_at desc)
  where status = 'used';

create index if not exists profiles_role_created_idx
  on public.profiles (role, created_at desc);
