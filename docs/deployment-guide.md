# ParoKonek — Production Deployment & Operations Guide

> **Partner Parish:** Nuestra Señora de Salvacion Parish  
> **Hosting:** Vercel (Next.js 15 App Router) · **Database / Auth / Storage:** Supabase (`ap-southeast-1`)

This runbook documents everything needed to deploy, configure, verify, and operate **ParoKonek** in production.

---

## 1. Architecture Overview

| Component | Service | Purpose |
| --- | --- | --- |
| **Web App & API Routes** | Vercel (Next.js 15) | Server Components, Server Actions, `/api/tickets/validate`, `/api/staff/reports/export`, `/api/cron/expire-tickets`, `/api/health` |
| **Database, Auth & Storage** | Supabase (`Postgres 17`) | 17 RLS-protected tables, `private` RLS helper schema, Auth email verification + OTP, private `request-documents` & public `announcement-images` storage buckets, Realtime publications |
| **Bot Protection** | hCaptcha | Embedded in Sign Up and Login forms; verified natively by Supabase Auth |
| **Transactional Email & Alerts** | Resend + Supabase Realtime | Status update emails on submission, approval (with QR code), return, decline, and completion, complemented by real-time in-app notifications (`public.notifications`) |
| **Scheduled Expiration** | Vercel Cron | Daily call to `GET /api/cron/expire-tickets` at `0 16 * * *` (`16:00 UTC` = `00:00 Asia/Manila`) |

---

## 2. Environment Variables (Vercel & Local)

Configure these variables in **Vercel Project Settings -> Environment Variables** (Production & Preview as applicable) and locally in `.env.local` (never commit secrets):

| Variable | Scope | Required | Description |
| --- | --- | :---: | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Server | Yes | Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public / Server | Yes | Supabase publishable/anon key (enforces RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Yes | Supabase secret/service role key used by `createAdminClient()` for `/api/cron/expire-tickets`, `MPIN` lockout RPCs, admin staff provisioning, and admin audit logs (**never** expose to client) |
| `NEXT_PUBLIC_SITE_URL` | Public / Server | Recommended | Canonical production URL (`https://parokonek.me` or your Vercel domain). If omitted on Vercel, `getSiteBaseUrl()` falls back automatically to `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`. |
| `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` | Public / Server | Production Yes | Public hCaptcha site key rendered inside `AuthSheet`. Notice the matching **hCaptcha Secret Key** is saved inside **Supabase Dashboard**, not in Next.js env. |
| `RESEND_API_KEY` | Server-only | Optional / Prod Yes | Resend API key for parishioner status notification emails (`sk_...`). Degrades gracefully in dev when unset. |
| `RESEND_FROM_EMAIL` | Server-only | Optional | Sender display + verified Resend domain address (e.g., `ParoKonek · Nuestra Señora de Salvacion Parish <noreply@parokonek.me>`; defaults to `<onboarding@resend.dev>` in local dev). |
| `CRON_SECRET` | Server-only | Production Yes | High-entropy bearer secret Vercel automatically sends as `Authorization: Bearer <CRON_SECRET>` to protect `GET /api/cron/expire-tickets`. |
| `MPIN_PEPPER_SECRET` | Server-only | Production Yes | Secret pepper (`>= 16` chars, e.g. `openssl rand -hex 32`) used for HMAC-SHA256 v2 4-digit MPIN credential derivation and v2 hashed client IP rate-limiting (`login_ip_attempts`). |
| `KIOSK_TOKEN_SECRET` | Server-only | Recommended | Long random HMAC-SHA256 secret used to sign `parokonek_kiosk_device` HttpOnly cookies for office Walk-In / TV devices (falls back to derived `SUPABASE_SERVICE_ROLE_KEY` if unset). |
| `KIOSK_ALLOWED_HOSTS` | Server-only | Optional | Comma-separated hostnames permitted to serve `/walk-in` and `/queue-display` in production (e.g., `kiosk.parokonek.me`), returning `404` on the public apex domain. |

---

## 3. Supabase Production Checklist

1. **Apply Database Migrations:**
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npm run db:push
   ```
   Confirm all v1 & v2 migrations are present on remote:
   - `20261112000001_initial_schema.sql` through `20261114134754_enable_realtime_publications.sql` (v1 baseline)
   - `20261202000001_add_v2_service_types.sql` & `20261202000002_v2_services_and_multi_intentions.sql` (v2 services + `mass_intention_items`)
   - `20261203000001_pagination_indexes.sql` (max-5 pagination indexes)
   - `20261203000002_announcement_images.sql` (`announcement-images` bucket + cover image columns)
   - `20261203000003_walkin_queue.sql` (walk-in queue counter + `queue_display_entries` Realtime TV mirror)
   - `20261203000004_user_sessions.sql` (`user_sessions` + `revoke_user_auth_session` RPC)
   - `20261203000005_in_app_notifications.sql` (`notifications` table, triggers & Realtime publication)

2. **Authentication URL Configuration (`Supabase Dashboard -> Authentication -> URL Configuration`):**
   - **Site URL:** `https://<your-production-domain>`
   - **Redirect URLs:** add both:
     - `https://<your-production-domain>/auth/callback`
     - `https://<your-vercel-project>-*.vercel.app/auth/callback` (if testing Vercel preview deployments)

3. **Bot Protection (`Authentication -> Bot and Abuse Protection`):**
   - Enable **hCaptcha protection**.
   - Paste your hCaptcha **Secret Key** into Supabase Dashboard.
   - Add your Vercel production and preview hostnames to the site key's allowed domains in the hCaptcha dashboard.

4. **Email / OTP Settings (`Authentication -> Emails` & `Providers -> Email`):**
   - Verify confirmation emails include the `6`-digit `{{ .Token }}` OTP or PKCE confirmation link pointing to `/auth/callback`.
   - For high deliverability in production, configure custom SMTP (such as Resend SMTP) in Supabase Auth so confirmation emails do not hit Supabase's built-in rate limits.
   - Optionally enable **Leaked Password Protection** under `Authentication -> Policies / Password Security` to clear the remaining Supabase Auth dashboard advisor.

5. **Bootstrap First Parish Administrator:**
   - Have the Parish Administrator sign up normally through ParoKonek so their `auth.users` and `public.profiles` rows are created cleanly.
   - Promote that initial account once via Supabase Dashboard SQL Editor (or Table Editor):
     ```sql
     update public.profiles
        set role = 'admin'
      where email = 'admin@parish-email.example';
     ```
   - All subsequent Staff and Admin accounts can then be created or promoted directly inside the app at `/staff/users`.

---

## 4. Vercel Deployment & Cron Setup

1. **GitHub Auto-Deploy (Recommended):**
   - Import the GitHub repository (`main` branch as Production Branch).
   - Framework Preset: **Next.js** (Build Command: `npm run build`).
   - Add all Environment Variables from Section 2.

2. **Cron Job (`vercel.json`):**
   - `vercel.json` registers:
     ```json
     {
       "crons": [
         {
           "path": "/api/cron/expire-tickets",
           "schedule": "0 16 * * *"
         }
       ]
     }
     ```
   - Ensure `CRON_SECRET` is set in Vercel Production Environment Variables so scheduled invocations authenticate cleanly via `Authorization: Bearer <CRON_SECRET>`.

3. **HTTP Security Headers (`next.config.ts`):**
   - Production responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (allowing same-origin camera capture exclusively for `/staff/scanner`).

---

## 5. Post-Deployment Smoke Verification Checklist

Run these quick checks after every production deploy:

- [ ] `GET https://<domain>/api/health` returns `HTTP 200` with `{ "ok": true, "status": "healthy", "supabaseConfigured": true }`.
- [ ] Public routes load in Light and Dark mode without console errors: `/`, `/announcements`, `/schedules`.
- [ ] Sign Up / Login drawer renders hCaptcha cleanly and signs in / verifies OTP to `/home` or `/staff`.
- [ ] Parishioner portal (`/home`, `/services`, `/ticket`, `/profile`) loads across all 7 service workflows, `/staff` redirects non-staff users to `/home`, and `/profile` lists Active Devices with working remote sign-out.
- [ ] Public visitors on `parokonek.me` cannot see Walk-In links, while staff-locked tablets (`/walk-in`) and TV monitors (`/queue-display`) enforce `parokonek_kiosk_device` and `KIOSK_ALLOWED_HOSTS`.
- [ ] Signed-in Staff/Admin can view a submitted request document via short-lived signed URL (`/staff/requests/[id]`) and open `/staff/scanner` camera/manual ticket lookup over HTTPS.
- [ ] Header Notification Bell shows live unread counts/alerts for signed-in Parishioner & Staff/Admin sessions, and footer links open `https://www.facebook.com/NSDSParish`.
- [ ] Manual cron smoke check (with secret header):
  ```bash
  curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/expire-tickets
  ```
  returns `HTTP 200` with `{ "success": true, "expiredTickets": ..., "expiredRequests": ... }`.
