# Phase 3 Accomplishment Report — Service Requests & Parishioner Portal (`phase-3-service-requests`)

> **Project:** ParoKonek — A Web-Based Parish Ticketing and Scheduling System for Parish Services with QR Code Ticket Claiming  
> **Partner Parish:** Nuestra Señora de Salvacion Parish  
> **Institution:** Polytechnic University of the Philippines – Manila  
> **Branch:** `phase-3-service-requests`  
> **Date Completed:** November 13, 2026

---

## 1. Summary

Phase 3 delivered the complete **Parishioner Portal** and **Service Request** workflows on branch `phase-3-service-requests`. Signed-in parishioners can now navigate seamlessly across the four core portal pages (`/home` labeled **Dashboard**, `/services`, `/ticket`, and `/profile`), check parish Mass Schedules, Office Hours, and Contact Details on `/schedules` with context-aware Back navigation (`?from=dashboard` returning to Dashboard or Home depending on origin), view route-specific loading spinners (`PageLoader`), submit **Baptismal Certificate requests** with private **Supabase Storage** document uploads (`request-documents` bucket), submit **Mass Intentions** against live parish mass schedules with the 2-day advance cutoff, track their request status timeline, cancel *Pending* requests, re-upload documents when *Returned*, update their profile details, and change their 4-digit MPIN via email OTP verification.

---

## 2. Features & Tasks Completed (Checked Against Phase 3 Scope)

| Phase 3 Scope Item | Status | Details |
| :--- | :---: | :--- |
| **Four Main Parishioner Pages & Adaptive Navigation** | ✅ Completed | Built `/home` (**Dashboard**), `/services`, `/ticket`, `/profile`, and `/schedules` with portal links (`Dashboard`, `Services`, `My Ticket`, `Profile`) integrated into `PublicHeader` on desktop (`ParishionerNav` on mobile), a collapsible left `PortalSidebar` (`Home`, `Announcements`, `Schedules`) inside portal views (restoring them to the top bar on public pages), context-aware `?from=dashboard` Back navigation, page-specific `PageLoader` spinners, and empty/error handling. |
| **Baptismal Certificate Request Form (`/services/baptismal`)** | ✅ Completed | Captures baptized person's name, approximate baptism date, parents' names, purpose, and 1 valid government ID (JPG/PNG/PDF, max 5 MB). |
| **Mass Intention Form (`/services/mass-intention`)** | ✅ Completed | Captures intention type, names, preferred mass date (minimum 2 days ahead), and filters active `mass_schedules` by day of week. |
| **Private Document Upload (`request-documents`)** | ✅ Completed | Uploads files to `<user_id>/<request_id>/<timestamp>-<filename>` in the private Supabase Storage bucket and records metadata in `request_documents`. |
| **Status Tracking, Cancel & Re-upload (`/ticket`)** | ✅ Completed | Displays 4-step status timeline, staff remarks, cancel button for `pending` requests, document re-upload form for `returned` requests, and request history. |
| **Profile Management & MPIN Change (`/profile`)** | ✅ Completed | Allows parishioners to update Full Name and optional Mobile Number, change their 4-digit MPIN after verifying a 6–8 digit email OTP, switch Light/Dark theme, and sign out. |

---

## 3. Files and Modules Added or Changed

| File / Module | Purpose |
| :--- | :--- |
| `lib/validations/requests.ts` | Shared Zod schemas (`baptismalRequestSchema`, `massIntentionSchema`, `profileUpdateSchema`, `changeMpinSchema`) and `validateDocumentFile` helper (JPG/PNG/PDF, max 5 MB). |
| `lib/actions/requests.ts` | Server Actions (`submitBaptismalRequestAction`, `submitMassIntentionAction`, `cancelPendingRequestAction`, `resubmitReturnedDocumentAction`, `updateProfileAction`, `requestMpinChangeOtpAction`, `confirmMpinChangeAction`). |
| `components/parishioner-nav.tsx`, `components/portal/portal-nav-items.ts`, `components/portal/portal-frame.tsx`, `components/portal/portal-shell.tsx` & `components/portal/portal-sidebar.tsx` | Shared portal navigation constants, mobile-only `ParishionerNav` strip, and `PortalShell`/`PortalFrame` coordinator with a collapsible left `PortalSidebar` (`Home`, `Announcements`, `Schedules`) persisted via `localStorage`. |
| `app/schedules/page.tsx`, `app/announcements/page.tsx`, `app/home/page.tsx` & `components/public-header.tsx` | Dedicated `/schedules` page for Mass Schedules, Office Hours, and Contact Details, plus `?from=dashboard` context-aware Back navigation returning portal users to Dashboard (`/home` or `/staff`) and public visitors to Home (`/`). |
| `components/page-loader.tsx` & `app/**/loading.tsx` | Shared centered `Loader2` spinner component displaying page-specific `"Loading <Page Name>..."` text across 10 route loading files (`/`, `/announcements`, `/schedules`, `/home`, `/services`, `/services/baptismal`, `/services/mass-intention`, `/ticket`, `/profile`, `/staff`). |
| `app/home/page.tsx` | Parishioner home dashboard with active request cards, empty state, and latest announcements. |
| `app/services/page.tsx` | Service selector enforcing at most 1 active request per service type. |
| `components/services/baptismal-form.tsx` & `app/services/baptismal/page.tsx` | Baptismal Certificate request form with private document upload. |
| `components/services/mass-intention-form.tsx` & `app/services/mass-intention/page.tsx` | Mass Intention form with 2-day cutoff and day-of-week schedule filtering. |
| `components/ticket/request-actions.tsx` & `app/ticket/page.tsx` | Active request status timeline, `Pending` cancellation, `Returned` document re-upload, and request history. |
| `components/profile/profile-form.tsx`, `components/profile/change-mpin-form.tsx`, `lib/utils/mpin.ts`, `lib/actions/auth.ts`, `lib/validations/requests.ts`, `lib/actions/requests.ts` & `app/profile/page.tsx` | Profile editor, theme preference toggle, Sign Out, and 4-digit MPIN change protected by 6–8 digit email OTP verification (`requestMpinChangeOtpAction`, `confirmMpinChangeAction`). |
| `CHANGELOG.md` | Recorded Phase 3 deliverables. |

---

## 4. Database Changes

- **No new SQL migrations were required in Phase 3.** All business rules (one active request per service type, 2-day mass intention lead time, 15-intention capacity cap, `PK-YYYY-NNNNN` reference generation, RLS policies, and `request-documents` private storage) were already deployed in Phase 1 and are now exercised by the application.

---

## 5. Testing Done

1. **TypeScript & ESLint Verification:**
   - `npm run typecheck` (`tsc --noEmit`): **Passed (0 errors)**
   - `npm run lint` (`eslint`): **Passed (0 errors)**

---

## 6. Screenshots

Live production captures verified on `https://parokonek.vercel.app` (personal email & mobile redacted per RA 10173):

| Screen | Capture |
| --- | --- |
| **Parishioner Home Dashboard (`/home`)** | ![Parishioner Home Dashboard](../screenshots/04-parishioner-home.png) |
| **Parish Services Hub (`/services`)** | ![Parish Services Hub](../screenshots/05-services-hub.png) |
| **Baptismal Certificate Form (`/services/baptismal`)** | ![Baptismal Certificate Request Form](../screenshots/06-baptismal-form.png) |
| **Mass Intention Form (`/services/mass-intention`)** | ![Mass Intention Submission Form](../screenshots/07-mass-intention-form.png) |
| **Profile & MPIN Settings (`/profile`)** | ![Profile Settings](../screenshots/08-profile.png) |

---

## 7. Next Steps (Phase 4 — `phase-4-staff-review`)

Phase 4 will branch into `phase-4-staff-review` to build the **Staff & Admin Portal**:
1. `/staff` dashboard with queue counts and today's scheduled claims.
2. `/staff/requests` review queue with signed-URL document viewer and **Approve / Return / Decline** actions with remarks.
3. Claim date scheduling respecting parish office hours and closed dates, plus `audit_logs` viewer.

