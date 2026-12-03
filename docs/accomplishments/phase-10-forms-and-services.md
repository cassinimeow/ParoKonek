# Phase 10 Accomplishment Report — Interactive Forms, Multiple Mass Intentions & Expanded Parish Services (`phase-10-forms-and-services`)

**Date:** 2026-12-03  
**Branch:** `phase-10-forms-and-services`  
**Partner Parish:** Nuestra Señora de Salvacion Parish (PUP Manila Capstone Project)

---

## 1. Summary

Phase 10 delivers the full set of **form usability upgrades, grouped multi-intention scheduling, and expanded parish certificate services** requested by Prof. Apsay and the Parish Office during post-deployment interviews.

Parishioners no longer need to manually type dates or free-text purposes on certificate requests: every form now uses an accessible zero-dependency **Calendar Picker** (`<DatePickerField />`) and a **Purpose of Request dropdown** with an automatic `"Other (Please specify)"` field. Mass Intention submissions now enforce a **150-character notes limit with a live `0/150` counter** and allow parishioners to bundle **up to 10 individually scheduled Mass intentions** (each with its own date, active Mass time slot, names, and notes) into a single `PK-YYYY-XXXXX` reference number and single-use QR claim ticket. Finally, the `/services` hub now organizes all **7 parish services** into the **Big 3 Featured Services** (`Baptismal Certificate`, `Mass Intention`, `1st Communion Certificate`) and **Other Services** (`Confirmation / Kumpil`, `Good Moral`, `Parish Permission Letter`, `Certificate of No Record`), complete with **All / Certificate Requests / Service Requests** filtering and full end-to-end Staff, Admin, QR Scanner, Realtime, and CSV Reports support.

---

## 2. Features / Tasks Completed

- **Interactive Calendar Picker on All Forms (Prof. Apsay):**
  - Built zero-dependency `<DatePickerField />` (`components/date-picker-field.tsx`) with Year/Month jump selectors, keyboard `Escape` dismissal with focus restoration, exact date grids, an optional **"Month / Year Only"** mode for historical sacrament dates (Baptism, 1st Communion, Confirmation), and schedule-aware blocking for lead-day cutoffs, parish `closed_dates`, and active Mass weekdays.
- **Purpose of Request Dropdown with "Other" Specify (Prof. Apsay):**
  - Built `<PurposeSelectField />` (`components/purpose-select-field.tsx`) populated with 7 common parish certificate purposes (`School / Enrollment Requirement`, `Employment`, `Marriage / Pre-Cana`, `Confirmation (Kumpil)`, `First Communion`, `Government ID / Passport / Travel`, `Personal / Family Record`) plus `"Other (Please specify)"`, which reveals and focuses a custom purpose text field.
- **150-Character Limit on Mass Intention Additional Notes (Prof. Apsay):**
  - Enforced across client UI (`maxLength={150}` + live `0/150` counter with color feedback near capacity), shared Zod schemas (`massIntentionItemSchema`), and PostgreSQL table check constraint (`char_length(additional_notes) <= 150`).
- **Grouped Multiple Mass Intentions with Per-Entry Schedules (Parish Office):**
  - Upgraded `MassIntentionForm` with `useFieldArray` allowing **1–10 Mass intentions** per submission, where each card selects its own Intention Type, Names, Calendar Date, weekday-filtered Mass Schedule slot, and 150-char Notes.
  - Backed by `public.mass_intention_items` so each `(mass_schedule_id, mass_date)` enforces capacity independently on the database server while issuing one grouped reference number & QR ticket (with automatic rollback if any entry hits slot capacity).
- **Big 3 + 5 New Parish Certificate Services & Category Filter (Parish Office):**
  - Added 5 new certificate forms via shared `<CertificateRequestForm />` and dynamic route `app/services/[slug]/page.tsx`: **1st Communion Certificate**, **Confirmation (Kumpil) Certificate**, **Certificate of Good Moral**, **Parish Permission Letter**, and **Certificate of No Record (Baptism / 1st Communion)** alongside the upgraded **Baptismal Certificate**.
  - Reorganized `/services` (`ServicesHubClient`) into **Featured Parish Services (Big 3)** and **Other Services** with **All Services**, **Certificate Requests**, and **Service Requests** filter pills, and updated the public landing page (`app/page.tsx`) to showcase the Big 3 in a 3-column grid plus a summary bar of the 4 additional online certificates.
- **Returned Mass Intention Resubmission Without Document Upload & Reversible Document Review Lock (Post-Review Polish):**
  - Added `<ResubmitMassIntentionForm />` (`components/ticket/resubmit-mass-intention-form.tsx`) and `resubmitReturnedMassIntentionAction()` (`lib/actions/requests.ts`) so returned Mass Intention requests open an inline multi-entry intention/schedule editor instead of requiring a document upload (while blocking `resubmitReturnedDocumentAction()` for Mass Intentions and tailoring returned Resend emails & staff Return presets).
  - Added `getDocumentApprovalBlockReason()` (`lib/utils/requests-display.ts`) and server-side checks in `submitStaffDecisionAction()` so rejecting the latest uploaded document disables and grays out the **Approve** tab (auto-switching to **Return**/**Decline**), kept **Accept Document**, **Reject Document**, and **Reset to Pending** fully reversible on `<DocumentReviewCard />`, and enforced a **300-character limit with accessible outside `0/300` counters** across Staff Remarks and Document Note inputs (`lib/validations/staff.ts`, DB `NOT VALID` length check constraints).
- **End-to-End Staff, Admin, Ticket, Scanner, Realtime & Reports Parity:**
  - Updated `/home`, `/ticket`, `/staff`, `/staff/requests`, `/staff/requests/[id]`, `/staff/scanner`, `/staff/schedules`, `/staff/reports`, `/api/staff/reports/export`, `lib/actions/staff.ts`, and `lib/realtime/route-subscriptions.ts` so all 7 service types and multi-intention entries display, filter, approve (using `<DatePickerField />` on Staff Review Scheduled Claim Date and Admin Closed Dates), scan, sync in realtime, and export cleanly without breaking any legacy v1 records.

---

## 3. Files and Modules Added or Changed

### Added
- `supabase/migrations/20261202000001_add_v2_service_types.sql` — Adds 5 new certificate enum values to `public.service_type` in an isolated transaction.
- `supabase/migrations/20261202000002_v2_services_and_multi_intentions.sql` — Extends `service_settings`, updates `service_requests_mass_fields_check`, creates RLS-protected `public.mass_intention_items` with Manila-TZ capacity triggers, and adds it to `supabase_realtime`.
- `components/date-picker-field.tsx` — Zero-dependency accessible calendar popover with exact date, Year/Month jump, approximate Month/Year mode, and closed-date/weekday blocking.
- `components/purpose-select-field.tsx` — Shared Purpose of Request preset dropdown with auto-focused `"Other (Please specify)"` input.
- `components/services/certificate-request-form.tsx` — Unified certificate request form supporting all 6 parish certificates with strict Zod validation and private ID upload.
- `components/services/services-hub-client.tsx` — Interactive `/services` hub with category filter pills, Big 3 Featured grid, and Other Services section.
- `app/services/[slug]/page.tsx` — Dynamic Server Component route for `first-communion`, `confirmation`, `good-moral`, `permission`, and `no-record` certificates with intake/active-request guards.
- `components/ticket/resubmit-mass-intention-form.tsx` — Inline returned Mass Intention editor allowing corrections and schedule changes without any document upload.
- `docs/accomplishments/phase-10-forms-and-services.md` — Phase 10 accomplishment report for capstone documentation.
- `docs/screenshots/phase-10/*.png` — Verified Light & Dark desktop screenshots of the new Phase 10 flows.

### Modified
- `types/database.ts` — Expanded `ServiceType` union, `ServiceCategory`, updated `service_settings`, and added `mass_intention_items` table typings.
- `lib/constants/parish.ts` — Added `ALL_PARISH_SERVICES` (7 services), `FEATURED_PARISH_SERVICES` (Big 3), `OTHER_PARISH_SERVICES`, `PURPOSE_PRESET_OPTIONS`, and slug/type lookup helpers.
- `lib/utils/requests-display.ts` — Generalized `formatServiceTypeLabel()`, added `getServiceCategory()`, `isCertificateServiceType()`, `readMassIntentionEntries()`, `readCertificateSubjectName()`, and `getCertificateDetailPairs()`.
- `lib/validations/requests.ts` — Added Zod schemas for all 5 new certificates, `MAX_MASS_INTENTION_NOTES_CHARS = 150`, `MAX_MASS_INTENTION_ITEMS = 10`, and `massIntentionBatchSchema`.
- `lib/actions/requests.ts` — Added unified `submitCertificateRequestAction()`, kept `submitBaptismalRequestAction()` delegating to it, upgraded `submitMassIntentionAction()` for multi-intention batches with closed-date checks and failure rollback, added `resubmitReturnedMassIntentionAction()`, and guarded `resubmitReturnedDocumentAction()` against Mass Intentions.
- `components/staff/document-review-card.tsx`, `components/staff/review-decision-form.tsx`, `lib/actions/staff.ts`, `lib/validations/staff.ts`, `lib/email/templates.ts`, `lib/email/resend.ts` — Added reversible Accept/Reject/Reset document controls, grayed-out `Approve` lock when rejected, 300-character limits + outside accessible counters on Staff Remarks and Document Note fields, service-aware Return templates/emails, and server-side document rejection enforcement.
- `components/services/baptismal-form.tsx` — Delegated cleanly to `<CertificateRequestForm serviceType="baptismal_cert" />`.
- `components/services/mass-intention-form.tsx` & `app/services/mass-intention/page.tsx` — Upgraded to multi-intention `useFieldArray` cards with per-entry `<DatePickerField />`, closed-date passing, per-date schedules, and live `0/150` notes counter.
- `app/services/page.tsx` & `app/page.tsx` — Wired all 7 services, Big 3 featured layout, and Other Services display.
- `lib/realtime/route-subscriptions.ts` — Added `mass_intention_items` subscriptions on `/ticket`, `/staff`, `/staff/requests`, and `/staff/requests/[id]` and generalized `/services/[slug]` subscriptions.
- `lib/validations/admin.ts`, `lib/actions/staff.ts`, `app/staff/schedules/page.tsx`, `components/staff/schedules-manager.tsx`, `components/staff/review-decision-form.tsx` — Enabled all 7 service types in Admin service settings and Staff claim-date processing rules.
- `app/home/page.tsx`, `app/ticket/page.tsx`, `app/staff/page.tsx`, `app/staff/requests/page.tsx`, `app/staff/requests/[id]/page.tsx`, `components/staff/queue-filters.tsx`, `components/staff/staff-request-queue.tsx`, `components/staff/qr-scanner-panel.tsx` — Updated display summaries, filters, and detail views for all 6 certificates and grouped multi-intentions.
- `lib/utils/reports.ts`, `components/staff/reports-dashboard.tsx`, `app/api/staff/reports/export/route.ts` — Expanded monthly reporting, category breakdown, and CSV export across all 7 service types and multi-intention entries.
- `CHANGELOG.md` — Logged Phase 10 additions and updates.

---

## 4. Database Changes

Two backward-compatible SQL migrations were created in `supabase/migrations/` (pending `npm run db:push` confirmation before pushing to remote Supabase):

1. **`20261202000001_add_v2_service_types.sql`**
   - Runs `ALTER TYPE public.service_type ADD VALUE IF NOT EXISTS` for `'first_communion_cert'`, `'confirmation_cert'`, `'good_moral_cert'`, `'permission_cert'`, and `'no_record_cert'` in its own migration so PostgreSQL commits the enum literals before Migration 08 references them.
2. **`20261202000002_v2_services_and_multi_intentions.sql`**
   - Adds `service_category` (`'certificate' | 'service'`) and `sort_order` to `public.service_settings` and seeds all 7 parish services.
   - Updates `service_requests_mass_fields_check` to permit all non-`mass_intention` certificate types without Mass fields.
   - Creates `public.mass_intention_items` (`request_id`, `sort_index` `0..9`, `intention_type`, `intention_names`, `mass_date`, `mass_schedule_id`, `additional_notes <= 150 chars`, `archived_at`) with partial covering indexes (`mass_intention_items_request_id_idx`, `mass_intention_items_slot_idx`), hardened RLS policies (`mass_intention_items_select_owner_or_staff`, `mass_intention_items_insert_owner`, unified `mass_intention_items_update_owner_or_staff` allowing archive-safe owner edits while `returned`), Manila-timezone insert/update capacity triggers (`before_insert_service_request`, `before_insert_mass_intention_item`, `before_update_mass_intention_item`) that avoid double-counting between child rows and legacy single-row v1 requests, revoked client RPC execute permissions, and `supabase_realtime` publication membership.

---

## 5. Testing Done

All checks were run against the compiled Next.js `15.5.29` Turbopack production bundle (`npm.cmd run build` → exit `0`, compiled in `11.7s`):

- **TypeScript, Lint & Token Audit:** `npm.cmd run typecheck` (`tsc --noEmit`) exited `0`; `npm.cmd run lint` (`eslint`) exited `0` (`0` errors, `0` warnings); static regex scan for hard-coded `#hex` colors and `any` types across all new/modified Phase 10 files returned `0` matches; `package.json` confirmed zero new dependencies added.
- **Unit & Server Action Verification (`verify-phase-10.mjs`):**
  - Verified all 7 Zod schemas (`baptismal`, `first_communion`, `confirmation`, `good_moral`, `permission`, `no_record`, `massIntentionBatch`), confirming 150-char notes pass while 151-char notes fail, and 1–10 batch items pass while 0 or 11 fail.
  - Verified `getCertificateDetailPairs` across all 6 certificate types and `readMassIntentionEntries` across both v2 grouped arrays and v1 flat payloads.
  - Verified `buildMonthlyReportSummary` and `generateRequestsCsv` accurately tally all 6 certificate types and multi-intention categories.
  - Verified `submitMassIntentionAction` inserts 1 parent `service_requests` + `N` `mass_intention_items` rows and automatically rolls back the parent request to `cancelled` if a child item fails on slot capacity; verified `getDocumentApprovalBlockReason` and `submitStaffDecisionAction` block approval when rejected and unblock on reversal; and verified `resubmitReturnedDocumentAction` rejects Mass Intentions while `resubmitReturnedMassIntentionAction` archives prior items and rolls back on failure.
- **Headless Chrome E2E Verification (`next start` + local mock Supabase):**
  - Verified `/services` displays all 7 services grouped into Featured (Big 3) and Other Services, and filters cleanly to 6 (`Certificate Requests`) and 1 (`Service Requests`) with `0px` horizontal overflow.
  - Verified `<DatePickerField />` opens, switches between Exact Date and Month/Year Only modes, and `<PurposeSelectField />` reveals `#purpose-other` when `"Other (Please specify)"` is selected across certificate routes; verified active-request blocking on `/services/permission`.
  - Verified `/services/mass-intention` enforces `maxLength=150` + live `0/150` counter, dynamically adds a second intention card with its own Mass slot, submits 1 grouped request + 2 `mass_intention_items` rows, and renders both scheduled entries on `/ticket`.
  - Verified returned Mass Intention requests on `/ticket` render `<ResubmitMassIntentionForm />` with zero file upload inputs and transition to `Under Review` on save, while returned certificates continue showing `<ResubmitDocumentForm />`.
  - Verified `/staff/requests/[id]` disables and grays out **Approve** when **Reject Document** is clicked (auto-switching to **Return**) and unlocks **Approve** immediately when reversed via **Accept Document** or **Reset to Pending**.
  - Verified `/staff/requests` filters all 7 services and `/staff/requests/[id]` renders both grouped Mass intentions and new Parish Permission Letter fields cleanly in Dark Mode with zero uncaught console exceptions.
- **Zero-Regression Suites:** Re-ran `verify-phase-9.mjs`, `verify-staff-nav-scoping.mjs`, and `verify-resilient-refresh.mjs` — all passed 100%.

---

## 6. Screenshots

| `/services` Hub — Big 3, Other Services & Filters (Light) | 1st Communion Form — Calendar Picker & "Other" Purpose (Light) |
| --- | --- |
| ![Services Hub Light](../screenshots/phase-10/01-services-hub-light.png) | ![Certificate Calendar & Purpose Light](../screenshots/phase-10/02-certificate-calendar-purpose-light.png) |

| Multiple Mass Intentions & `0/150` Counter (Light) | Staff Review Detail — Grouped Multi-Intention (Dark Mode) |
| --- | --- |
| ![Multi Mass Intention Light](../screenshots/phase-10/03-multi-mass-intention-light.png) | ![Staff Multi Intention Dark](../screenshots/phase-10/04-staff-multi-intention-dark.png) |

| Returned Mass Intention Inline Editor Without Upload (Light) | Document Rejected Grayed-Out Approve & Reversible Controls (Light) |
| --- | --- |
| ![Returned Mass Intention Edit Light](../screenshots/phase-10/05-returned-mass-intention-edit-light.png) | ![Document Reject Locks Approve Light](../screenshots/phase-10/06-staff-doc-reject-locks-approve-light.png) |

---

## 7. Issues and Deviations

- **Migrations Pending Remote Push:** Per local-first testing workflow, migrations `20261202000001` and `20261202000002` are saved in `supabase/migrations/` and verified against mock Supabase, and are awaiting user confirmation before running `npm run db:push` against the live Supabase project (`yghomvdrthqoelfuihib`).
- **Uncommitted Working Tree:** Per user instruction to review and polish everything on `localhost` before committing or pushing, both Phase 9 and Phase 10 edits remain uncommitted in the local working tree on branch `phase-10-forms-and-services`.
- **Zero New Dependencies:** Implemented `<DatePickerField />` cleanly with native React + Intl date helpers (`0` packages added to `package.json`), keeping bundle size compact and adhering to `AGENTS.md` §2.

---

## 8. Next Steps

**Phase 11 (`phase-11-pagination-and-history`)** will build on Phases 9–10 to deliver:
- Reusable `<PaginationControls />` enforcing a **max-5-items-per-page** cap across `/ticket` (Request History with status/service filters), `/staff/requests` (Review Queue), `/staff/users` (Staff & User Directory), and `/staff/scanner` (Recently Claimed Tickets with search + **Month filter**).
