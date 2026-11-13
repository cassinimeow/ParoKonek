# Phase 3 Accomplishment Report — Service Requests & Parishioner Portal (`phase-3-service-requests`)

> **Project:** ParoKonek — A Web-Based Parish Ticketing and Scheduling System for Parish Services with QR Code Ticket Claiming  
> **Partner Parish:** Nuestra Señora de Salvacion Parish  
> **Institution:** Polytechnic University of the Philippines – Manila  
> **Branch:** `phase-3-service-requests`  
> **Date Completed:** November 13, 2026

---

## 1. Summary

Phase 3 delivered the complete **Parishioner Portal** and **Service Request** workflows on branch `phase-3-service-requests`. Signed-in parishioners can now navigate seamlessly across the four core portal pages (`/home`, `/services`, `/ticket`, and `/profile`), submit **Baptismal Certificate requests** with private **Supabase Storage** document uploads (`request-documents` bucket), submit **Mass Intentions** against live parish mass schedules with the 2-day advance cutoff, track their request status timeline, cancel *Pending* requests, re-upload documents when *Returned*, and update their profile details.

---

## 2. Features & Tasks Completed (Checked Against Phase 3 Scope)

| Phase 3 Scope Item | Status | Details |
| :--- | :---: | :--- |
| **Four Main Parishioner Pages** | ✅ Completed | Built `/home`, `/services`, `/ticket`, and `/profile` with shared `ParishionerNav` and loading/empty/error handling. |
| **Baptismal Certificate Request Form (`/services/baptismal`)** | ✅ Completed | Captures baptized person's name, approximate baptism date, parents' names, purpose, and 1 valid government ID (JPG/PNG/PDF, max 5 MB). |
| **Mass Intention Form (`/services/mass-intention`)** | ✅ Completed | Captures intention type, names, preferred mass date (minimum 2 days ahead), and filters active `mass_schedules` by day of week. |
| **Private Document Upload (`request-documents`)** | ✅ Completed | Uploads files to `<user_id>/<request_id>/<timestamp>-<filename>` in the private Supabase Storage bucket and records metadata in `request_documents`. |
| **Status Tracking, Cancel & Re-upload (`/ticket`)** | ✅ Completed | Displays 4-step status timeline, staff remarks, cancel button for `pending` requests, document re-upload form for `returned` requests, and request history. |
| **Profile Management (`/profile`)** | ✅ Completed | Allows parishioners to update Full Name and optional Mobile Number, switch Light/Dark theme, and sign out. |

---

## 3. Files and Modules Added or Changed

| File / Module | Purpose |
| :--- | :--- |
| `lib/validations/requests.ts` | Shared Zod schemas (`baptismalRequestSchema`, `massIntentionSchema`, `profileUpdateSchema`) and `validateDocumentFile` helper (JPG/PNG/PDF, max 5 MB). |
| `lib/actions/requests.ts` | Server Actions (`submitBaptismalRequestAction`, `submitMassIntentionAction`, `cancelPendingRequestAction`, `resubmitReturnedDocumentAction`, `updateProfileAction`). |
| `components/parishioner-nav.tsx` | Responsive navigation bar for `/home` (**Dashboard**), `/services`, `/ticket`, and `/profile`. |
| `app/schedules/page.tsx` & `components/public-header.tsx` | Dedicated public `/schedules` page for Mass Schedules, Office Hours, and Contact Details, linked from the header and landing page. |
| `app/loading.tsx` & `app/announcements/loading.tsx` | Centered loading spinner shown during page transitions. |
| `app/home/page.tsx` | Parishioner home dashboard with active request cards, empty state, and latest announcements. |
| `app/services/page.tsx` | Service selector enforcing at most 1 active request per service type. |
| `components/services/baptismal-form.tsx` & `app/services/baptismal/page.tsx` | Baptismal Certificate request form with private document upload. |
| `components/services/mass-intention-form.tsx` & `app/services/mass-intention/page.tsx` | Mass Intention form with 2-day cutoff and day-of-week schedule filtering. |
| `components/ticket/request-actions.tsx` & `app/ticket/page.tsx` | Active request status timeline, `Pending` cancellation, `Returned` document re-upload, and request history. |
| `components/profile/profile-form.tsx` & `app/profile/page.tsx` | Profile editor, theme preference toggle, and Sign Out. |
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

## 6. Next Steps (Phase 4 — `phase-4-staff-review`)

Phase 4 will branch into `phase-4-staff-review` to build the **Staff & Admin Portal**:
1. `/staff` dashboard with queue counts and today's scheduled claims.
2. `/staff/requests` review queue with signed-URL document viewer and **Approve / Return / Decline** actions with remarks.
3. Claim date scheduling respecting parish office hours and closed dates, plus `audit_logs` viewer.

