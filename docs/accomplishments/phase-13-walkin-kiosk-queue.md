# Phase 13 Accomplishment Report — Parish-Office Walk-In Kiosk & Office TV Queue Display (`phase-13-walkin-kiosk-queue`)

**Date:** 2026-12-03  
**Branch:** `phase-13-walkin-kiosk-queue` (branched off `phase-12-announcement-images` at `a6f3a7b`)  
**Partner Parish:** Nuestra Señora de Salvacion Parish (PUP Manila Capstone Project)

---

## 1. Summary

Phase 13 delivers the **Parish-Office-Only Elderly & Walk-In Kiosk mode (`/walk-in`)**, **Staff Counter Queue Controls**, and **Locked Office TV Queue Display (`/queue-display`)** while keeping the existing **Registered Online Account** workflow (ID upload + QR ticket scanning) completely intact.

To prevent online visitors on the public domain (`parokonek.me`) from browsing or submitting walk-in tickets from home, Walk-In mode is **hidden from the public Sign In drawer (`AuthSheet`)** and protected by two complementary access-control layers:

1. **Staff-Authorized Device Mode (`parokonek_kiosk_device` HttpOnly HMAC-SHA256 cookie):** Parish staff authorize a physical office tablet (**Activate Kiosk on This Device**) or counter TV monitor (**Lock as Office TV**) directly from `/staff`. Activation automatically signs out the activating staff account, scopes `"tv"` tokens strictly read-only to `/queue-display`, and expires automatically at `23:59:59 Asia/Manila` every night.
2. **Optional Dedicated Subdomain Isolation (`KIOSK_ALLOWED_HOSTS`):** When `KIOSK_ALLOWED_HOSTS` (e.g., `kiosk.parokonek.me`) is configured in Vercel, `/walk-in` and `/queue-display` return `404` on `parokonek.me` while functioning only on the parish office subdomain (and `localhost`/`127.0.0.1` in local development).

Walk-in visitors on an authorized parish tablet submit any of the 7 parish services with **zero `<input type="file">`** controls (presenting physical ID at the counter instead), print a large-type **`W-001`** slip, and return cleanly to `/walk-in` Step 1 for the next visitor after 60s (or `5s` post-print).

---

## 2. Features / Tasks Completed

- **Database Schema & Zero-PII Queue Mirror (`supabase/migrations/20261203000003_walkin_queue.sql`):**
  - Made `public.service_requests.user_id` nullable for `walk_in` requests while keeping `service_requests_one_active_per_type_idx` strictly scoped to authenticated `online` accounts.
  - Added daily `Asia/Manila` queue fields (`queue_date`, `queue_seq`, `queue_number`, `queue_status`, `called_at`) and counter settlement fields (`counter_amount_received`, `counter_completed_by`, `counter_completed_at`).
  - Created `public.walk_in_queue_counters` + updated `before_insert_service_request()` (`SECURITY DEFINER`) for collision-free atomic `W-001` numbering resetting daily at midnight Manila time.
  - Created `public.queue_display_entries` containing strictly non-PII queue fields (`queue_number`, `service_type`, `request_status`, `queue_status`, `called_at`), enforced `SELECT` for today (`Asia/Manila`) via RLS, synced automatically via `tr_sync_queue_display_entry`, and published to `supabase_realtime`.
- **Parish-Office-Only Access Control & Device Provisioning (`lib/utils/kiosk-host.ts`, `lib/utils/kiosk-device.ts`, `lib/actions/walk-in.ts`, `components/staff/walk-in-queue-panel.tsx`, `.env.example`):**
  - Removed the public Walk-In entry button from `components/auth/auth-sheet.tsx`.
  - Added unactivated lock screens on `/walk-in` (**"Parish Office Kiosk Only"**) and `/queue-display` (**"Parish Office TV Display Only"**), skipping `queue_display_entries` queries unless authorized.
  - Added `activateKioskDeviceAction("kiosk" | "tv")` (logs activation to `audit_logs`, signs out staff first via `auth.signOut()`, issues HMAC-SHA256 `HttpOnly` cookie with `secure: await isCurrentRequestHttps()`), `deactivateKioskDeviceAction()`, and inline-confirmed `"Exit Kiosk Mode (Staff Only)"` / `"Exit TV Mode"` buttons.
  - Enforced host + active `"kiosk"` cookie or active staff/admin role inside `submitWalkInCertificateAction` and `submitWalkInMassIntentionAction`.
- **Walk-In Kiosk Wizard & Printable Queue Slip (`app/walk-in/page.tsx`, `components/kiosk/walk-in-kiosk-wizard.tsx`, `app/globals.css`):**
  - Built a touch-friendly 3-step wizard (`1. Choose Service` → `2. Request Details` → `3. Queue Number Slip`) supporting all 7 parish services, `<PhMobileInput />` (`+63`), `<DatePickerField />`, `<PurposeSelectField />`, 1–10 Mass intentions (`150`-char notes), and **zero `<input type="file">` controls**.
  - Added locked kiosk header (`Active Office Kiosk` pill, no public site nav/footer), `@media print` `#walk-in-queue-slip` receipt layout, `Finish & Clear Screen Now` resetting back to `/walk-in` Step 1 for consecutive guests, `Stay Longer (+60s)`, and automatic 60s (`5s` after print) privacy reset via `clearKioskGuestSessionAction()`.
- **Staff Queue Counter Management & Reports Integration:**
  - Added `<WalkInQueuePanel />` on `/staff` with `Call Next Waiting`, per-row `Call` / `Skip` / `Verify & Complete`, and inline-confirmed **"Activate Kiosk on This Device"** / **"Lock as Office TV"** buttons.
  - Added `<WalkInCounterControls />` on `/staff/requests/[id]` with `Call to Counter (Now Serving)`, `Skip Queue`, `Return to Waiting`, mandatory counter physical ID confirmation checkbox for certificates, optional fee + `0/300` remarks, and `Complete & Release at Counter (No QR Needed)`.
  - Hidden the online-only `Return` tab on walk-in review decisions (enforced on both UI and `submitStaffDecisionAction()`), badged walk-in items across `/staff`, `/staff/requests`, and `/staff/requests/[id]`, and updated nullable `user_id` handling + `counter_amount_received` metrics across Reports and CSV export.
- **Fullscreen Office TV Queue Display (`app/queue-display/page.tsx`, `components/kiosk/queue-display-board.tsx`):**
  - Built high-contrast Light & Dark mode `16:9` TV board (`NOW SERVING` hero card with `aria-live="polite"`, `UP NEXT` list, `Waiting` & `Served Today` KPI tiles, live 1-second Manila clock, and Fullscreen toggle) reading exclusively from `queue_display_entries` and subscribed via `RealtimeRefreshSync`.

---

## 3. Files and Modules Added or Changed

### Added
- `supabase/migrations/20261203000003_walkin_queue.sql` — Walk-in columns, daily counter table, trigger updates, and zero-PII `queue_display_entries` mirror table with Realtime.
- `lib/utils/kiosk-host.ts` — Host header normalization and optional `KIOSK_ALLOWED_HOSTS` enforcement (`kiosk.parokonek.me` subdomain isolation).
- `lib/utils/kiosk-device.ts` — HMAC-SHA256 `parokonek_kiosk_device` token signing/verification ending at midnight `Asia/Manila`, cookie helpers, and `isCurrentRequestHttps()`.
- `lib/validations/walk-in.ts` — Zod schemas for walk-in guest contact/service payloads, queue transitions, and counter completion.
- `lib/supabase/mass-intention-validation.ts` — Shared schedule, lead-day, and closed-date validator reused by online and walk-in Mass Intention submissions.
- `lib/actions/walk-in.ts` — Authorized walk-in submission actions, kiosk/TV device activation & deactivation actions, session clearing, and staff queue/counter actions.
- `components/kiosk/walk-in-kiosk-wizard.tsx` & `app/walk-in/page.tsx` — Parish-office-gated 3-step kiosk wizard, `"Parish Office Kiosk Only"` lock screen, and printable queue slip with auto-reset.
- `components/kiosk/queue-display-board.tsx` & `app/queue-display/page.tsx` — Parish-office-gated, zero-PII fullscreen office TV queue monitor and lock screen.
- `components/staff/walk-in-queue-panel.tsx` & `components/staff/walk-in-counter-controls.tsx` — Staff counter queue management, device locking buttons, and counter ID verification controls.
- `docs/accomplishments/phase-13-walkin-kiosk-queue.md` & `docs/screenshots/phase-13/*.png` — Accomplishment report and verified screenshots.

### Modified
- `.env.example` — Documented optional `KIOSK_ALLOWED_HOSTS` and `KIOSK_TOKEN_SECRET`.
- `types/database.ts` — Added `SubmissionChannel`, `QueueStatus`, walk-in columns on `service_requests`, and `queue_display_entries`.
- `lib/validations/requests.ts` & `lib/actions/requests.ts` — Extracted shared `parseCertificateDetailsPayload` and `validateAndPrepareMassIntentionItems`.
- `lib/utils/requests-display.ts` & `lib/supabase/staff-queries.ts` — Added `QUEUE_STATUS_BADGE`, `formatQueueStatus`, `resolveRequesterInfo`, and nullable `user_id` handling.
- `lib/actions/staff.ts` — Blocked online-only `Return` on walk-in requests, set `queue_status = 'skipped'` on decline, guarded nullable `user_id` profile lookups, and revalidated `/queue-display`.
- `lib/utils/reports.ts`, `app/staff/reports/page.tsx`, `app/api/staff/reports/export/route.ts`, `app/staff/scanner/page.tsx`, & `app/api/tickets/validate/route.ts` — Added walk-in requester fallbacks and `counter_amount_received` reporting.
- `app/globals.css`, `components/auth/auth-sheet.tsx`, `components/portal/portal-sidebar.tsx`, `lib/realtime/route-subscriptions.ts`, `components/staff/review-decision-form.tsx`, `app/staff/page.tsx`, `app/staff/requests/page.tsx`, `components/staff/staff-request-queue.tsx`, `app/staff/requests/[id]/page.tsx`, & `CHANGELOG.md`.

---

## 4. Database Changes

- **Migration File:** `supabase/migrations/20261203000003_walkin_queue.sql` *(applied on remote Supabase project `ParoKonek` / `yghomvdrthqoelfuihib`)*:
  - Altered `public.service_requests` (`user_id` nullable; added `submission_channel`, `walk_in_full_name`, `walk_in_contact_number`, `walk_in_email`, `queue_date`, `queue_seq`, `queue_number`, `queue_status`, `called_at`, `counter_amount_received`, `counter_completed_by`, `counter_completed_at`).
  - Added `public.walk_in_queue_counters` (RLS deny-all to clients) and atomic daily `W-001` sequence assignment in `before_insert_service_request()`.
  - Created `public.queue_display_entries` (non-PII mirror table with RLS public `SELECT` for today only) maintained by `tr_sync_queue_display_entry` and published to `supabase_realtime`.

---

## 5. Testing Done

- **Static Audits & Production Build:**
  - Static check across Phase 13 TS/TSX files: `0` hard-coded `#hex` colors and `0` TypeScript `any` types (`exit 0`).
  - `npm.cmd run typecheck`: `exit 0`.
  - `npm.cmd run lint`: `exit 0` (`0` errors, `0` warnings).
  - Clean `.next` production build (`npm.cmd run build`): `exit 0`.
- **Phase 13 Unit, Server Action & Browser E2E Suite (`verify-phase-13.mjs`, `exit 0`):**
  - Verified `+63` normalization/rejections, paused-service rejection, `W-001` walk-in certificate creation (`user_id: null`), mass intention child-insert rollback, `callNextWalkInAction`, mandatory `physicalIdVerified` counter check, `decline -> skipped`, blocked online-only `return`, nullable `user_id` CSV export, public `AuthSheet` Walk-In hiding, locked `/walk-in` & `/queue-display` gates, host isolation (`KIOSK_ALLOWED_HOSTS`) & HMAC-SHA256 device token mode checks (`"tv"` blocked from `"kiosk"`), staff Kiosk/TV device activation + sign-out, `/walk-in` zero `<input type="file">` + `W-001` slip + reset for next visitor, Staff queue/detail controls, and locked `/queue-display` Light & Dark modes with **zero PII** (`0px` horizontal overflow).
- **Regression Suites (`exit 0` across all prior v2 phases):**
  - `verify-phase-12.mjs`, `verify-phase-11.mjs`, `verify-phase-10.mjs`, and `verify-phase-9.mjs`: all **PASS** (`exit 0`).

---

## 6. Screenshots

1. `docs/screenshots/phase-13/01-walkin-kiosk-service-select-light.png` — Activated Kiosk (`/walk-in`) Step 1 service selector with `Active Office Kiosk` header and zero public navigation.
2. `docs/screenshots/phase-13/02-walkin-kiosk-queue-slip-light.png` — Step 3 printable `W-001` Queue Number Slip with Print & auto-clear controls.
3. `docs/screenshots/phase-13/03-staff-walkin-review-and-counter-light.png` — Staff Request Detail (`/staff/requests/[id]`) displaying `Walk-In · Queue W-001 · Counter ID Check` and Counter Verification controls.
4. `docs/screenshots/phase-13/04-tv-queue-display-light.png` — Locked `/queue-display` Office TV Queue Monitor in Light Mode showing `NOW SERVING W-001`, `UP NEXT W-002`, zero PII, and `Exit TV Mode`.
5. `docs/screenshots/phase-13/05-tv-queue-display-dark.png` — Locked `/queue-display` Office TV Queue Monitor in Dark Mode.

---

## 7. Issues and Deviations

- **Security Upgrade Requested During UAT:** Based on the user's request not to expose Walk-In mode publicly on `parokonek.me`, Walk-In entry points were removed from public navigation, both `/walk-in` and `/queue-display` require staff auth or a midnight-expiring HMAC-SHA256 `parokonek_kiosk_device` cookie provisioned from `/staff`, and optional `KIOSK_ALLOWED_HOSTS` subdomain isolation was added.
- **Unrelated Workspace Files Preserved:** Kept `.vscode/` and the user's `allowedDevOrigins` adjustment in `next.config.ts` untouched and unstaged.

---

## 8. Next Steps

1. Push `phase-13-walkin-kiosk-queue` to `origin` (`main` untouched until final PR/merge review).
2. Proceed to **Phase 14 (`phase-14-device-sessions-uat`)** for active device session tracking & remote sign-out on `/profile`, full v2 E2E UAT, and capstone documentation closure.
