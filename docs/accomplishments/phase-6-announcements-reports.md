# Phase 6 Accomplishment Report — Announcements, Admin Settings & Reports (`phase-6-announcements-reports`)

> **Project:** ParoKonek — A Web-Based Parish Ticketing and Scheduling System for Parish Services with QR Code Ticket Claiming  
> **Partner Parish:** Nuestra Señora de Salvacion Parish  
> **Institution:** Polytechnic University of the Philippines – Manila  
> **Branch:** `phase-6-announcements-reports`  
> **Date Completed:** November 13, 2026

---

## 1. Summary

Phase 6 delivered **Parish Announcement Publishing, Administrator Schedules & Office Settings, Staff & User Role Management, Monthly Parish Reports with CSV Export, and End-to-End Live Configuration Wiring** on branch `phase-6-announcements-reports`. Parish staff and administrators can now compose, publish, and archive announcements directly into the public landing page and `/announcements` feed, while Parish Administrators manage active mass schedules, office hours, holiday closures, service acceptance rules, user roles, and monthly analytics with formula-safe CSV exports — all enforced on the server via PostgreSQL RLS policies and Zod validation.

---

## 2. Features & Tasks Completed (Checked Against Phase 6 Scope)

| Phase 6 Scope Item | Status | Details |
| :--- | :---: | :--- |
| **Role-Aware Staff & Admin Navigation & Slide-In Menu** | ✅ Completed | Kept the desktop header concise (`getHeaderPortalNavItems`: `Dashboard`, `Review Queue`, `QR Scanner`, `Announcements`), converted `PortalSidebar` into a smooth left slide-in drawer (`Parish Pages`, `Parishioner Portal` / `Staff Workspace`, `Administration`) opened from a far-left hamburger (`Menu`) button separated from the logo, retained horizontal mobile tabs in `ParishionerNav`, and added an `Administration Tools` shortcut bar on `/staff`. |
| **Announcement Composer & Manager (`/staff/announcements`)** | ✅ Completed | Built `AnnouncementsManager` allowing staff and admins to compose, edit, publish/unpublish, filter (`All`, `Published`, `Drafts`, `Archived`), keyword-search, and archive/restore announcements without hard-deletion. |
| **Admin Schedules & Office Settings (`/staff/schedules`)** | ✅ Completed | Built `SchedulesManager` behind an Admin role gate (`AdminRequiredNotice` for non-admin staff) covering `service_settings` (`is_accepting_requests`, `min_lead_days`, `processing_working_days`, `ticket_validity_working_days`, `default_capacity`), `mass_schedules` add/edit/pause-activate, weekly `office_hours` (with break window validation), and `closed_dates`. |
| **Admin Staff & Role Management (`/staff/users`)** | ✅ Completed | Built `UsersManager` for admins to search/filter accounts, update `profiles.role` (`parishioner`, `staff`, `admin`) with self-demotion and last-admin guards, and provision staff/admin accounts directly via `createAdminClient()` when `SUPABASE_SERVICE_ROLE_KEY` is configured. |
| **Monthly Parish Reports & CSV Export (`/staff/reports`, `GET /api/staff/reports/export`)** | ✅ Completed | Built `ReportsDashboard` with Manila-time reporting period and service filters, KPI summary cards, CSS bar breakdowns by status lifecycle and intention type (`thanksgiving`, `healing`, `departed_souls`, `special_intention`), claim-desk stipend sums (`amount_received`), 6-month trend table, print summary, and RFC 4180 UTF-8 BOM CSV export neutralizing formula prefixes (`=`, `+`, `-`, `@`, tab, CR). |
| **Live Public Schedules & Service Intake Enforcement** | ✅ Completed | Updated `/schedules` to read live `mass_schedules`, `office_hours`, and upcoming `closed_dates` via `fetchPublicParishScheduleData()`, and enforced `service_settings.is_accepting_requests` and `min_lead_days` on `/services`, `/services/baptismal`, `/services/mass-intention`, and `lib/actions/requests.ts`. |

---

## 3. Files and Modules Added or Changed

| File / Module | Purpose |
| :--- | :--- |
| `lib/validations/admin.ts` | Shared Zod schemas (`announcementInputSchema`, `announcementUpdateSchema`, `massScheduleInputSchema`, `massScheduleUpdateSchema`, `officeHoursBatchSchema`, `closedDateInputSchema`, `closedDateUpdateSchema`, `serviceSettingInputSchema`, `updateUserRoleSchema`, `createStaffAccountSchema`) and time/month helpers. |
| `lib/actions/admin.ts` | Server actions for announcements, mass schedules, office hours, closed dates, service settings, user roles, and optional staff provisioning with role enforcement and best-effort `audit_logs` entries. |
| `lib/utils/reports.ts` | Manila timezone month filtering (`getManilaCurrentMonthKey`, `buildRecentMonthOptions`), summary aggregation (`buildMonthlyReportSummary`), and formula-safe BOM CSV builder (`generateRequestsCsv`). |
| `lib/supabase/parish-data.ts` | Server queries `fetchPublicParishScheduleData()` and `fetchServiceSettingsMap()`. |
| `components/portal/portal-nav-items.ts`, `components/portal/portal-sidebar.tsx`, `components/portal/portal-frame.tsx`, `components/public-header.tsx`, `app/staff/page.tsx` | Exposed Phase 6 Staff & Admin routes across sidebar, mobile nav, and `/staff` dashboard shortcuts while preserving concise desktop topbar links. |
| `components/staff/admin-required-notice.tsx` | Reusable friendly `Administrator Access Required` banner shared across Admin-only pages. |
| `components/staff/announcements-manager.tsx`, `app/staff/announcements/page.tsx`, `app/staff/announcements/loading.tsx` | Staff & Admin parish announcement composer, live publish toggle, and archive/restore workspace. |
| `components/staff/schedules-manager.tsx`, `app/staff/schedules/page.tsx`, `app/staff/schedules/loading.tsx` | Admin-only tabbed manager for service settings, mass schedules, weekly office hours, and closed dates. |
| `components/staff/users-manager.tsx`, `app/staff/users/page.tsx`, `app/staff/users/loading.tsx` | Admin-only user directory, role assignment editor, and optional direct staff account creator. |
| `components/staff/reports-dashboard.tsx`, `app/staff/reports/page.tsx`, `app/staff/reports/loading.tsx`, `app/api/staff/reports/export/route.ts` | Admin-only monthly statistics dashboard, 6-month trend table, print summary, and downloadable CSV route handler. |
| `app/schedules/page.tsx` | Switched from static constants to live `mass_schedules`, `office_hours`, and upcoming `closed_dates` (with clean static fallback if empty). |
| `app/services/page.tsx`, `app/services/baptismal/page.tsx`, `app/services/mass-intention/page.tsx`, `components/services/mass-intention-form.tsx`, `lib/actions/requests.ts` | Enforced live `is_accepting_requests`, `processing_working_days`, and Manila-timezone `min_lead_days` across service intake UI and server submission actions. |
| `next.config.ts`, `components/services/baptismal-form.tsx`, `components/ticket/request-actions.tsx` | Configured `experimental.serverActions.bodySizeLimit: "6mb"` for 5 MB ID/document uploads and added resilient client `try/catch` upload error feedback. |
| `CHANGELOG.md` | Documented all Phase 6 additions, live-wiring updates, and upload limit fix. |

---

## 4. Database Changes

- **No new SQL migrations were required in Phase 6.** All operations reuse the Phase 1/Phase 2 schema, triggers (`protect_profile_privileged_fields`, `before_insert_service_request`), and existing RLS policies on `announcements`, `mass_schedules`, `office_hours`, `closed_dates`, `service_settings`, `profiles`, `service_requests`, and `tickets`.
- Consistent with RA 10173 and ParoKonek's archive-only rule (`AGENTS.md`), announcements use `archived_at` soft-archiving and mass schedules toggle `is_active` instead of hard deletion.

---

## 5. Testing Done

1. **TypeScript Verification (`tsc --noEmit`):**
   - Ran `npm run typecheck`: **Passed (exit code `0`, 0 errors)**.
2. **ESLint Verification (`eslint`):**
   - Ran `npm run lint`: **Passed (exit code `0`, 0 errors/warnings)**.
3. **Design Token Compliance Check:**
   - Scanned all new and edited Phase 6 `.tsx` files for hard-coded hex colors (`#[0-9a-fA-F]{3,8}`): **0 matches** (semantic Tailwind/CSS theme tokens used throughout light and dark modes).

---

## 6. Screenshots

Live production captures verified on `https://parokonek.vercel.app` (email & mobile redacted on User Directory per RA 10173):

| Screen | Capture |
| --- | --- |
| **Public Schedules & Contact (`/schedules`)** | ![Public Mass Schedules](../screenshots/15-schedules-public.png) |
| **Administrator Portal Overview (`/staff`)** | ![Admin Portal Overview](../screenshots/09-staff-dashboard-admin.png) |
| **Staff Announcements Manager (`/staff/announcements`)** | ![Announcements Composer](../screenshots/16-staff-announcements.png) |
| **Admin Schedules & Service Rules (`/staff/schedules`)** | ![Schedules & Settings Manager](../screenshots/17-staff-schedules.png) |
| **Monthly Analytics & CSV Export (`/staff/reports`)** | ![Reports & Analytics](../screenshots/18-staff-reports.png) |
| **Staff & User Directory (`/staff/users`)** | ![Staff & User Directory](../screenshots/19-staff-users.png) |

---

## 7. Issues and Deviations

- **No New Charting Dependencies Added:** Per `AGENTS.md` (fixed tech stack rule), `/staff/reports` visualizes status splits, Baptismal vs. Mass Intention shares, and 6-month volume trends using accessible Tailwind progress bars and summary tables rather than adding a third-party charting dependency.
- **Optional `SUPABASE_SERVICE_ROLE_KEY` Graceful Degradation:** For any local environment where `SUPABASE_SERVICE_ROLE_KEY` is omitted from `.env.local`, direct staff account creation on `/staff/users`, hard-removing `closed_dates` rows (RLS allows update/insert for admins without a delete policy), and supplementary admin action logging into `audit_logs` via `createAdminClient()` degrade gracefully with clear inline guidance: staff can sign up normally and be promoted by an Admin with one click via RLS-authorized `profiles` updates, and closed dates can be edited directly. When `SUPABASE_SERVICE_ROLE_KEY` is set, all three features activate automatically.

---

## 8. Next Steps (`phase-7-testing-uat`)

After live browser testing of Phase 6 routes and merging `phase-6-announcements-reports` into `main`, Phase 7 will branch into `phase-7-testing-uat` to perform:
1. End-to-end (E2E) role walkthroughs (Parishioner, Staff, Admin) across light and dark modes and mobile/desktop breakpoints.
2. UAT validation with target stakeholders and resolution of any edge-case findings or visual polish items.
