# ParoKonek — Production Deployment & Operations Guide

> **Partner Parish:** Nuestra Señora de Salvacion Parish  
> **Hosting:** Vercel (Next.js 15 App Router) · **Database / Auth / Storage:** Supabase (`ap-southeast-1`)

This runbook documents everything needed to deploy, configure, verify, and operate **ParoKonek** in production.

---

## 1. Architecture Overview

| Component | Service | Purpose |
| --- | --- | --- |
| **Web App & API Routes** | Vercel (Next.js 15) | Server Components, Server Actions, `/api/tickets/validate`, `/api/staff/reports/export`, `/api/cron/expire-tickets`, `/api/health` |
| **Database, Auth & Storage** | Supabase (`Postgres 17`) | 11 RLS-protected tables, `private` RLS helper schema, Auth email verification + OTP, private `request-documents` bucket |
| **Bot Protection** | hCaptcha | Embedded in Sign Up and Login forms; verified natively by Supabase Auth |
| **Transactional Email** | Resend | Status updates on request submission, approval (with QR code), return, decline, and completion |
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

---

## 3. Supabase Production Checklist

1. **Apply Database Migrations:**
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npm run db:push
   ```
   Confirm all 6 migrations are present on remote:
   - `20261112000001_initial_schema.sql`
   - `20261112000002_rls_and_storage.sql`
   - `20261112000003_seed_parish_data.sql`
   - `20261113000004_mpin_login_attempts.sql`
   - `20261114000005_security_and_rls_hardening.sql`
   - `20261114134754_enable_realtime_publications.sql`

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
- [ ] Parishioner portal (`/home`, `/services/baptismal`, `/services/mass-intention`, `/ticket`, `/profile`) loads, and `/staff` redirects non-staff users to `/home`.
- [ ] Signed-in Staff/Admin can view a submitted request document via short-lived signed URL (`/staff/requests/[id]`) and open `/staff/scanner` camera/manual ticket lookup over HTTPS.
- [ ] Manual cron smoke check (with secret header):
  ```bash
  curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/expire-tickets
  ```
  returns `HTTP 200` with `{ "success": true, "expiredTickets": ..., "expiredRequests": ... }`.
