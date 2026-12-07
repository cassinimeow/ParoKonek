# ParoKonek

**A Web-Based Parish Ticketing and Scheduling System for Parish Services with QR Code Ticket Claiming**  
Prepared for **Nuestra Señora de Salvacion Parish** · Capstone Project (Polytechnic University of the Philippines – Manila)  
[Live Portal (`parokonek.me`)](https://parokonek.me) · [MIT License](LICENSE) · [Design System (`DESIGN.md`)](DESIGN.md)

---

## Overview

ParoKonek is an open-source, RA 10173–conscious web portal and queueing blueprint designed for parishes and resource-constrained local community offices. Parishioners can request **Baptismal, 1st Communion, Confirmation (Kumpil), Good Moral, Parish Permission Letter, and No Record Certificates** or submit single/multi-slot **Mass Intentions** online, upload supporting requirements ahead of their office visit, receive real-time **In-App Notifications** alongside email alerts, manage active signed-in devices (`/profile`), and claim their request on a scheduled date using a **single-use QR code ticket**. Parish staff and administrators use the office portal to review requests (up to 5 per page with filters), call & settle **Parish-Office Walk-In Kiosk (`/walk-in`)** queue numbers shown on the zero-PII **Office TV Monitor (`/queue-display`)**, scan QR tickets, manage schedules, and publish announcements with optional cover images.

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript (`strict` mode)
- **Styling & UI:** Tailwind CSS v4 + PUP Maroon & Gold semantic design tokens (`next-themes` light/dark mode)
- **Backend & Database:** Supabase (PostgreSQL, Row Level Security, Auth, Storage, Realtime)
- **Forms & Validation:** React Hook Form + Zod
- **Security & Notifications:** hCaptcha, `qrcode` + `html5-qrcode`, Resend, Real-Time In-App Notifications (`public.notifications`), Vercel Cron

## Official Parish Schedule & Contact

- **Office Hours:** Monday – Sunday, 9:00 AM – 6:00 PM (Lunch Break: 12:00 PM – 2:00 PM)
- **Mass Schedules:**
  - **Monday – Saturday:** 6:30 AM (Tagalog Mass), 6:30 PM (English Mass)
  - **Saturday Devotional Mass:** 12:00 PM
  - **Sunday:** 6:30 AM (Tagalog Mass), 9:00 AM (English Mass), 5:00 PM (Tagalog Mass), 6:30 PM (English Mass)
- **Contact:** Landline `(02) 8777-9425` · Mobile `0951-974-7578` · Email `nsdsalvacion@gmail.com` · Facebook [Nuestra Señora de Salvacion Parish](https://www.facebook.com/NSDSParish)

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your Supabase keys:
   ```bash
   cp .env.example .env.local
   ```
   - Required for core database & auth: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (used server-side for MPIN lockout checks, staff provisioning, remote session revocation, and ticket expiry cron), and `NEXT_PUBLIC_SITE_URL`.
   - Production integrations: `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CRON_SECRET`, and optional kiosk isolation variables (`KIOSK_ALLOWED_HOSTS`, `KIOSK_TOKEN_SECRET`).

3. **Link & push Supabase database migrations (first-time setup):**
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npm run db:push
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

### Adapting for Your Parish or Community Office
To self-host ParoKonek for another parish or local office, customize the parish identity, office hours, and contact metadata in [`lib/constants/parish.ts`](lib/constants/parish.ts) and update the initial database seed defaults in [`supabase/migrations/20261112000003_seed_parish_data.sql`](supabase/migrations/20261112000003_seed_parish_data.sql) before running `npm run db:push`.

## Production Deployment (Vercel)

See [docs/deployment-guide.md](docs/deployment-guide.md) for the complete Vercel + Supabase production setup checklist (Auth Redirect URLs, hCaptcha allowlist, daily cron `/api/cron/expire-tickets`, HTTP security headers, `/api/health`, and initial Admin bootstrap).

## Live Deployment & Screenshots

- **Production Portal:** [https://parokonek.me](https://parokonek.me) (primary custom domain; Vercel domain alias: [https://parokonek.vercel.app](https://parokonek.vercel.app))

All 26 screenshots below showcase the live ParoKonek v2 portal design using representative parish demonstration data (with zero real personal email addresses or phone numbers exposed, aligned with **RA 10173 / Data Privacy Act of 2012**). Full-resolution assets live in [`docs/screenshots/`](docs/screenshots/).

### Public Portal & Authentication

| Screen | Capture |
| --- | --- |
| **Landing Page (`/`)** | ![Landing Page](docs/screenshots/01-landing.png) |
| **Slide-in Auth Drawer (`/?auth=login`)** | ![Slide-in Authentication Drawer](docs/screenshots/02-auth-drawer.png) |
| **Public Announcements (`/announcements`)** | ![Public Announcements](docs/screenshots/03-announcements-public.png) |
| **Mass Schedules & Contact (`/schedules`)** | ![Public Mass Schedules](docs/screenshots/15-schedules-public.png) |

### Parishioner Portal

| Screen | Capture |
| --- | --- |
| **Parishioner Home (`/home`)** | ![Parishioner Home](docs/screenshots/04-parishioner-home.png) |
| **Real-Time In-App Notifications (`/home` Bell)** | ![Real-Time Notifications Bell](docs/screenshots/22-notifications-bell.png) |
| **Parish Services Hub (`/services`)** | ![Services Hub](docs/screenshots/05-services-hub.png) |
| **Baptismal Certificate Form (`/services/baptismal`)** | ![Baptismal Request Form](docs/screenshots/06-baptismal-form.png) |
| **Mass Intention Form (`/services/mass-intention`)** | ![Mass Intention Form](docs/screenshots/07-mass-intention-form.png) |
| **My QR Ticket & Paginated History (`/ticket`)** | ![QR Claim Ticket](docs/screenshots/13-ticket.png) |
| **Profile, MPIN & Active Devices (`/profile`)** | ![Profile Settings](docs/screenshots/08-profile.png) |

### Parish Staff, Counter & Office Kiosk

| Screen | Capture |
| --- | --- |
| **Staff Dashboard & Counter Queue (`/staff`)** | ![Staff Dashboard](docs/screenshots/09-staff-dashboard.png) |
| **Review Queue (`/staff/requests`)** | ![Staff Review Queue](docs/screenshots/10-staff-requests.png) |
| **Request Inspection (`/staff/requests/[id]`)** | ![Staff Request Detail](docs/screenshots/11-staff-request-detail.png) |
| **Counter QR Scanner & Claim History (`/staff/scanner`)** | ![Counter QR Scanner](docs/screenshots/14-staff-scanner.png) |
| **Announcements Composer (`/staff/announcements`)** | ![Staff Announcements](docs/screenshots/16-staff-announcements.png) |
| **Parish-Office Walk-In Kiosk (`/walk-in`)** | ![Parish-Office Walk-In Kiosk](docs/screenshots/23-walkin-kiosk.png) |
| **Printable Walk-In Queue Slip (`W-004`)** | ![Printable Walk-In Queue Slip](docs/screenshots/24-walkin-queue-slip.png) |
| **Zero-PII Office TV Queue Monitor (`/queue-display`)** | ![Office TV Queue Monitor](docs/screenshots/25-office-tv-display.png) |

### Administrator Governance & Analytics

| Screen | Capture |
| --- | --- |
| **Admin Portal Overview (`/staff`)** | ![Admin Portal Overview](docs/screenshots/09-staff-dashboard-admin.png) |
| **Schedules & Service Rules (`/staff/schedules`)** | ![Schedules Manager](docs/screenshots/17-staff-schedules.png) |
| **Reports & CSV Export (`/staff/reports`)** | ![Reports & Analytics](docs/screenshots/18-staff-reports.png) |
| **Staff & User Directory (`/staff/users`)** | ![User Directory](docs/screenshots/19-staff-users.png) |
| **Immutable Audit Logs (`/staff/audit-logs`)** | ![Parish Audit Logs](docs/screenshots/12-staff-audit-logs.png) |

### Responsive & Theme Coverage

| Mobile Viewport (`375px`) | Dark Mode Parity (`/` Light / Dark Token Theme) |
| --- | --- |
| ![Mobile Landing](docs/screenshots/20-mobile-landing.png) | ![Dark Mode Landing](docs/screenshots/21-dark-landing.png) |

## Manuals & Documentation

- [Production Deployment & Operations Guide](docs/deployment-guide.md)
- [Parishioner User Guide](docs/manuals/parishioner-guide.md)
- [Parish Staff & Administrator Counter Manual](docs/manuals/staff-admin-manual.md)
- [Capstone Defense Technical Reference](docs/capstone-defense-notes.md)
- [Changelog](CHANGELOG.md) · Phase Reports in `docs/accomplishments/` · Screenshots in [`docs/screenshots/`](docs/screenshots/)

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js 15 development server (Turbopack) |
| `npm run build` | Build production bundle |
| `npm run start` | Start built production server |
| `npm run lint` | Run ESLint checks |
| `npm run typecheck` | Run TypeScript `tsc --noEmit` strict type checks |
| `npm run db:push` | Push SQL migrations in `supabase/migrations/` to the linked remote Supabase project |
| `npm run db:types` | Regenerate TypeScript types from the linked Supabase database |

## Contributing

Contributions, bug reports, and self-hosting improvements are welcome!

1. Fork the repository and create a focused feature or fix branch off `main`.
2. Make sure TypeScript strict checks (`npm run typecheck`) and ESLint (`npm run lint`) pass cleanly.
3. Follow strict security & privacy hygiene: never commit `.env.local`, API keys, service-role tokens, or screenshots containing real personal data.
4. Open a pull request describing what changed and how it was verified.

## License

Released under the [MIT License](LICENSE). Copyright © 2026 Elizander Aguila and ParoKonek Contributors.
