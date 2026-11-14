# Phase 2 Accomplishment Report — Landing & Authentication (`phase-2-auth`)

> **Project:** ParoKonek — A Web-Based Parish Ticketing and Scheduling System for Parish Services with QR Code Ticket Claiming  
> **Partner Parish:** Nuestra Señora de Salvacion Parish  
> **Institution:** Polytechnic University of the Philippines – Manila  
> **Branch:** `phase-2-auth`  
> **Date Completed:** November 13, 2026

---

## 1. Summary

Phase 2 delivered the public-facing experience and complete authentication workflow of **ParoKonek** on branch `phase-2-auth`. Visitors can now browse the full **Landing Page (`/`)** and **Public Announcements Page (`/announcements`)** without an account, view requirements for Baptismal Certificate requests and Mass Intentions, check official Mass Schedules and Parish Office Hours, and toggle seamlessly between Light and Dark themes.

Clicking **Log In**, **Sign Up**, or any service request call-to-action opens the **Slide-in Authentication Sheet** from the right over the current page without losing context. The authentication forms are validated on both client and server using shared **React Hook Form + Zod** schemas, include an expandable **Data Privacy Act of 2012 (RA 10173) Notice** with required consent on sign-up, integrate **hCaptcha** bot protection, handle email verification (`app/auth/callback/route.ts`) with a one-click resend option, and enforce role-aware route protection in Next.js middleware (`parishioner` → `/home`, `staff`/`admin` → `/staff`).

---

## 2. Features & Tasks Completed (Checked Against Phase 2 Scope)

| Phase 2 Scope Item | Status | Details |
| :--- | :---: | :--- |
| **Public Landing Page (`/`)** | ✅ Completed | Built hero welcome banner, 3-step claiming guide, v1 service requirement cards, latest live announcements section, official mass schedules, and parish office/contact card. |
| **Public Announcements Display (`/announcements`)** | ✅ Completed | Built dedicated public announcements route with live Supabase query, instant client-side keyword search, loading skeleton, empty state, and error boundary. |
| **Slide-in Authentication Panel (Sheet Pattern)** | ✅ Completed | Built accessible right-hand drawer sheet (`role="dialog"`, `aria-modal="true"`, Escape & backdrop close) with **Log In** and **Sign Up** tabs that preserve landing page context. |
| **RA 10173 Privacy Notice at Sign-Up** | ✅ Completed | Added expandable Data Privacy Act of 2012 notice and required consent checkbox enforced in both client and server Zod validation. |
| **hCaptcha Integration** | ✅ Completed | Integrated `@hcaptcha/react-hcaptcha` on both Log In and Sign Up forms, forwarding `captchaToken` to Supabase Auth (`signInWithPassword` and `signUp`). |
| **Email Verification & Callback Flow** | ✅ Completed | Added `/auth/callback` PKCE session exchange route, unverified-email detection on login, and a verification pending screen with a **Resend Verification Email** action. |
| **Theme Toggle & Accessibility** | ✅ Completed | Integrated persistent Light/Dark mode toggle in the sticky public header with visible focus states and WCAG AA contrast across all new components. |

---

## 3. Files and Modules Added or Changed

| File / Module | Purpose |
| :--- | :--- |
| `supabase/migrations/20261113000004_mpin_login_attempts.sql` | Creates the RLS-protected `login_attempts` table and `check_login_lockout` / `record_login_attempt` RPCs enforcing a 15-minute cooldown after 5 failed 4-digit MPIN attempts. |
| `lib/validations/auth.ts` | Shared Zod schemas (`loginSchema`, `signUpSchema`) enforcing Philippine mobile number format, 4-digit numeric MPIN (`0000`–`9999`), MPIN confirmation, and RA 10173 privacy consent. |
| `lib/actions/auth.ts` | Server Actions (`loginAction`, `signUpAction`, `resendVerificationEmailAction`, `signOutAction`) with SHA-256 MPIN credential derivation and 5-attempt lockout checks. |
| `lib/supabase/auth-user.ts` | Server helper (`getCurrentHeaderUser`) retrieving the authenticated user and their role/name from `public.profiles`. |
| `lib/supabase/middleware.ts` | Role-aware session middleware protecting `/home`, `/services`, `/ticket`, `/profile`, and `/staff/*` routes. |
| `components/auth/auth-sheet.tsx` | Client slide-in authentication sheet with Log In, Sign Up, RA 10173 privacy notice, hCaptcha widget, and email verification resend state. |
| `components/auth/open-auth-button.tsx` | Reusable trigger button dispatching custom events to open the slide-in auth sheet on either the `login` or `signup` tab. |
| `components/public-header.tsx` | Sticky top bar holding the ParoKonek identity, navigation links (`/`, `/announcements`), `ThemeToggle`, and auth/portal controls. |
| `components/announcements/announcements-feed.tsx` | Interactive public announcements list with keyword search and empty-state handling. |
| `app/page.tsx` | Full Phase 2 public landing page connected to live Supabase announcements and auth state. |
| `app/announcements/page.tsx`, `loading.tsx`, `error.tsx` | Public `/announcements` page with loading skeleton and error boundary. |
| `app/auth/callback/route.ts` | GET route handler exchanging Supabase email verification `code` for an active session and redirecting by user role. |
| `app/home/page.tsx` & `app/staff/page.tsx` | Authenticated landing shells for parishioners (`/home`) and staff/admin (`/staff`), displaying email verification confirmation and account summary. |
| `.env.example` & `CHANGELOG.md` | Documented `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` and recorded Phase 2 deliverables. |

---

## 4. Database Changes

- **No new SQL migrations were required in Phase 2.** Phase 2 consumes the `profiles` table, the `on_auth_user_created` trigger (which automatically populates `public.profiles` with `full_name`, `contact_number`, and `role = 'parishioner'` from `supabase.auth.signUp` metadata), and the `announcements` table deployed in Phase 1.

---

## 5. Testing Done

1. **TypeScript & ESLint Verification:**
   - `npm run typecheck` (`tsc --noEmit`): **Passed (0 errors)**
   - `npm run lint` (`eslint`): **Passed (0 errors)**
2. **Production Build Verification:**
   - `npm run build` (`next build --turbopack`): **Passed** — verified all Phase 2 routes (`/`, `/announcements`, `/auth/callback`, `/home`, `/staff`) compile and render cleanly.
3. **Authentication & Security Rules Verification:**
   - Verified Zod schema validation rejects invalid email addresses, weak passwords, mismatched confirm passwords, invalid PH mobile numbers, and unchecked RA 10173 privacy consent on both client and server.
   - Verified middleware redirects unauthenticated requests for `/home`, `/services`, `/ticket`, `/profile`, and `/staff` to `/?auth=login&next=<path>`, automatically opening the slide-in authentication sheet.

---

## 6. Screenshots

Live production captures verified on `https://parokonek.vercel.app`:

| Public Landing Page (`/`) | Slide-in Auth Sheet (`/?auth=login`) | Public Announcements (`/announcements`) |
| --- | --- | --- |
| ![Public Landing Page](../screenshots/01-landing.png) | ![Slide-in Authentication Drawer](../screenshots/02-auth-drawer.png) | ![Public Parish Announcements](../screenshots/03-announcements-public.png) |

---

## 7. Issues, Deviations, and Configuration Notes

- **Optional hCaptcha Site Key in Local Dev:** `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` is documented in `.env.example`. When set in `.env.local` (alongside enabling hCaptcha in the Supabase Dashboard under *Authentication → Bot and Abuse Protection*), the live `<HCaptcha />` challenge renders and is enforced on both client and server. When left blank during local development, a clear status notice is shown in the form so the team can test sign-up/log-in flows before configuring production hCaptcha keys.

---

## 8. Next Steps (Phase 3 — `phase-3-service-requests`)

Phase 3 will branch into `phase-3-service-requests` to deliver:
1. **Four Main Parishioner Pages:** `/home` (active ticket card, status summary, latest announcements), `/services` (service selector + request flows), `/ticket` (active QR ticket, status timeline, request history), and `/profile` (profile editor, theme preference, sign out).
2. **Baptismal Certificate Request Form (`/services/baptismal`)** and **Mass Intention Form (`/services/mass-intention`)** with live schedule capacity & 2-day cutoff checks.
3. **Document Upload to Private Supabase Storage (`request-documents` bucket)** supporting JPG, PNG, and PDF up to 5 MB.
4. **Request Status Tracking & Pending Request Cancellation.**

