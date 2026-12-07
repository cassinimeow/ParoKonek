# ParoKonek — Capstone Defense Technical Reference

Quick architectural, security, and evaluation reference prepared for the **Polytechnic University of the Philippines – Manila** capstone oral defense.

---

## 1. Problem Addressed & Objectives Met

1. **Paper Logbook Bottleneck -> Digital Searchable Queue:** All 7 parish service workflows (6 certificate types + multi-slot Mass Intentions, online and walk-in) live in Supabase Postgres with human-friendly `PK-YYYY-NNNNN` references, filterable staff queues (`/staff/requests`), monthly reporting + CSV export (`/staff/reports`), and searchable audit logs (`/staff/audit-logs`).
2. **Incomplete Requirements -> Up-Front Document Upload:** Parishioners submit details and upload their valid government ID (`JPG`, `PNG`, `PDF`, max `5 MB`) up front. Staff can return incomplete submissions with explicit remarks so errors are resolved online before a physical trip.
3. **Chaotic Counter Claiming -> Scheduled Single-Use QR Passes:** Approved requests receive a claim date honoring open parish working days/closed holidays and a single-use QR pass valid for 7 working days.
4. **Inconsistent Parish Updates -> Account-Free Public Channel:** Announcements (`/`, `/announcements`) and live Mass/Office Schedules (`/schedules`) are publicly readable with zero login wall.

---

## 2. RA 10173 (Data Privacy Act) & Defense-in-Depth Architecture

| Security Control | Implementation in ParoKonek |
| --- | --- |
| **Zero-PII QR Codes** | QR images encode **only** a random cryptographic token (`PKT-XXXX-XXXX-XXXX`, 12 base-32 characters / 60 bits of entropy). Scanning without a Staff/Admin session reveals nothing; personal details remain behind authenticated RLS and `/api/tickets/validate`. |
| **Private Document Storage** | Government IDs are stored in a **private** Supabase Storage bucket (`request-documents`) keyed by `<user_id>/<request_id>/<file>` and served to owners/staff exclusively through short-lived signed URLs (`createSignedUrls`). |
| **Row Level Security Everywhere** | All 17 Postgres tables have RLS enabled (`rls_auto_enable` trigger active). Parishioners only read/write their own rows; Staff manage queue/tickets/announcements; Admins manage schedules/settings/reports/audit logs and Staff/Parishioner accounts; **Super Admins** (technical custodians) hold exclusive database-trigger and Server Action authority to assign/modify `admin` and `super_admin` roles. |
| **Hardened Postgres Helper Schema** | Internal `SECURITY DEFINER` role checks (`current_user_role`, `is_staff_or_admin`, `is_admin`, `is_super_admin`) live in an unexposed `private` schema with immutable `search_path = ''`, trigger functions have `EXECUTE` revoked from `anon`/`authenticated`, and MPIN lockout RPCs require `service_role`. |
| **4-Digit MPIN Brute-Force & Pepper Guard** | Because parishioners find 4-digit MPINs far easier than complex passwords, ParoKonek protects accounts via **hCaptcha**, weak/sequential MPIN rejection, server-only **HMAC-SHA256 `MPIN_PEPPER_SECRET` v2 derivation** (with transparent v1→v2 auto-migration), **5-failed-attempts / 15-minute account lockout** (`public.login_attempts`) + hashed IP rate limiting (`public.login_ip_attempts`), and automatic lockout security alert emails. |
| **Archive, Never Delete** | Database RLS includes **no `DELETE` policies** on operational records (`service_requests`, `announcements`, `audit_logs`), guaranteeing full institutional traceability. |
| **CSV & HTTP Hardening** | CSV exports sanitize leading `=`, `+`, `-`, `@`, tab, and CR characters (`escapeCsvCell`); post-auth redirects use `resolveSafeInternalPath()`; responses include `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and scoped `Permissions-Policy`. |

---

## 3. Database Constraints & Server-Enforced Business Rules

Business rules are enforced in **both** TypeScript (Zod + Next.js Server Actions) and PostgreSQL triggers/constraints so bypassing the UI cannot violate parish policy:

- **One Active Request Per Service Type:** Partial unique index `service_requests_one_active_per_type_idx` enforces at most 1 open (`pending`, `under_review`, `returned`, `approved`) request per `(user_id, service_type)`.
- **Valid State Machine Transitions:** Trigger `tr_service_request_status_audit` rejects illegal lifecycle jumps (e.g., skipping directly from `pending` to `completed`) and writes every transition to `audit_logs`.
- **Mass Intention Cutoff & Slot Cap:** `tr_before_insert_service_request` plus server-side Manila checks enforce `min_lead_days` (`>= 2` days) and active `mass_schedules.intention_capacity` (default `15`).
- **Single-Use Atomic Ticket Redemption:** `POST /api/tickets/validate` atomically updates `tickets.status` from `active` to `used` with optimistic filtering (`.eq("status", "active")`) to prevent double claiming under concurrent scans.
- **Philippine Timezone Consistency:** All scheduling, cutoff checks, cron expiry calculations, report month boundaries, and displayed dates normalize explicitly to `Asia/Manila` (`UTC+8`).

---

## 4. Scope Boundaries (v1 & v2)

- **Online Payments:** Intentionally excluded in v1 & v2; fees/stipends are settled in person at the parish counter and optionally logged upon QR claiming or Walk-In completion.
- **Expanded v2 Services:** Beyond Baptismal Certificates and Mass Intentions, v2 adds 1st Communion, Confirmation (Kumpil), Good Moral, Parish Permission Letter, Certificate of No Record, and 1–10 multi-slot Mass Intentions under one grouped QR pass.
- **SMS Notifications:** Out of scope; transactional updates deliver via email (`Resend`), real-time UI refreshes (`Supabase Realtime`), and role-aware in-app bell alerts (`public.notifications` with DB-trigger enforcement).
- **v2 Privacy & Security Additions:** Zero-PII `queue_display_entries` TV mirror (`W-001` only, zero names/phones/emails), staff-signed midnight-expiring `parokonek_kiosk_device` `HttpOnly` cookie + optional `KIOSK_ALLOWED_HOSTS` subdomain isolation, magic-byte validated `announcement-images`, `user_sessions` remote device revocation + `auth.sessions` termination (`revoke_user_auth_session`), and immutable `guard_notification_read_update` in-app alerts.

---

## 5. Development & QA Evidence Across Phases 1–15 + Post-Deployment Hardening (v1 + v2)

| Phase | Milestone Delivered |
| --- | --- |
| **1–2** | Next.js 15 + Supabase SSR foundation, schema/RLS/seed migrations, PUP maroon/gold tokens, landing page, hCaptcha + 4-digit MPIN slide-in auth |
| **3** | Baptismal Certificate & Mass Intention workflows, 5 MB document upload, `/home`, `/services`, `/ticket`, `/profile` |
| **4** | Staff review queue, batch signed previews, approve/return/decline state machine, claim scheduling calendar, audit trails |
| **5** | Single-use QR ticket pass + Realtime updates, camera/manual scanner, `/api/tickets/validate`, daily expiry cron, Resend transactional emails |
| **6** | Announcements composer, Admin schedules/office hours/closed dates/settings, staff role directory, monthly reports & formula-safe CSV export |
| **7** | Security & server-validation audit, 4-role Chrome DevTools UAT (`1280x800` & `375x812`, Light & Dark), WCAG AA keyboard/table/form accessibility fixes |
| **8** | Production Postgres & Next.js security hardening, `/api/health`, Vercel + Supabase deployment runbook, Parishioner & Staff/Admin counter manuals, live deploy |
| **9** | Blocking loader removal, fast-path JWT middleware & cached auth user, Forgot MPIN email OTP recovery, `+63` mobile lock, branded parish footer with social link |
| **10** | Custom interactive `<DatePickerField />`, `<PurposeSelectField />`, 150-char notes, 1–10 multi-slot Mass Intentions, Big 3 + 5 new certificate workflows |
| **11** | Composite/partial pagination indexes, 5-per-page pagination & filters across `/ticket`, `/staff/requests`, `/staff/users`, `/staff/scanner` (Manila month filter), and `/staff/audit-logs` |
| **12** | Optional announcement cover image upload (`announcement-images` bucket, magic-byte validation, preview/replace/remove cleanup) across composer & public feeds |
| **13** | Parish-Office-Only Walk-In Kiosk (`/walk-in`, zero upload, printable `W-001` slip), staff device locking + counter controls, and zero-PII TV monitor (`/queue-display`) |
| **14** | Active Device Sessions tracking & remote device sign-out on `/profile` (`user_sessions`, `revoke_user_auth_session`, middleware enforcement), real-time role-aware In-App Notifications (`public.notifications` + `<NotificationBell />`), official `NSDSParish` Facebook link, full v2 E2E UAT & documentation |
| **15 + Post-15** | Impeccable **"Liturgical Ledger"** UI refinement (`DESIGN.md`, `.impeccable/design.json`, self-hosted `next/font/local` fonts, WCAG AA light/dark tokens, `ActionBar`, circular dark-mode View Transition, `/staff/reports` print fix), `MPIN_PEPPER_SECRET` + IP rate-limiting security hardening, and `super_admin` Governance Separation |
