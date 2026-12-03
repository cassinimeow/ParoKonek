# Phase 14 Accomplishment Report — Active Device Sessions, Remote Sign-Out & Full v2 UAT (`phase-14-device-sessions-uat`)

**Date:** 2026-12-03  
**Branch:** `phase-14-device-sessions-uat` (branched off `phase-13-walkin-kiosk-queue` at `d709419`)  
**Partner Parish:** Nuestra Señora de Salvacion Parish (PUP Manila Capstone Project)

---

## 1. Summary

Phase 14 completes **ParoKonek v2** by giving every Parishioner, Staff member, and Administrator visibility and control over all active devices signed in to their account from **My Profile (`/profile`)**, enforcing remote session termination in middleware, and closing out full v2 End-to-End UAT and documentation across Phases 9–14.

From `/profile` → **Active Devices & Sessions**, users see each signed-in browser/device (`Chrome on Windows`, `Safari on iOS`, `Microsoft Edge on Windows`), a **"Current Device"** badge (`session_id` verified from JWT claims), trailing-masked IP addresses (`RA 10173` data minimization), and Manila timestamps. Users can remotely terminate an individual session (**Log Out This Device**) or end every other session at once (**Log Out All Other Devices**) using a native `<dialog>` confirmation modal. Revoked sessions cannot be resurrected and are immediately signed out cleanly (`/?auth=login&session_revoked=1`) on their next protected route navigation.

---

## 2. Features / Tasks Completed

- **Database Schema & Secure Auth Session Revocation (`supabase/migrations/20261203000004_user_sessions.sql`):**
  - Created `public.user_sessions` keyed by Supabase `session_id` UUID (`device_label`, `device_type`, `browser_name`, `os_name`, `ip_masked`, `created_at`, `last_seen_at`, `revoked_at`, `revoked_reason`).
  - Added covering partial indexes (`user_sessions_user_active_last_seen_idx`, `user_sessions_revoked_lookup_idx`) and strict RLS policies (`(select auth.uid()) = user_id` for `SELECT`/`INSERT`/`UPDATE`; no `DELETE` policy).
  - Created `public.revoke_user_auth_session(p_user_id uuid, p_session_id uuid)` (`SECURITY DEFINER`, `set search_path = ''`, granted exclusively to `service_role`) to remove target rows from `auth.sessions`.
- **Privacy-Safe Device Parsing, Throttled Tracking & Actions (`lib/validations/sessions.ts`, `lib/utils/device-sessions.ts`, `lib/supabase/user-sessions.ts`, `lib/actions/sessions.ts`):**
  - Added `parseUserAgent`, `maskIpAddress`, `extractSessionIdFromClaims`, `extractSessionIdFromAccessToken`, and `shouldTouchSessionLastSeen` (5-minute update throttle on routine page views).
  - Enforced a non-resurrection guard in `recordOrTouchUserSession()` so revoked rows stay revoked permanently.
  - Added `revokeDeviceSessionAction` (current browser signs out with `scope: "local"`; remote device marks `revoked_at`, invokes `revoke_user_auth_session` RPC, and logs `session_revoked` to `audit_logs`) and `revokeAllOtherSessionsAction` (`supabase.auth.signOut({ scope: "others" })` + `sessions_revoked_others` audit entry).
- **Middleware Revocation Enforcement & Scoped Auth Lifecycle (`lib/supabase/middleware.ts`, `lib/actions/auth.ts`, `app/auth/callback/route.ts`, `lib/actions/requests.ts`, `lib/actions/walk-in.ts`, `components/public-header.tsx`):**
  - Recorded sessions on login, email OTP verification, PKCE callback, and `/profile` loads.
  - Scoped routine `signOutAction` and kiosk `signOut` calls to `{ scope: "local" }` so signing out one browser never terminates unrelated devices.
  - Automatically signed out all other sessions (`scope: "others"` + `revoked_reason: "mpin_reset"`) whenever a user resets or changes their 4-digit MPIN (with resilient guards for non-session test contexts).
  - Added `user_sessions` revocation check inside `updateSession` middleware on protected routes (`/home`, `/services`, `/ticket`, `/profile`, `/staff`), signing out revoked sessions locally and redirecting to `/?auth=login&session_revoked=1` with a clear notice in `<AuthSheet />`.
- **`/profile` Active Devices UI (`components/profile/active-sessions-card.tsx`, `app/profile/page.tsx`, `app/globals.css`):**
  - Built `<ActiveSessionsCard />` using a native `<dialog>` confirmation modal (`showModal()`, `closedby="any"` + pointer-outside fallback, `dialog:modal` & `dialog::backdrop` scroll containment, `autoFocus` on `Cancel`), Light/Dark token parity, and `375px` mobile responsiveness.
- **Official Parish Facebook Link & Real-Time In-App Notifications (`supabase/migrations/20261203000005_in_app_notifications.sql`, `lib/constants/parish.ts`, `components/notifications/notification-bell.tsx`, `lib/actions/notifications.ts`, `lib/utils/notifications.ts`, `lib/validations/notifications.ts`):**
  - Updated `PARISH_INFO.contact.facebookUrl` to `https://www.facebook.com/NSDSParish`.
  - Added `public.notifications` with owner RLS, `guard_notification_read_update()` trigger (restricting client updates strictly to `is_read` / `read_at`), `emit_service_request_notifications()` Postgres trigger (notifying parishioners on submission, return, approval, completion, and decline, and notifying all Staff/Admin accounts on new online/walk-in requests and resubmitted returned requests), Realtime replication, and a native `[popover="auto"]` `<NotificationBell />` in `<PublicHeader />` with unread badge (`9+` cap), live announcements, and `Mark all read`.
- **v2 Documentation Closure (`README.md`, `docs/manuals/parishioner-guide.md`, `docs/manuals/staff-admin-manual.md`, `docs/deployment-guide.md`, `docs/capstone-defense-notes.md`, `CHANGELOG.md`):**
  - Updated all system manuals, deployment instructions, environment variable docs, and capstone defense reference covering Phases 1–14.

---

## 3. Files and Modules Added or Changed

### Added
- `supabase/migrations/20261203000004_user_sessions.sql` — `user_sessions` table, partial indexes, RLS policies, and `revoke_user_auth_session` RPC.
- `lib/validations/sessions.ts` — Zod `revokeSessionSchema` UUID validation.
- `lib/utils/device-sessions.ts` — User-Agent parser, IPv4/IPv6 masker, JWT `session_id` helpers, and 5-minute touch throttle helper.
- `lib/supabase/user-sessions.ts` — Header reader, `getCurrentVerifiedSessionId`, `recordOrTouchUserSession`, `markSessionRevoked`, and `markOtherSessionsRevoked`.
- `lib/actions/sessions.ts` — Server Actions for single-device and all-other-devices revocation with `audit_logs`.
- `components/profile/active-sessions-card.tsx` — Active Devices list + native `<dialog>` confirmation UI on `/profile`.
- `docs/accomplishments/phase-14-device-sessions-uat.md` & `docs/screenshots/phase-14/*.png` — Final accomplishment report and verified screenshots.

### Modified
- `types/database.ts` — Added `DeviceType`, `SessionRevokeReason`, `user_sessions` table types, and `revoke_user_auth_session` RPC signature.
- `lib/supabase/middleware.ts`, `components/public-header.tsx`, `components/auth/auth-sheet.tsx`, `components/site-footer.tsx`, `components/portal/portal-nav-items.ts`, `app/schedules/page.tsx`, `lib/constants/parish.ts`, `app/walk-in/page.tsx`, `components/kiosk/walk-in-kiosk-wizard.tsx`, `lib/actions/auth.ts`, `app/auth/callback/route.ts`, `lib/actions/requests.ts`, `lib/actions/walk-in.ts`, `app/profile/page.tsx`, & `app/globals.css`.
- `README.md`, `docs/manuals/parishioner-guide.md`, `docs/manuals/staff-admin-manual.md`, `docs/deployment-guide.md`, `docs/capstone-defense-notes.md`, & `CHANGELOG.md`.

---

## 4. Database Changes

- **Database Migrations:**
  - `supabase/migrations/20261203000004_user_sessions.sql` *(applied on remote Supabase project `ParoKonek` / `yghomvdrthqoelfuihib`)*: `public.user_sessions` + `public.revoke_user_auth_session`.
  - `supabase/migrations/20261203000005_in_app_notifications.sql` *(applied on remote Supabase project `ParoKonek` / `yghomvdrthqoelfuihib`)*: `public.notifications`, immutability & trigger-based role-aware notifications on `service_requests`, and `supabase_realtime` publication.
- **Live Supabase Security & Performance Advisors (`get_advisors`):**
  - `security`: `0` database, RLS, view, storage, or function security issues across all 13 migrations (`auth_leaked_password_protection` remains an optional Supabase Dashboard Auth toggle).
  - `performance`: `0` `unindexed_foreign_keys`, `0` `auth_rls_initplan`, `0` `multiple_permissive_policies` warnings.

---

## 5. Testing Done

- **Static Audits & Production Build:**
  - Zero hard-coded `#hex` colors and zero TypeScript `any` types across all Phase 14 files (`exit 0`).
  - `npm.cmd run typecheck`: `exit 0`.
  - `npm.cmd run lint`: `exit 0`.
  - Clean `.next` production build (`npm.cmd run build`): `exit 0`.
- **Live Supabase + Chrome Browser Subagent UAT (`http://localhost:3000`):**
  - **Roles & Routes Audited:** Public logged-out (`/`, `/announcements`, `/schedules`, `AuthSheet`, `/walk-in` lock, `/queue-display` lock), Parishioner (`/home`, `/profile`, `/services`, `/services/baptismal`, `/services/mass-intention`, `/ticket`), and Staff/Admin (`/staff`, `/staff/requests`, `/staff/requests/[id]`, `/staff/scanner`, `/staff/announcements`, `/staff/users`, `/staff/audit-logs`, `/staff/schedules`, `/staff/reports`, `/walk-in`, `/queue-display`, `/profile`) across Desktop (`1280×800` Light/Dark) and Mobile (`375×812`).
  - **Runtime & Quality Metrics:** `0` app console errors, `0` failed HTTP (`>= 400`) requests, `0` Critical or Major findings, `0px` horizontal overflow everywhere, `public.user_sessions` tracking & native `<dialog>` confirmation modal verified live on `/profile`, and Lighthouse Accessibility/Best Practices/SEO/Agentic scores verified at **100/100** (`32/32` on `/staff` & `/schedules`, `30/30` on `/queue-display`).
- **Automated Phase 14 & Full v2 E2E UAT Suites (`verify-phase-9.mjs` through `verify-phase-14.mjs`, `exit 0`):**
  - `verify-phase-14.mjs` (unit, actions, native `<dialog>`, Light/Dark, `375px` mobile, middleware revocation redirect): PASS (`exit 0`).
  - `verify-phase-9.mjs` through `verify-phase-13.mjs`: all PASS (`exit 0`).

### Live v2 UAT Flow

```mermaid
flowchart LR
  S1["1. Live Supabase Advisors (0 DB/RLS Issues)"] --> S2["2. Public Logged-Out Chrome UAT"]
  S2 --> S3["3. Parishioner Live Chrome UAT"]
  S3 --> S4["4. Staff/Admin, Kiosk & TV Live UAT"]
  S4 --> S5["5. Apply UAT Polish & Regression Fixes"]
  S5 --> S6["6. Live 100/100 Lighthouse + Phases 9–14 E2E (Exit 0)"]
```

### Live Chrome UAT & Regression Findings (Before vs. After)

| Finding | Before UAT | Fix Applied | After UAT / Verification | Source |
| --- | --- | --- | --- | --- |
| **Facebook Footer Link Name (`label-content-name-mismatch`)** | `<SiteFooter />` displayed `"Facebook Page"`, while `aria-label` started with `"Visit Nuestra Señora de Salvacion Parish..."` (omitting `"Facebook Page"` verbatim). | Updated `aria-label` to begin with `"Facebook Page — Nuestra Señora de Salvacion Parish (opens in a new tab)"`. | Re-checked in live Chrome Lighthouse snapshot on `/schedules`: **100/100 Accessibility (`32/32` passed, `0` failed)**. | `components/site-footer.tsx` |
| **Light Mode `/schedules` Break-Time Contrast** | `"Break: 12:00 PM–2:00 PM"` used `text-[11px] text-muted-foreground/85`, measuring `4.35:1` contrast on Light Mode (`< 4.5:1` WCAG AA). | Switched break sub-lines to `text-xs text-muted-foreground` (removing `/85` opacity dimming). | Re-checked on `/schedules` Light Mode in Chrome Lighthouse: `color-contrast` **PASS (`32/32`)**. | `app/schedules/page.tsx` |
| **`AuthSheet` `"Back to Log In"` Premature Errors** | Returning from `"Forgot MPIN?"` back to Log In triggered immediate required-field validation errors before submit. | Added distinct React `key` props (`"forgot-request"`, `"forgot-reset"`, `"login"`, `"signup"`) on each `<form>` and cleared form errors inside `switchTab()`. | Returning between Forgot MPIN and Log In keeps all inputs clean until submit (`verify-phase-9.mjs` **PASS**). | `components/auth/auth-sheet.tsx` |
| **`/walk-in` Step 1 Online-Upload Copy** | Walk-In Baptismal card description reused online text mentioning *"online. Upload your valid government ID... single-use QR ticket."* | Added `kioskSummary` copy tailored for counter queue requests and physical ID verification on `/walk-in`. | Re-checked live `/walk-in` Step 1 in Chrome: displays counter-accurate copy with `0` `<input type="file">`. | `lib/constants/parish.ts`, `app/walk-in/page.tsx`, `components/kiosk/walk-in-kiosk-wizard.tsx` |
| **Staff/Admin Top Nav `Profile` Discoverability** | Staff & Admins could open `/profile` directly by URL, but `<nav aria-label="Portal">` omitted a `Profile` link. | Appended `{ href: "/profile", label: "Profile", icon: User, exact: false }` to `STAFF_NAV_ITEMS`. | Re-checked live `/staff` in Chrome (`1280x800`): 5 clean single-row nav links (`0px` overflow) navigating to `/profile` (`32/32`, **100/100** Lighthouse). | `components/portal/portal-nav-items.ts` |
| **MPIN Reset `signOut` Mock Resilience** | Calling `supabase.auth.signOut({ scope: "others" })` during Forgot MPIN unit tests threw `TypeError` when test doubles omitted `signOut`. | Guarded `typeof supabase.auth.signOut === "function"` in non-fatal other-device cleanup on MPIN reset & change. | Re-ran `verify-phase-9.mjs` through `verify-phase-14.mjs`: **all 6 suites exit `0`**. | `lib/actions/auth.ts`, `lib/actions/requests.ts` |

### ParoKonek v1 Baseline vs. v2 Post-Deployment (Before vs. After)

| Area | v1 Baseline (Phases 1–8) | v2 Expansion (Phases 9–14) |
| --- | --- | --- |
| **Speed, Auth Recovery & Contact** | Blocking full-screen route loaders (`loading.tsx`), middleware `/auth/v1/user` round-trips, no Forgot MPIN UI, flexible local mobile formats, no branded social footer. | Instant non-blocking transitions, fast-path local `getClaims()` + cached `getCurrentHeaderUser()`, Forgot MPIN email OTP recovery, locked `+63` numeric mobile input (`PhMobileInput`), and branded `<SiteFooter />` with Facebook link. |
| **Services, Calendars & Forms** | Baptismal Certificate + single Mass Intention only; native date inputs; plain text Purpose; 300-char notes; single-slot intention capacity. | **Big 3** + 4 **Other Services** (7 total workflows), custom `<DatePickerField />` (with approximate Month/Year), `<PurposeSelectField />` with `Other`, 150-char limit, and **1–10 grouped Mass Intentions** under one QR ticket. |
| **Lists, Filters & Announcements** | Unpaginated history/queue/users lists, 8-item scanner cap, text-only announcements. | Max-5 pagination everywhere (`/ticket`, `/staff/requests`, `/staff/users`, `/staff/scanner` with Manila month filter, `/staff/audit-logs`) + optional 5 MB magic-byte-verified **announcement cover images**. |
| **Walk-In Assistance & TV Display** | Required parishioners to have an online account + ID upload before visiting the counter; no office queue monitor. | **Parish-Office-Only** `/walk-in` Kiosk (locked via `/staff` device cookie + optional `KIOSK_ALLOWED_HOSTS` subdomain, zero upload, printable `W-001` slip, auto-reset) + zero-PII Realtime `/queue-display` TV monitor (**30/30** Lighthouse). |
| **Account Security & Multi-Device Control** | Single-device sign-out only (`supabase.auth.signOut()`), no active session visibility. | `/profile` **Active Devices & Sessions** card powered by `public.user_sessions` + `revoke_user_auth_session` RPC, native `<dialog>` confirmation for per-device or all-other sign-outs, and instant middleware remote-revocation redirect (`/?auth=login&session_revoked=1`). |

---

## 6. Screenshots

1. `docs/screenshots/phase-14/01-profile-active-sessions-light.png` — `/profile` **Active Devices & Sessions** card in Light Mode showing **Current Device** badge, masked IPs, and timestamps.
2. `docs/screenshots/phase-14/02-profile-revoke-dialog-light.png` — Native `<dialog>` confirmation modal before remotely signing out `Safari on iOS`.
3. `docs/screenshots/phase-14/03-profile-active-sessions-dark.png` — `/profile` in Dark Mode after revoking `Safari on iOS` with confirmation banner.
4. `docs/screenshots/phase-14/04-profile-active-sessions-mobile.png` — `/profile` on Mobile (`375×812`) with `0px` horizontal overflow.
5. `docs/screenshots/phase-14/05-remote-revoked-login-banner.png` — Remotely revoked session redirected to `/?auth=login&session_revoked=1` with `AuthSheet` alert notice.
6. `docs/screenshots/phase-14/06-notifications-parishioner-light.png` — Parishioner `/home` with native `<NotificationBell />` popover in Light Mode (`Request Approved`, `Action Needed`, `Request Completed`).
7. `docs/screenshots/phase-14/07-notifications-staff-dark.png` — Staff `/staff` in Dark Mode showing `New Service Request` & `Returned Request Resubmitted` alerts + `Mark all read`.

---

## 7. Issues and Deviations

- **Live Browser UAT Minor Polish Fixes (Resolved & Re-Verified at 100/100 Lighthouse):**
  1. `<SiteFooter />`: Updated Facebook link `aria-label` to start with `"Facebook Page — ..."` (resolves WCAG 2.5.3 `label-content-name-mismatch`).
  2. `/schedules`: Removed `/85` opacity dimming from `"Break: ..."` office-hours text (`text-xs text-muted-foreground`), restoring `>= 4.5:1` Light Mode contrast (`color-contrast` passed).
  3. `AuthSheet`: Added distinct React `key` props across all 4 auth `<form>` elements and cleared form errors in `switchTab()` so `"Back to Log In"` from Forgot MPIN never displays premature validation errors.
  4. `/walk-in` Copy & Staff Navigation: Added counter-accurate `kioskSummary` on Baptismal Certificate cards in `lib/constants/parish.ts` / `app/walk-in/page.tsx` and added `Profile` (`/profile`) to `STAFF_NAV_ITEMS` in `components/portal/portal-nav-items.ts`.
- **Phase 9 Regression Catch & Fix:** Running full v2 UAT caught a `TypeError` inside `verify-phase-9.mjs` mock auth tests when `resetForgottenMpinAction` called `supabase.auth.signOut({ scope: "others" })` on a minimal test double lacking `signOut`. Guarded `typeof supabase.auth.signOut === "function"` in `lib/actions/auth.ts` and `lib/actions/requests.ts`, then re-verified `verify-phase-9.mjs` (`PASS`).
- **Unrelated Workspace Files Preserved:** Kept `.vscode/` and the user's `allowedDevOrigins` adjustment in `next.config.ts` untouched and unstaged.

---

## 8. Next Steps

1. Commit and push `phase-14-device-sessions-uat`, then merge into `main` via pull request for final Vercel production deployment.
