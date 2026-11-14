# Phase 1 Accomplishment Report — Foundation & Design (`phase-1-foundation`)

> **Project:** ParoKonek — A Web-Based Parish Ticketing and Scheduling System for Parish Services with QR Code Ticket Claiming  
> **Partner Parish:** Nuestra Señora de Salvacion Parish  
> **Institution:** Polytechnic University of the Philippines – Manila  
> **Branch:** `phase-1-foundation`  
> **Date Completed:** November 12, 2026

---

## 1. Summary

Phase 1 established the technical, database, security, and visual foundation of **ParoKonek**. The repository was initialized with strict branch and coding governance (`AGENTS.md`), the Next.js 15 (App Router) + TypeScript (`strict`) + Tailwind CSS v4 application was scaffolded, and the live **Supabase** backend (`yghomvdrthqoelfuihib`) was provisioned, linked via the Supabase CLI, and migrated.

Ten PostgreSQL tables, five enum types, database-level business-rule triggers, Row Level Security (RLS) policies on every table, and a private `request-documents` storage bucket were deployed and verified against Republic Act No. 10173 (Data Privacy Act of 2012) principles. Finally, the PUP-inspired Maroon & Gold semantic design tokens were implemented for both Light and Dark modes (with every foreground/background pair verified to pass WCAG AA contrast) alongside Nuestra Señora de Salvacion Parish's official office hours, lunch break, mass schedules, and contact details.

---

## 2. Features & Tasks Completed (Checked Against Phase 1 Scope)

| Phase 1 Scope Item | Status | Details |
| :--- | :---: | :--- |
| **Repository & Branch Structure** | ✅ Completed | Created `AGENTS.md` project rules and initialized all 8 phase branches (`phase-1-foundation` through `phase-8-deployment`). |
| **Next.js 15 + TypeScript + Tailwind CSS v4 Setup** | ✅ Completed | Configured App Router, strict TypeScript (`noEmit`), ESLint, `@supabase/ssr` client/server/middleware helpers, and Zod environment validation. |
| **Supabase Project & CLI Integration** | ✅ Completed | Provisioned Supabase project (`ParoKonek`), linked via Supabase CLI, and pushed all 3 SQL migrations to production. |
| **Database Schema & Business Rule Triggers** | ✅ Completed | Deployed 10 tables, 5 enums, auto-profile creation on sign-up, `PK-YYYY-NNNNN` reference generator, 1-active-request-per-service index, 2-day mass intention lead-time & 15-capacity checks, and automatic `audit_logs` recording. |
| **Row Level Security (RLS) & Private Storage** | ✅ Completed | Enabled RLS on all 10 tables with zero `DELETE` policies (archive-only) and configured the private `request-documents` bucket (JPG/PNG/PDF, max 5 MB). |
| **Maroon & Gold Design Tokens (Light & Dark)** | ✅ Completed | Defined CSS custom properties and Tailwind v4 `@theme inline` tokens in `app/globals.css`, verified via automated WCAG AA contrast script. |
| **Official Parish Schedules & Requirements** | ✅ Completed | Seeded official Monday–Sunday office hours (9:00 AM – 6:00 PM, lunch 12:00 PM – 2:00 PM), all 17 weekly mass schedule slots, and parish contact details. |

---

## 3. Files and Modules Added or Changed

| File / Module | Purpose |
| :--- | :--- |
| `AGENTS.md` | Standing project rules covering scope, fixed tech stack, phase branch workflow, RA 10173 security, UI standards, and phase accomplishment reports. |
| `.env.example` / `.gitignore` / `.npmrc` | Documented public Supabase environment variables, kept `.env.local` and CLI state ignored by Git, and enabled ESM `require()` compatibility for Node 22.11. |
| `package.json` / `tsconfig.json` | Project dependencies and scripts (`dev`, `build`, `lint`, `typecheck`, `db:login`, `db:link`, `db:push`, `db:types`). |
| `supabase/config.toml` | Supabase CLI project configuration. |
| `supabase/migrations/20261112000001_initial_schema.sql` | Creates the 5 enum types, 10 tables, indexes, constraints, and business-rule triggers. |
| `supabase/migrations/20261112000002_rls_and_storage.sql` | Enables RLS across all 10 tables, defines role helper functions, and creates the private `request-documents` storage bucket and policies. |
| `supabase/migrations/20261112000003_seed_parish_data.sql` | Seeds official office hours, 17 weekly mass schedules, default service settings, and initial parish announcements. |
| `types/database.ts` | Strict TypeScript definitions for all 10 database tables, enums, and helper functions (zero `any`). |
| `lib/constants/parish.ts` | Official Nuestra Señora de Salvacion Parish metadata, office hours, lunch break, mass schedule groups, contact details, and v1 service descriptions. |
| `lib/validations/env.ts` | Zod schema validating `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. |
| `lib/supabase/client.ts` | Typed browser Supabase client (`createBrowserClient`). |
| `lib/supabase/server.ts` | Typed Server Component / Server Action Supabase client (`createServerClient`). |
| `lib/supabase/middleware.ts` & `middleware.ts` | Next.js request middleware that refreshes Supabase Auth sessions seamlessly. |
| `lib/utils.ts` | Class-name merging utility (`cn`) using `clsx` and `tailwind-merge`. |
| `app/globals.css` | PUP Maroon & Gold semantic color tokens for Light and Dark modes using Tailwind CSS v4 `@theme inline`. |
| `components/theme-provider.tsx` & `components/theme-toggle.tsx` | Accessible light/dark mode provider and header toggle button using `next-themes`. |
| `app/layout.tsx`, `app/page.tsx`, `app/loading.tsx`, `app/error.tsx` | Root layout, Phase 1 foundation preview page connected to live Supabase data, skeleton loading state, and error boundary. |
| `README.md` & `CHANGELOG.md` | Setup instructions, official schedules, npm script reference, and Phase 1 changelog entry. |

---

## 4. Database Changes

### Migrations Applied (`npm run db:push`)
1. `20261112000001_initial_schema.sql`
2. `20261112000002_rls_and_storage.sql`
3. `20261112000003_seed_parish_data.sql`

### Tables & RLS Summary

| Table | Purpose | RLS Policy Summary |
| :--- | :--- | :--- |
| `profiles` | Extends `auth.users` with `full_name`, `email`, `contact_number`, and `role` (`parishioner`, `staff`, `admin`). | Users read/update own profile (cannot change `role`); staff/admin read all; admin can update roles. |
| `service_requests` | Stores Baptismal Certificate requests and Mass Intentions with `reference_no` (`PK-YYYY-NNNNN`). | Users create and read own requests, and may only cancel while `pending` or resubmit when `returned`; staff/admin read and update all. |
| `request_documents` | Metadata for uploaded requirement files (JPG/PNG/PDF, max 5 MB). | Owner and staff/admin can read; owner can insert while request is `pending` or `returned`; staff/admin update review status. |
| `mass_schedules` | Weekly mass schedule slots (17 active slots seeded) with `intention_capacity` (default 15). | Publicly readable (`anon` + `authenticated`); only `admin` can insert or update. |
| `office_hours` | Daily operating hours (`09:00`–`18:00`) and lunch break (`12:00`–`14:00`) for Monday–Sunday. | Publicly readable; only `admin` can insert or update. |
| `closed_dates` | Holidays and special closed dates blocked from claiming. | Publicly readable; only `admin` can insert or update. |
| `service_settings` | Configurable rules per service (lead days, processing days, ticket validity days, capacity). | Publicly readable; only `admin` can insert or update. |
| `tickets` | Single-use QR tickets generated on approval (`ticket_code` holds only a random token). | Owner and staff/admin can read; only staff/admin can insert or update (`active` → `used` / `expired`). |
| `announcements` | Public parish announcements with `is_published`, `published_at`, and `archived_at`. | Published, non-archived rows readable by everyone; staff/admin can create, edit, publish, and archive. |
| `audit_logs` | Immutable log of every request creation and status transition. | Automatically written via `SECURITY DEFINER` trigger; readable only by `admin`. |

---

## 5. Testing Done

1. **Automated WCAG AA Contrast Verification:**
   - Tested all 20 foreground/background and UI border/focus-ring token pairs in both Light and Dark themes (`contrast.mjs`).
   - Result: **0 failures** (body text contrast is `16.14:1` in light mode and `16.09:1` in dark mode; primary maroon button contrast is `10.18:1` in light mode and `9.61:1` in dark mode; input borders meet `>= 3.34:1` non-text contrast).
2. **Live Supabase Migration & RLS Verification (`verify-supabase.mjs`):**
   - Verified `npx supabase db push --remote` applied all 3 migrations to project `yghomvdrthqoelfuihib`.
   - Verified anonymous `SELECT` queries return `17` active `mass_schedules`, `7` `office_hours` days, `2` `service_settings` rows, and `2` published `announcements`.
   - Verified anonymous `INSERT` on `announcements` is **rejected by RLS** (`new row violates row-level security policy for table "announcements"`).
   - Verified anonymous `SELECT` on `profiles` and `audit_logs` returns `0` rows.
3. **Static Analysis & Production Build:**
   - `npm run typecheck` (`tsc --noEmit`): **Passed (0 errors)**
   - `npm run lint` (`eslint`): **Passed (0 errors)**
   - `npm run build` (`next build --turbopack`): **Passed**

---

## 6. Screenshots

- Phase 1 delivered the foundational database schema, Row Level Security policies, Supabase SSR helpers, and semantic maroon/gold CSS design tokens rather than end-user screens.
- Visual contrast compliance for Light and Dark modes was verified across all 20 token pairs via automated token audits (`contrast.mjs`), and live production UI screenshots begin in **Phase 2 ([`phase-2-auth.md`](phase-2-auth.md))**.

---

## 7. Issues, Deviations, and Notes for Defense

- **Three Supporting Tables Added Beyond Outline (`office_hours`, `closed_dates`, `service_settings`):** Added with team approval so the business rules in Section 06 of the Implementation Plan (claim dates restricted to parish office hours, holiday blocking, and admin-configurable service settings) are stored in the database rather than hard-coded.
- **Dev Dependency Added (`supabase` CLI):** Approved and installed as a `devDependency` so migrations and TypeScript schema types are managed directly from the repository without requiring Docker or manual SQL copy-pasting.
- **Upstream `npm audit` Advisories in Dev/Build Tooling:** `npm audit` reports 7 moderate advisories in `@typescript-eslint`'s transitive `minimatch` dependency (dev-only linter) and 1 high advisory in `postcss` bundled inside `next@15.5.29` (only triggered by untrusted external source maps, which ParoKonek does not accept; `npm audit fix --force` would upgrade to Next.js 16, violating our fixed Next.js 15 stack rule).

---

## 8. Next Steps (Phase 2 — `phase-2-auth`)

Phase 2 will branch into `phase-2-auth` to deliver:
1. Full **Public Landing Page (`/`)** and dedicated **Public Announcements Page (`/announcements`)**.
2. **Slide-in Authentication Sheet** (Log In / Sign Up) that opens from the right over the landing page without losing context.
3. **hCaptcha Integration** on sign-up and log-in forms, wired to Supabase Auth.
4. **Email Verification Flow** and role-aware route protection in middleware.
