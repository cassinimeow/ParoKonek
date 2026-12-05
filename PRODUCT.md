# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Parishioners (mobile-first, including first-time & elderly visitors):** Residents and families of Nuestra Señora de Salvacion Parish requesting sacramental certificates or Mass intentions online from phones, tracking review progress, receiving in-app/email updates, managing signed-in devices, and presenting a single-use QR ticket at the parish office.
- **Walk-in Visitors & Seniors (`/walk-in` kiosk):** In-person parishioners (including elderly walk-ins without ID upload) requesting a service at the parish-office kiosk or checking in with an approved online ticket (`PKT-` / `PK-`) to draw a fair first-come, first-served queue slip (`W-` or `C-`).
- **Parish Office Lobby Crowd (`/queue-display` TV monitor):** Waiting visitors reading `Now Serving`, `Waiting Next`, and `Served Today` from across the parish office waiting area with zero personally identifiable information shown on screen.
- **Parish Office Staff & Administrators (`/staff`):** Counter clerks and parish administrators reviewing submitted requests and uploaded IDs, scheduling claim dates, managing the unified Walk-In + Online Claim counter queue, scanning QR tickets (`/staff/scanner`), publishing parish announcements (`/staff/announcements`), maintaining schedules/settings, and auditing service usage.

## Product Purpose

ParoKonek modernizes parish service requests and office claiming for **Nuestra Señora de Salvacion Parish** (capstone project, Polytechnic University of the Philippines – Manila) into a single, predictable visit: submit requirements and schedule requests ahead of time, verify them before travel, wait fairly by counter queue number, and claim certificates with a single-use QR ticket.

## Positioning

Unlike generic ticketing or e-commerce queues, ParoKonek pairs pre-visit sacramental document verification and multi-slot Mass intention scheduling with a strict zero-PII single-use QR ticket (`PKT-` code only), an offline-friendly elderly Walk-In kiosk (`W-` / `C-` slips with automatic 60-second kiosk reset), and a live waiting-room TV queue board governed by Philippine Data Privacy Act (**RA 10173**) rules.

## Operating Context

- **Office Hours:** Monday – Sunday, 9:00 AM – 6:00 PM (Lunch Break: 12:00 PM – 2:00 PM, `Asia/Manila`).
- **Liturgical Schedules:** Weekday & Saturday Masses (6:30 AM Tagalog, 6:30 PM English), Saturday Devotional Mass (12:00 PM Tagalog), and Sunday Masses (6:30 AM & 5:00 PM Tagalog; 9:00 AM & 6:30 PM English), configurable by parish staff.
- **Channel Boundaries:** `/walk-in` and `/queue-display` operate in dedicated parish-office/public display modes; `/ticket` and `/services` serve authenticated parishioners; `/staff` serves role-gated parish staff and admins.

## Capabilities and Constraints

- **Supported Services (7):** Featured (`Baptismal Certificate`, `Mass Intention` up to 10 entries per submission, `1st Communion Certificate`) and Additional (`Confirmation (Kumpil) Certificate`, `Certificate of Good Moral`, `Parish Permission Letter`, `Certificate of No Record`).
- **Business Rules (Server-Enforced):** Minimum 3 working days turnaround for certificates after staff approval; minimum 2 days advance notice before preferred Mass dates; max 1 active request per certificate type per parishioner; MPIN/session management; max 5 items per page across operational lists and notification history; soft-archiving only (never hard-delete).
- **Out of Scope:** Online payments and SMS gateways remain permanently out of scope; fees are settled strictly at the parish counter.
- **Data Privacy (RA 10173):** Private ID uploads via short-lived signed URLs; QR codes encode random ticket codes only; `/queue-display` exposes queue numbers only; kiosk slips mask names to `"First L."`.

## Brand Commitments

- **Parish Identity:** Nuestra Señora de Salvacion Parish · **ParoKonek** (PUP Manila capstone). Official maroon and gold visual identity, paired with light and dark theme support.
- **Voice & Copy:** Plain, respectful English with natural Filipino warmth (`"Magandang araw! Maligayang pagdating sa ParoKonek."`), welcoming rather than bureaucratic.
- **Confirmed Assets & Contact Data (`lib/constants/parish.ts`):** Official logo (`public/parokonek-logo.jpg`), Landline `(02) 8777-9425`, Mobile `+63 951-974-7578`, Email `nsdsalvacion@gmail.com`, official Facebook Page `https://www.facebook.com/NSDSParish`.

## Evidence on Hand

- Live Next.js 15 + Supabase + Tailwind CSS v4 codebase across public (`/` , `/announcements`, `/schedules`), parishioner (`/home`, `/services/*`, `/ticket`, `/profile`), kiosk/TV (`/walk-in`, `/queue-display`), and staff (`/staff/*`) routes.
- Verified representative screenshots in `docs/screenshots/` (`01` through `25`) and user manuals in `docs/manuals/`.
- Unfabricated data: Parish contact details, office hours, service requirements, and schedule defaults live in `lib/constants/parish.ts`; no fabricated commercial metrics, testimonials, or unverified historical claims may be added.

## Product Principles

1. **One-visit clarity:** Show requirements, lead times, and counter steps upfront so parishioners never make a wasted trip.
2. **Dignity for every visitor tier:** First-time mobile users, tech-assisted seniors at the kiosk, and busy parish clerks each get an uncluttered path suited to their environment.
3. **Calm institutional trust:** Warm, legible ecclesiastical authority without kitsch or generic SaaS noise.
4. **Privacy by construction:** Minimize personal data exposure in URLs, QR payloads, public monitors, and printed queue slips.

## Accessibility & Inclusion

- **WCAG AA compliance** across light and dark modes (`>= 4.5:1` body contrast, `>= 3:1` large text and UI controls).
- **Keyboard & screen-reader parity:** Visible focus rings, semantic landmarks, proper form labels and inline error guidance, `aria-live` state announcements, and `prefers-reduced-motion` support.
- **Motor & elder friendliness:** Generous tap targets (`>= 44x44px` on mobile/kiosk primary controls), `+63` structured mobile formatting, printable high-contrast kiosk slips, and large 10-foot typography on `/queue-display`.
