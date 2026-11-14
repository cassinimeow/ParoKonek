# ParoKonek — Parish Staff & Administrator Counter Manual

Operational manual for **Parish Staff** and **Parish Administrators** at **Nuestra Señora de Salvacion Parish**.

---

## PART I — Parish Staff Guide

Staff accounts have access to `/staff`, `/staff/requests`, `/staff/scanner`, and `/staff/announcements`.

### 1. Daily Staff Dashboard (`/staff`)
- View counts for **Pending**, **Under Review**, **Returned**, and **Approved Today / Scheduled Claims**.
- Click any queue item to open its full review screen (`/staff/requests/[id]`).

### 2. Reviewing Requests (`/staff/requests` & `/staff/requests/[id]`)
Use status tabs, service-type filter, and search (`Reference No.`, requester name, email) to locate applications.

1. Open the request. If it is `Pending`, move it to **Under Review** (`Start Review`) or proceed directly with the review form.
2. Inspect the submitted **Baptismal Certificate** details or **Mass Intention** slot, plus the uploaded ID preview (served via short-lived private signed URLs).
3. Choose one outcome:
   - **Approve & Issue QR Ticket:** Pick an open parish **Claim Date** (at least **3 working days** ahead for Baptismal Certificates; holidays and closed dates are blocked automatically). Approving creates a unique `PKT-XXXX-XXXX-XXXX` QR pass and sends an email notification to the parishioner.
   - **Return for Re-upload:** Select when an ID image is blurry, cropped, or mismatched. Enter clear **Remarks** (mandatory) explaining what needs to be re-uploaded.
   - **Decline Request:** Enter explicit **Remarks** (mandatory) explaining why the request cannot be fulfilled.

> **Fallback Ticket Generation:** If an approved request ever lacks a ticket record, click **Issue QR Ticket** on `/staff/requests/[id]` to generate one cleanly.

### 3. On-Counter QR Ticket Scanning (`/staff/scanner`)
1. Ask the parishioner for their **QR Code Ticket** (`PKT-XXXX-XXXX-XXXX`) and **physical valid government ID**.
2. Scan or look up the ticket using any of the three methods on `/staff/scanner`:
   - **Live Camera Scanner:** Allow camera permission when prompted and hold the QR code steady inside the scan frame.
   - **Upload QR Image:** Scan a screenshot/photo of a QR pass if camera focus struggles.
   - **Manual Lookup:** Type or paste the `PKT-...` ticket code (or `PK-...` request reference) and press **Look Up**.
3. Verify the on-screen preview carefully:
   - Confirm the **Requester Name** matches the **physical government ID** presented.
   - Check the **Scheduled Claim Date** banner (if arriving early, confirm parish office readiness).
   - Tick **"Physical valid government ID verified"**.
   - Optionally enter the **Counter Fee / Stipend Received (PHP)** if collected.
4. Click **Complete & Mark Ticket Used**. The pass locks permanently (`active -> used`), request status becomes `Completed`, and a confirmation receipt email is sent automatically.

### 4. Publishing Parish Announcements (`/staff/announcements`)
- Create announcements with title and message body.
- Save as **Draft** or toggle **Publish** immediately so updates appear live on `/` and `/announcements`.
- Older notices should be **Archived** rather than deleted so audit history remains intact.

---

## PART II — Single-Page Counter Quick-Reference Cheat Sheet

*(Print or keep beside the parish office terminal)*

| Step | Action at the Counter | If Something Goes Wrong |
| --- | --- | --- |
| **1. Scan / Lookup** | Open `/staff/scanner` -> Point camera at QR pass | Camera not available or slow internet -> Type the `PKT-XXXX-XXXX-XXXX` or `PK-YYYY-XXXXX` code into **Manual Lookup** |
| **2. Verify ID** | Check claimant's physical government ID against the screen name | Mismatch or wrong representative -> Do **not** release document; verify authorization first |
| **3. Check Status** | Must show **Active** (`Approved`) | **Already Used** -> Already claimed (check timestamp & counter staff); **Expired** -> Past 7 working days, ask parishioner to submit a new request |
| **4. Settle & Release** | Collect counter fee/donation (if any), enter amount, check **ID Verified**, click **Complete** | **No printed QR?** -> Parishioner can show phone screen OR read the `PKT-...` code aloud |

**Parish Schedule Defaults:** Open `Mon – Sun, 9:00 AM – 6:00 PM` · Lunch `12:00 PM – 2:00 PM` · No online payments.

---

## PART III — Administrator Guide

Administrators inherit all Staff tools plus four governance pages:

### 1. Parish Schedules & Intake Settings (`/staff/schedules`)
Use keyboard-accessible tabs to manage:
- **Service Settings:** Toggle `Accepting Requests` (maintenance pause), adjust `Min Lead Days`, `Processing Working Days`, `Ticket Validity Working Days`, and default intention capacity.
- **Mass Schedules:** Add, edit, or deactivate Mass slots per weekday (`day_of_week`, `time`, `label`, `language`, `intention_capacity`).
- **Office Hours:** Configure open/close times and lunch breaks for Monday–Sunday.
- **Closed Dates:** Add parish holidays or special closures so automated claim-date and expiration rules skip those dates.

### 2. Monthly Reports & CSV Export (`/staff/reports`)
- Filter by month (`Asia/Manila` timezone) and service type.
- Review KPI cards, status distribution bars, Mass Intention category breakdown, counter stipend totals, and the 6-month trend table.
- Click **Print Summary** for paper filing or **Export CSV** for formula-injection-safe UTF-8 spreadsheets.

### 3. Staff & User Role Directory (`/staff/users`)
- Search accounts and filter by `All`, `Parishioners`, `Staff`, or `Admins`.
- Update account roles (`parishioner`, `staff`, `admin`) — built-in guards block self-demotion and demoting the last active Administrator.
- Provision new Staff or Admin accounts directly (requires `SUPABASE_SERVICE_ROLE_KEY`).

### 4. Immutable Audit Logs (`/staff/audit-logs`)
- Filter activity by entity, action, or keyword across request creations, status transitions, schedule updates, announcements, and role changes.
- Records are retained permanently in compliance with **RA 10173** and institutional accountability standards.
