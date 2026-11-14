# Phase 8 Accomplishment Report — Production Deployment & Documentation (`phase-8-deployment`)

**Date:** 2026-11-14  
**Branch:** `phase-8-deployment`  
**Live Deployment:** [`https://parokonek.vercel.app`](https://parokonek.vercel.app) (`prj_VGffka7hw0BjDytx8Ac9UR4qUVcc`, Deployment `dpl_6p4bhceMo9LDsTkLvY3U3PGSd7Zt`)  
**Partner Parish:** Nuestra Señora de Salvacion Parish (PUP Manila Capstone Project)

---

## 1. Summary

Phase 8 prepared **ParoKonek** for production release, hardened database and HTTP security, completed operational documentation and end-user manuals for parishioners and parish staff/administrators, and deployed the live application to Vercel connected to the remote Supabase project (`ParoKonek`, `yghomvdrthqoelfuihib`, `ap-southeast-1`) and GitHub repository (`cassinimeow/ParoKonek`).

Public health checks, landing/announcement/schedule routes, protected-route redirects, unauthorized cron rejection, HTTP security headers, and zero runtime errors were verified directly against `https://parokonek.vercel.app`.

---

## 2. Features / Tasks Completed

- **Supabase Security & RLS Hardening (`20261114000005`):**
  - Moved RLS role helper functions (`current_user_role()`, `is_staff_or_admin()`, `is_admin()`) from `public` into an unexposed `private` schema with `search_path = ''` and `(select auth.uid())`, granting `EXECUTE` only to `authenticated` and `service_role`.
  - Revoked `anon`, `authenticated`, and `public` `EXECUTE` privileges on trigger functions and locked `check_login_lockout()` and `record_login_attempt()` RPC execution to `service_role`.
  - Added server-only `lib/supabase/login-attempts.ts` using `createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`) so MPIN brute-force lockout checks execute strictly on the server.
  - Wrapped auth expressions across table and `storage.objects` policies with `(select auth.uid())`, consolidated duplicate `service_requests` update policies, split anonymous vs. authenticated `announcements` `SELECT` policies, and added 5 covering foreign-key indexes.
- **Next.js Production Deployment Hardening:**
  - Added `GET /api/health` (`app/api/health/route.ts`) reporting `{ ok, status, supabaseConfigured, timestamp }` (`200` when configured, `503` otherwise) with zero secret exposure.
  - Added `lib/utils/site-url.ts` (`getSiteBaseUrl()`) resolving `NEXT_PUBLIC_SITE_URL` while automatically falling back to `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` (and ignoring `localhost` in Vercel runtime) for signup verification redirects and Resend ticket links.
  - Added response security headers in `next.config.ts`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (permitting same-origin camera capture only for `/staff/scanner`).
  - Added `app/favicon.ico` (16x16/32x32/48x48), `app/icon.png` (512x512), and `app/apple-icon.png` (180x180) generated from `public/parokonek-logo.jpg` to replace the default starter Vercel favicon.
- **Operational Runbook, Manuals & Capstone Reference:**
  - Wrote production runbook (`docs/deployment-guide.md`) covering architecture, environment variables, Supabase Auth/hCaptcha setup, Vercel Cron (`0 16 * * *` -> `/api/cron/expire-tickets`), and smoke verification checklists.
  - Wrote step-by-step manuals for Parishioners (`docs/manuals/parishioner-guide.md`) and Parish Staff / Administrators (`docs/manuals/staff-admin-manual.md`).
  - Wrote `docs/capstone-defense-notes.md` and updated `README.md` and `CHANGELOG.md`.
- **Live Vercel Project & Environment Setup:**
  - Linked GitHub repository `cassinimeow/ParoKonek` to Vercel project `parokonek` (`prj_VGffka7hw0BjDytx8Ac9UR4qUVcc` under `cassinimeows-projects`).
  - Configured Vercel environment variables across `production` and `preview` (`Config` type for `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`, `RESEND_FROM_EMAIL`, plus production `NEXT_PUBLIC_SITE_URL=https://parokonek.vercel.app`; `Secret` type for `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `CRON_SECRET`).
  - Deployed commit `9602e278a19d44aff6a4d75abbd65b035a81c215` (`dpl_6p4bhceMo9LDsTkLvY3U3PGSd7Zt` -> `READY`) to `https://parokonek.vercel.app`.

---

## 3. Files and Modules Added or Changed

- `supabase/migrations/20261114000005_security_and_rls_hardening.sql` — Remote migration moving RLS helpers to `private`, hardening RPC/trigger permissions, optimizing RLS initplans, and adding FK indexes.
- `lib/supabase/login-attempts.ts` — Server-only `checkLoginLockout()` and `recordLoginAttempt()` wrappers calling lockout RPCs via `createAdminClient()`.
- `lib/utils/site-url.ts` — Canonical deployment URL helper (`getSiteBaseUrl()`) preventing `localhost` links in production verification redirects and notification emails.
- `app/api/health/route.ts` — Lightweight production health check endpoint returning HTTP `200`/`503` JSON status.
- `next.config.ts` — Configured baseline HTTP security headers across all routes while preserving `camera=(self)` for QR scanning.
- `app/favicon.ico` — Multi-resolution (`16x16`, `32x32`, `48x48`) ParoKonek browser favicon replacing the default Vercel starter icon.
- `app/icon.png` — `512x512` PNG app icon generated from `public/parokonek-logo.jpg`.
- `app/apple-icon.png` — `180x180` Apple touch icon generated from `public/parokonek-logo.jpg`.
- `lib/actions/auth.ts` — Switched login lockout checks to server-only `login-attempts.ts` helpers and signup redirects to `getSiteBaseUrl()`.
- `lib/actions/requests.ts` — Updated request notification context to respect hardened RLS helpers cleanly.
- `lib/email/resend.ts` — Switched email ticket/portal links to `getSiteBaseUrl()`.
- `.env.example` — Updated environment variable documentation to reflect canonical site URL resolution and deployment requirements.
- `types/database.ts` — Removed client-exposed RPC definitions for `check_login_lockout` and `record_login_attempt`.
- `docs/deployment-guide.md` — Production operations runbook covering Supabase setup, Vercel env vars, Cron, security headers, and smoke checks.
- `docs/manuals/parishioner-guide.md` — Step-by-step Parishioner portal and QR claiming guide.
- `docs/manuals/staff-admin-manual.md` — Operational counter manual covering Staff review/QR scanning and Admin schedules/announcements/users/reports.
- `docs/capstone-defense-notes.md` — Technical architecture, RA 10173 privacy controls, and panel defense summary for PUP Manila.
- `README.md` — Updated setup instructions, scripts (`npm run db:push`), and documentation index.
- `CHANGELOG.md` — Added Phase 8 release notes.
- `docs/accomplishments/phase-8-deployment.md` — This Phase 8 accomplishment report.

---

## 4. Database Changes

Applied remote migration `supabase/migrations/20261114000005_security_and_rls_hardening.sql` via `supabase db push --remote --yes`:

- **Private Helper Schema (`private`):** Created unexposed `private` schema containing `private.current_user_role()`, `private.is_staff_or_admin()`, and `private.is_admin()` with `search_path = ''` and `(select auth.uid())`, revoking access from `anon`/`PUBLIC` and granting `EXECUTE` only to `authenticated` and `service_role`.
- **Function & Lockout Hardening:** Pinned `search_path = ''` on `handle_updated_at()`, `before_insert_service_request()`, and `protect_profile_privileged_fields()`; revoked direct client `EXECUTE` on trigger functions and on `check_login_lockout` / `record_login_attempt`; added `login_attempts_deny_clients` RLS policy on `public.login_attempts`.
- **RLS Policy Optimization & Indexes:** Rewrote auth comparisons across table and `storage.objects` policies with `(select auth.uid())`, merged duplicate `service_requests` update policies into `service_requests_update_own_or_staff`, split `announcements_select_anon` and `announcements_select_authenticated`, and added 5 foreign-key covering indexes.

---

## 5. Testing & Verification Done

- **Static Analysis & Unit Verification (run after code/doc edits):**
  - `npm.cmd run typecheck` (`tsc --noEmit`) — exited `0`.
  - `npm.cmd run lint` (`eslint`) — exited `0`.
  - Core logic suite (`verify-core-logic.ts` compiled with strict TypeScript + `run-tests.cjs`) — **8/8 suites passed** (`PASS 1`..`PASS 8`, including `PASS 8: Canonical site URL resolution`, `ALL 8 SUITE CHECKS PASSED`).
  - `git grep -n -E ":\s*any\b|as\s+any\b" -- app lib components types` — `0` matches.
- **Supabase Database Advisors & Role Smoke Verification:**
  - `supabase_mcp` `get_advisors` (`security` + `performance`) — `0` SQL/RLS/`search_path`/FK-index/initplan warnings remaining (only Auth Dashboard toggle `auth_leaked_password_protection` and `INFO` `unused_index` notices on 6 newly indexed columns).
  - SQL role checks under `set local role anon` and `set local role authenticated` confirmed `anon_private_usage=false`, `auth_private_usage=true`, lockout RPCs restricted to `service_role`, and public queries succeeded cleanly.
- **Vercel Build & Live Production Smoke Checks (`https://parokonek.vercel.app`):**
  - Vercel remote Next.js 15 production build (`dpl_6p4bhceMo9LDsTkLvY3U3PGSd7Zt`) succeeded (`Compiled successfully in 30.6s`, `readyState: READY`).
  - `npx vercel curl https://parokonek.vercel.app/api/health` and direct HTTP checks against `https://parokonek.vercel.app` verified **7/7 routes**:
    - `GET /api/health` -> `200`, `{"ok":true,"status":"healthy","supabaseConfigured":true,...}`
    - `GET /` -> `200` (`ParoKonek — Nuestra Señora de Salvacion Parish`)
    - `GET /announcements` -> `200` (`Parish Announcements — ParoKonek`)
    - `GET /schedules` -> `200` (`Mass &amp; Office Schedules — ParoKonek`)
    - `GET /home` -> `307` redirecting to `/?auth=login&next=%2Fhome`
    - `GET /staff` -> `307` redirecting to `/?auth=login&next=%2Fstaff`
    - `GET /api/cron/expire-tickets` (without Bearer token) -> `401` (`{"success":false,"message":"Unauthorized cron invocation."}`)
  - Verified presence of all four response security headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`).
  - `vercel-plugin_vercel` `get_runtime_errors` (`since: "1h"`) confirmed `No runtime errors found`.

---

## 6. Screenshots

All 22 production screenshots (`docs/screenshots/`) were captured live on `https://parokonek.vercel.app` following deployment (with personal emails, mobile numbers, and informal test remarks redacted per RA 10173). Representative production views across Public, Administrator, and Reporting portals are embedded below (full gallery in [`README.md`](../../README.md) and [`docs/screenshots/`](../screenshots/)):

| Production Public Portal (`/`) | Production Admin Dashboard (`/staff`) | Production Reports (`/staff/reports`) |
| --- | --- | --- |
| ![Production Landing Page](../screenshots/01-landing.png) | ![Production Admin Dashboard](../screenshots/09-staff-dashboard-admin.png) | ![Production Analytics & Reports](../screenshots/18-staff-reports.png) |

---

## 7. Issues and Deviations

- **Vercel Protection Bypass Secret Auto-Provisioned for CLI Verification:** Running `npx vercel curl` automatically created a Protection Bypass for Automation secret on project `parokonek` so protected preview URLs can be probed by Vercel CLI without disabling Deployment Protection (`all_except_custom_domains`). Public domain `https://parokonek.vercel.app` remained directly reachable without bypass (`HTTP 200`).
- **Remaining Dashboard-Only External Configs (User Action):** Supabase Auth Dashboard URL allowlists (`Site URL` and `Redirect URLs` -> `https://parokonek.vercel.app/auth/callback`), hCaptcha site key allowed hostname (`parokonek.vercel.app`), and the optional **Leaked Password Protection** toggle live in the Supabase and hCaptcha dashboards rather than git migrations, so they are listed in the handoff steps below.
- **No Unauthenticated Authenticated-Flow Replay in CI:** Authenticated signup/login with live hCaptcha and authenticated cron execution (`CRON_SECRET`) on `https://parokonek.vercel.app` await completion of the Supabase/hCaptcha domain allowlist updates and user sign-in UAT.

---

## 8. Next Steps

1. Update **Supabase Dashboard -> Authentication -> URL Configuration** (`Site URL`: `https://parokonek.vercel.app`; `Redirect URLs`: `https://parokonek.vercel.app/auth/callback` and `https://parokonek-*.vercel.app/auth/callback`) and optionally enable **Leaked Password Protection**.
2. Add `parokonek.vercel.app` to the allowed domains/hostnames list for your hCaptcha site key in the **hCaptcha Dashboard**.
3. Run a quick live sign-in, request submission, and QR validation test on `https://parokonek.vercel.app`.
4. Merge `phase-8-deployment` into `main` so Vercel's Production Branch (`main`) automatically deploys the final documentation and configuration state to `https://parokonek.vercel.app`.

---

## 9. Post-Deployment Updates (Custom Domain, Verified Sender & Cross-Tab Realtime)

After merging `phase-8-deployment` into `main`, two follow-up production upgrades were completed:

### A. Custom Domain & Verified Email Delivery (`main`)
- **Primary Custom Domain (`https://parokonek.me`):** Connected `parokonek.me` to Vercel project `parokonek` (`www.parokonek.me` configured with a `308` redirect to `https://parokonek.me`) and updated `NEXT_PUBLIC_SITE_URL=https://parokonek.me`.
- **Resend Verified Sender (`noreply@parokonek.me`):** Verified `parokonek.me` sending DNS records in Resend, updated `RESEND_FROM_EMAIL` to `ParoKonek · Nuestra Señora de Salvacion Parish <noreply@parokonek.me>`, redeployed production (`dpl_E4biuHxWHWQGZJM3BnzDYT7e2vSu` -> `READY`), updated Supabase Auth URL Configuration and hCaptcha domain allowlists, and verified live transactional emails from `noreply@parokonek.me` on `https://parokonek.me`.

### B. Full Cross-Tab Live Realtime Updates (`feat/live-realtime-updates`)
- **Database Publication Migration (`20261114134754_enable_realtime_publications.sql`):** Enabled Postgres Realtime publications (`supabase_realtime`) on remote Supabase project `yghomvdrthqoelfuihib` across all 10 user-facing and operational tables (`announcements`, `audit_logs`, `closed_dates`, `mass_schedules`, `office_hours`, `profiles`, `request_documents`, `service_requests`, `service_settings`, `tickets`; excluding `login_attempts`), with RLS and `SELECT` privileges verified for `anon` and `authenticated` (`get_advisors` reported zero new errors or warnings).
- **Route-Scoped Client Sync (`components/realtime/realtime-refresh-sync.tsx`, `lib/realtime/route-subscriptions.ts`):** Replaced the single-page `components/ticket/ticket-realtime-sync.tsx` component with a unified `RealtimeRefreshSync` observer mounted inside `components/public-header.tsx` (covering every public, parishioner, staff, and admin route). Each route subscribes only to its relevant tables/filters, debounces bursts (`250ms`), refreshes via `React.startTransition(() => router.refresh())`, refreshes once on WebSocket reconnect, and avoids resetting local form state on unrelated traffic. Added `export const dynamic = "force-dynamic"` to `app/page.tsx`, `app/announcements/page.tsx`, and `app/profile/page.tsx`.
- **Verification:** Passed `npm run typecheck`, `npm run lint`, `npm run build`, and an end-to-end Supabase Realtime WebSocket subscription test confirming live `UPDATE` delivery on `public.mass_schedules`. *(Pending merge of `feat/live-realtime-updates` into `main` for Vercel production rollout.)*
