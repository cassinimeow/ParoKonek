# Phase 9 Accomplishment Report — Performance, Auth Recovery, Mobile Formatting & Branded Footer (`phase-9-perf-polish-footer`)

**Date:** 2026-12-02  
**Branch:** `phase-9-perf-polish-footer`  
**Partner Parish:** Nuestra Señora de Salvacion Parish (PUP Manila Capstone Project)

---

## 1. Summary

Phase 9 begins ParoKonek's **v2 Post-Deployment Development** based on post-demonstration feedback from Prof. Apsay, the Parish Office, and Team Leader Elizander Aguila.

This phase removed all 18 full-screen blocking loading screens (`app/**/loading.tsx`) and eliminated redundant Supabase Auth round-trips in Next.js middleware and server rendering, making route transitions feel immediate. It also delivered **Forgot MPIN** email-OTP recovery inside the Login drawer, a strict **`+63` numeric-only Philippine mobile input** across Profile, Sign Up, and Admin user creation, and a unified **Branded Parish Footer** displaying the ParoKonek emblem, office hours, clickable phone/email contacts, Facebook Page link, and RA 10173 compliance badge across every public and portal page.

---

## 2. Features / Tasks Completed

- **Removed Blocking Loading Screens & Optimized Navigation Speed (Elizander):**
  - Deleted all 18 `app/**/loading.tsx` files and unused `components/page-loader.tsx` so Next.js App Router transitions keep the current layout responsive instead of flashing full-screen spinners.
  - Added an unauthenticated fast-path in `lib/supabase/middleware.ts`: visitors with no `sb-*-auth-token` cookie bypass Supabase client initialization on public routes and redirect immediately on protected routes (`0` Auth HTTP round-trips).
  - Switched middleware (`lib/supabase/middleware.ts`) and `getCurrentHeaderUser()` (`lib/supabase/auth-user.ts`) to `supabase.auth.getClaims()` for fast local JWKS JWT verification (while keeping `getUser()` on sensitive mutation Server Actions), forwarded `@supabase/ssr` token-refresh cache headers, memoized per-request Supabase server clients and public schedule queries with `React.cache()`, and enabled `experimental.optimizePackageImports: ["lucide-react"]` in `next.config.ts`.
- **Forgot MPIN Login Recovery (Prof. Apsay):**
  - Added a 2-step `"Forgot MPIN?"` flow directly inside `AuthSheet` (Log In tab) with keyboard focus management, hCaptcha protection, anti-enumeration messaging (unknown emails do not disclose account existence), 6–8 digit email OTP verification (`signInWithOtp` + `verifyOtp`), new 4-digit MPIN update (`deriveSupabasePasswordFromMpin`), automatic clearing of prior MPIN lockout counts, and role-based redirect (`/staff` or `/home`).
- **Strict `+63` Philippine Mobile Number Input (Prof. Apsay):**
  - Built reusable `<PhMobileInput />` (`components/ph-mobile-input.tsx`) and `lib/utils/phone.ts` featuring a locked `+63` badge, `inputMode="numeric"` 10-digit suffix (`9XXXXXXXXX`), automatic stripping of non-digits and leading `0`/`+63` on paste or load (preserving compatibility with existing `09...` rows), and strict `+639XXXXXXXXX` Zod validation across `/profile`, Sign Up, and `/staff/users`.
- **Shared Branded Parish Footer (Prof. Apsay):**
  - Created `<SiteFooter />` (`components/site-footer.tsx`) displaying the ParoKonek logo (`/parokonek-logo.jpg`), parish tagline, office hours, clickable landline (`(02) 8777-9425`), mobile (`+63 951-974-7578`), email (`nsdsalvacion@gmail.com`), external Facebook Page link (`target="_blank" rel="noopener noreferrer"`), and RA 10173 badge, replacing 4 separate minimal footers across `/`, `/announcements`, `/schedules`, and `PortalFrame`.
- **v2 Governance Alignment (`AGENTS.md`):**
  - Updated `AGENTS.md` §1 and §3 to formally authorize the Phases 9–14 post-deployment roadmap while keeping online payments, SMS gateways, and unapproved npm dependencies out of scope.

---

## 3. Files and Modules Added or Changed

### Added
- `lib/utils/phone.ts` — Canonical `+639XXXXXXXXX` regex, paste/legacy normalization (`extractPhMobileSuffix`, `normalizePhMobileToE164`), and optional validation helper.
- `components/ph-mobile-input.tsx` — Reusable accessible `+63` prefixed numeric-only Philippine mobile input component.
- `components/site-footer.tsx` — Shared branded parish footer with ParoKonek logo, office hours, contact links, Facebook Page button, and RA 10173 notice.
- `docs/accomplishments/phase-9-perf-polish-footer.md` — Phase 9 accomplishment report for capstone documentation.
- `docs/screenshots/phase-9/*.png` — Verified Light & Dark desktop/mobile UI screenshots for Phase 9.

### Modified
- `AGENTS.md` — Expanded v1 scope note into authorized v2 roadmap and added Phases 9–14 branch workflow table.
- `next.config.ts` — Added `experimental.optimizePackageImports: ["lucide-react"]`.
- `lib/supabase/middleware.ts` — Added unauthenticated cookie fast-path, `supabase.auth.getClaims()` local JWT verification, and `@supabase/ssr` token-refresh header forwarding.
- `lib/supabase/server.ts` — Memoized per-request `createClient()` with `React.cache()`.
- `lib/supabase/auth-user.ts` — Switched `getCurrentHeaderUser()` to `supabase.auth.getClaims()` while retaining authoritative `profiles` role lookup.
- `lib/supabase/parish-data.ts` — Memoized `fetchPublicParishScheduleData()` and `fetchServiceSettingsMap()` with `React.cache()`.
- `lib/constants/parish.ts` — Added clickable `tel:` hrefs, `+63` formatted mobile label, and `facebookLabel` / `facebookUrl` contact constants.
- `lib/validations/auth.ts` — Added `forgotMpinRequestSchema` & `forgotMpinResetSchema` and enforced `+639XXXXXXXXX` mobile validation in `signUpSchema`.
- `lib/validations/requests.ts` & `lib/validations/admin.ts` — Enforced canonical `+639XXXXXXXXX` mobile validation in `profileUpdateSchema` and `createStaffAccountSchema`.
- `lib/actions/auth.ts` — Added `requestForgotMpinOtpAction()` (with hCaptcha check and anti-enumeration) and `resetForgottenMpinAction()` (OTP verify, derived MPIN update, lockout reset, role redirect).
- `components/auth/auth-sheet.tsx` — Added `"Forgot MPIN?"` 2-step recovery flow, focus transfer, `aria-pressed` toggles, autofill/spellcheck hints, and `<PhMobileInput />` on Sign Up.
- `components/profile/profile-form.tsx` — Wired `<PhMobileInput />` with automatic normalization of legacy `09...` numbers.
- `components/staff/users-manager.tsx` — Wired compact `<PhMobileInput />` into the Admin Staff Account provisioning form.
- `components/portal/portal-frame.tsx`, `app/page.tsx`, `app/announcements/page.tsx`, `app/schedules/page.tsx` — Unified all page footers onto `<SiteFooter />`.
- `CHANGELOG.md` — Logged Phase 9 additions, optimizations, and removals.

### Removed
- `app/**/loading.tsx` (18 route loader files) & `components/page-loader.tsx` — Removed full-screen blocking spinner screens to eliminate perceived navigation lag.

---

## 4. Database Changes

None in Phase 9. Existing `profiles.contact_number`, `login_attempts` RPCs (`check_login_lockout`, `record_login_attempt`), and Supabase Auth email OTP endpoints were reused with zero schema migrations or RLS regressions.

---

## 5. Testing Done

All verification ran against the compiled production Next.js `15.5.29` Turbopack bundle (`npm.cmd run build` -> exit `0`):

- **TypeScript & Linting:** `npm.cmd run typecheck` (`tsc --noEmit`) exited `0`; `npm.cmd run lint` (`eslint`) exited `0`; static scan for hard-coded `#hex` colors and `any` types across new/modified Phase 9 components returned `0` matches.
- **Unit & Server Action Tests (`verify-phase-9.mjs`):**
  - Verified `extractPhMobileSuffix`, `normalizePhMobileToE164`, and Zod schemas across `profileUpdateSchema`, `signUpSchema`, `createStaffAccountSchema`, `forgotMpinRequestSchema`, and `forgotMpinResetSchema`.
  - Verified `requestForgotMpinOtpAction` enforces hCaptcha when configured, sets `shouldCreateUser: false`, and returns neutral anti-enumeration success for unknown emails.
  - Verified `resetForgottenMpinAction` rejects invalid OTPs, updates derived MPIN credentials on valid OTP, clears `recordLoginAttempt` lockouts, and routes by role (`/staff` vs. `/home`).
- **Headless Chrome E2E Verification (`next start` + local mock Supabase):**
  - Verified unauthenticated `/` and `/home` redirect make **0** `/auth/v1/user` HTTP calls.
  - Verified `<SiteFooter />` renders the loaded ParoKonek emblem, landline/mobile `tel:` links, `mailto:` link, secure `target="_blank" rel="noopener noreferrer"` Facebook link, and `0px` horizontal overflow across Light desktop (`1280x900`) and Dark mobile (`375x812`).
  - Verified `AuthSheet` `"Forgot MPIN?"` transfers focus to `"Reset Your 4-Digit MPIN"`, enforces hCaptcha server-side, and renders `<PhMobileInput />` on Sign Up.
  - Verified `/profile` normalizes legacy `09171234567` into `+63 | 9171234567`, strips letters/symbols on input (`abc0998-765-4321xyz` -> `9987654321`), and persists canonical `+639987654321`.
- **Regression Suites:** Re-ran `verify-staff-nav-scoping.mjs` (all 7 role navigation assertions passed with `getClaims()`) and `verify-resilient-refresh.mjs` (all Phases A–D realtime refresh assertions passed with `0` suspended lanes).

---

## 6. Screenshots

| Branded Parish Footer (Desktop Light) | Forgot MPIN Recovery Drawer (Light) |
| --- | --- |
| ![Branded Parish Footer Light](../screenshots/phase-9/01-branded-footer-light.png) | ![Forgot MPIN Drawer Light](../screenshots/phase-9/02-forgot-mpin-drawer-light.png) |

| Profile `+63` Mobile Input (Desktop Light) | Branded Parish Footer (Mobile `375px` Dark) |
| --- | --- |
| ![Profile +63 Input Light](../screenshots/phase-9/03-profile-plus63-light.png) | ![Branded Footer Mobile Dark](../screenshots/phase-9/04-branded-footer-mobile-dark.png) |

---

## 7. Issues and Deviations

- **Official Parish Facebook Page URL Pending:** Because the exact Facebook page URL has not yet been provided, `PARISH_INFO.contact.facebookUrl` in `lib/constants/parish.ts` currently points to a valid Facebook search URL for *Nuestra Señora de Salvacion Parish* as a working fallback. Once the team shares the exact page link, it is a single-line constant update before or after merging Phase 9.
- **No New Dependencies Added:** Zero packages were added to `package.json` in Phase 9, staying aligned with `AGENTS.md` §2.

---

## 8. Next Steps

**Phase 10 (`phase-10-forms-and-services`)** will build on this foundation to add:
- Zero-dependency interactive Calendar Popover (`<DatePickerField />`) with Year/Month jump and schedule-aware date blocking.
- Purpose of Request preset dropdown with `"Other (Specify)"` input.
- 150-character limit + live counter on Mass Intention notes.
- Multiple Mass Intentions per grouped submission with individual dates and Mass schedules (`mass_intention_items` table + capacity trigger).
- Expanded `/services` hub featuring the **Big 3** (`Baptismal Certificate`, `Mass Intention`, `1st Communion Certificate`), **Other Services** (`Confirmation/Kumpil`, `Good Moral`, `Parish Permission Letter`, `No Record`), and **Certificate vs. Service Request** filtering.
