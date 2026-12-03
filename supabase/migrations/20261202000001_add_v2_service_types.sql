-- ============================================================================
-- Migration 07: Add v2 Parish Certificate & Service Types to service_type Enum
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Note: Kept in its own migration so PostgreSQL commits the new enum values
-- before subsequent migrations reference them in INSERT / CHECK statements.
-- ============================================================================

alter type public.service_type add value if not exists 'first_communion_cert';
alter type public.service_type add value if not exists 'confirmation_cert';
alter type public.service_type add value if not exists 'good_moral_cert';
alter type public.service_type add value if not exists 'permission_cert';
alter type public.service_type add value if not exists 'no_record_cert';
