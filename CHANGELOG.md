# Changelog

All notable changes to **ParoKonek** are documented in this file by development phase.

## [Phase 3 — Service Requests & Parishioner Portal] - 2026-11-13 (`phase-3-service-requests`)

### Added
- **Parishioner Portal Navigation (`components/parishioner-nav.tsx`):** Persistent navigation bar linking `/home` (**Dashboard**), `/services`, `/ticket`, and `/profile`.
- **Dedicated Schedules & Contact Page (`app/schedules/page.tsx`, `components/public-header.tsx`, `app/page.tsx`):** Moved Mass Schedules, Office Hours, and Contact Details to `/schedules` and added a `Schedules` link in the public header.
- **Loading Spinner (`app/loading.tsx`, `app/announcements/loading.tsx`):** Replaced blank skeleton boxes with a clean centered loading spinner during page transitions.
- **Parishioner Home (`app/home/page.tsx`):** Personalized greeting, active service request cards (or empty state), quick links, and latest published announcements.
- **Services & Request Forms (`app/services/page.tsx`, `app/services/baptismal/page.tsx`, `app/services/mass-intention/page.tsx`):** Baptismal Certificate request form with private Supabase Storage document upload (`request-documents` bucket, JPG/PNG/PDF max 5 MB) and Mass Intention form with 2-day advance cutoff and live schedule filtering.
- **My Ticket & Status Tracking (`app/ticket/page.tsx`, `components/ticket/request-actions.tsx`):** Active request status timeline (`Pending` → `Under Review` → `Approved` → `Completed`), cancel button while `Pending`, document re-upload when `Returned`, and request history.
- **Profile Management (`app/profile/page.tsx`, `components/profile/profile-form.tsx`):** Editable Full Name & optional Mobile Number, Light/Dark theme toggle, and Sign Out.

## [Phase 2 — Landing & Authentication] - 2026-11-13 (`phase-2-auth`)

### Added
- **Public Landing Page (`app/page.tsx`) & Shared Public Header (`components/public-header.tsx`):** Hero welcome section with 3-step claiming guide, available v1 services with requirements, live parish announcements preview, official mass schedules, parish office hours, and persistent Light/Dark mode toggle.
- **Public Announcements Feed (`app/announcements/page.tsx`, `components/announcements/announcements-feed.tsx`):** Account-free public announcements list with real-time keyword search, skeleton loading state, empty state, and error boundary.
- **Slide-in Authentication Sheet (`components/auth/auth-sheet.tsx`, `components/auth/open-auth-button.tsx`):** Right-side slide-in drawer over the landing page supporting Log In and Sign Up tabs without losing page context.
- **Shared Zod Schemas & Server Actions (`lib/validations/auth.ts`, `lib/actions/auth.ts`):** Client and server validation with React Hook Form + Zod for Email + **4-Digit MPIN**, 5-attempt / 15-minute brute-force lockout (`20261113000004_mpin_login_attempts.sql`), RA 10173 Data Privacy Notice consent at sign-up, hCaptcha widget integration (`@hcaptcha/react-hcaptcha`), and resend-verification support.
- **Email Verification & Role-Aware Routing (`app/auth/callback/route.ts`, `lib/supabase/middleware.ts`, `app/home/page.tsx`, `app/staff/page.tsx`):** PKCE code-exchange callback route and middleware route protection redirecting unauthenticated users to `/?auth=login&next=...` and routing authenticated parishioners to `/home` and staff/admin to `/staff`.

## [Phase 1 — Foundation] - 2026-11-12 (`phase-1-foundation`)

### Added
- **Repository & Rules:** Added `AGENTS.md` project rules and initialized the 8 phase branches (`phase-1-foundation` through `phase-8-deployment`).
- **Next.js 15 + TypeScript + Tailwind CSS v4 Scaffold:** Configured App Router with strict TypeScript, ESLint, and Supabase SSR session middleware.
- **Supabase Database Schema (`20261112000001_initial_schema.sql`):** Created 5 custom enum types and 10 tables (`profiles`, `service_requests`, `request_documents`, `mass_schedules`, `tickets`, `announcements`, `audit_logs`, `office_hours`, `closed_dates`, `service_settings`), along with database triggers enforcing one active request per service type, 2-day mass intention lead time, 15-intention capacity per mass, valid status lifecycle transitions, and automatic `audit_logs` entries.
- **Row Level Security & Private Storage (`20261112000002_rls_and_storage.sql`):** Enabled RLS across all 10 tables with zero delete policies (archive-only) and created the private `request-documents` storage bucket (JPG/PNG/PDF, max 5 MB).
- **Official Parish Data Seed (`20261112000003_seed_parish_data.sql`):** Seeded Nuestra Señora de Salvacion Parish's official office hours (Mon–Sun 9:00 AM – 6:00 PM, lunch break 12:00 PM – 2:00 PM), all 17 weekly mass schedule slots, default service settings, and initial public announcements.
- **PUP Maroon & Gold Design Tokens (`app/globals.css`):** Implemented WCAG AA contrast-verified light and dark mode color tokens with `next-themes` toggle and live Supabase foundation status page (`app/page.tsx`).
