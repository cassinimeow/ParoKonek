-- ============================================================================
-- Migration: Add `super_admin` to `public.user_role` enum
-- Note: Must live in its own transaction before SQL functions reference it.
-- ============================================================================

alter type public.user_role add value if not exists 'super_admin';
