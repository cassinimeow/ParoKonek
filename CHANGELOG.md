# Changelog

All notable changes to **ParoKonek** are documented in this file by development phase.

## [Phase 1 — Foundation] - 2026-11-12 (`phase-1-foundation`)

### Added
- **Repository & Rules:** Added `AGENTS.md` project rules and initialized the 8 phase branches (`phase-1-foundation` through `phase-8-deployment`).
- **Next.js 15 + TypeScript + Tailwind CSS v4 Scaffold:** Configured App Router with strict TypeScript, ESLint, and Supabase SSR session middleware.
- **Supabase Database Schema (`20261112000001_initial_schema.sql`):** Created 5 custom enum types and 10 tables (`profiles`, `service_requests`, `request_documents`, `mass_schedules`, `tickets`, `announcements`, `audit_logs`, `office_hours`, `closed_dates`, `service_settings`), along with database triggers enforcing one active request per service type, 2-day mass intention lead time, 15-intention capacity per mass, valid status lifecycle transitions, and automatic `audit_logs` entries.
- **Row Level Security & Private Storage (`20261112000002_rls_and_storage.sql`):** Enabled RLS across all 10 tables with zero delete policies (archive-only) and created the private `request-documents` storage bucket (JPG/PNG/PDF, max 5 MB).
- **Official Parish Data Seed (`20261112000003_seed_parish_data.sql`):** Seeded Nuestra Señora de Salvacion Parish's official office hours (Mon–Sun 9:00 AM – 6:00 PM, lunch break 12:00 PM – 2:00 PM), all 17 weekly mass schedule slots, default service settings, and initial public announcements.
- **PUP Maroon & Gold Design Tokens (`app/globals.css`):** Implemented WCAG AA contrast-verified light and dark mode color tokens with `next-themes` toggle and live Supabase foundation status page (`app/page.tsx`).
