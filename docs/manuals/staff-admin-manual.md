# ParoKonek — Parish Staff & Administrator Counter Manual

Operational manual for **Parish Staff** and **Parish Administrators** at **Nuestra Señora de Salvacion Parish**.

---

## PART I — Parish Staff Guide

Staff accounts have access to `/staff`, `/staff/requests`, `/staff/scanner`, `/staff/announcements`, `/profile`, and real-time header alerts via the **Notification Bell** whenever new online/walk-in requests arrive or a returned request is resubmitted.

### 1. Daily Staff Dashboard & Walk-In Counter Queue (`/staff`)
- View counts for **Pending**, **Under Review**, **Returned**, and **Approved Today / Scheduled Claims**.
- Use the **Parish Office Counter Queue** panel to **Call Next Waiting** (`W-001`), mark rows **Call** (`Now Serving`) or **Skip**, and open **Verify & Complete**.
- To set up a shared office tablet or counter monitor, use **Activate Kiosk on This Device** (`/walk-in`) or **Lock as Office TV** (`/queue-display`) — staff sessions sign out automatically and the lock expires at midnight Manila time. Public visitors on `parokonek.me` cannot see or open Walk-In mode without staff activation.

### 2. Reviewing Online & Walk-In Requests (`/staff/requests` & `/staff/requests/[id]`)
Lists paginate at **5 requests per page** alongside status tabs, Big 3 / Other / specific service filters, and search (`Reference No.`, requester name, email, or `W-001`).

1. Open the request. If it is `Pending`, move it to **Under Review** (`Start Review`) or proceed directly.
2. Inspect certificate details across all 6 certificate types or grouped **1–10 Mass Intention items**, plus uploaded ID previews (`Online` requests only) using reversible **Accept** / **Reject** document review buttons (`Approve` is locked whenever any uploaded ID document is marked Rejected).
3. For **Walk-In** requests (`Walk-In · Queue W-001 · Counter ID Check`), verify the guest's **physical ID** at the counter using **Walk-In Counter Controls**, record optional PHP stipend/fee + remarks, and click **Complete & Release at Counter (No QR Needed)**.
4. For **Online** requests, choose **Approve & Issue QR Ticket** (schedule claim date), **Return for Re-upload** (hidden for Walk-In), or **Decline Request**.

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
- Create announcements with title, message body, and optional **Cover Image** (`JPG`, `PNG`, or `WebP`, max **5 MB**, `0/200` accessible alt text).
- Save as **Draft** or toggle **Publish** immediately so updates appear live on `/`, `/home`, and `/announcements`.
- Replace or remove cover images cleanly in Edit mode, and **Archive** older notices rather than deleting them so audit history remains intact.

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
- Click **Print Summary** for a formatted print layout (including reporting period & service scope masthead) or **Export CSV** for formula-injection-safe UTF-8 spreadsheets.

### 3. Staff & User Role Directory (`/staff/users`)
- Browse **5 accounts per page**, search accounts, and filter by `All`, `Super Admin`, `Admin`, `Staff`, or `Parishioner`.
- Update account roles (`parishioner`, `staff`, `admin`, `super_admin`) — built-in governance guards block self-role changes, restrict `admin` and `super_admin` assignments/edits exclusively to **Super Admins**, and prevent demoting the last active Super Admin or Administrator.
- Provision new Staff accounts directly (or Administrator / Super Admin accounts when signed in as a Super Admin; requires `SUPABASE_SERVICE_ROLE_KEY`).

### 4. Immutable Audit Logs (`/staff/audit-logs`)
- Paginated at **5 entries per page**; filter activity by entity, action, or keyword across request creations, status transitions, schedule updates, announcements, kiosk/TV device activations, remote session revocations, and role changes.
- Also in `/staff/scanner`, filter **Recently Claimed Tickets** by **Month (`Asia/Manila`)**, service type, and search at 5 entries per page.
- Records are retained permanently in compliance with **RA 10173** and institutional accountability standards.
