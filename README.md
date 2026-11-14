# ParoKonek

**A Web-Based Parish Ticketing and Scheduling System for Parish Services with QR Code Ticket Claiming**  
Prepared for **Nuestra Señora de Salvacion Parish** · Capstone Project (Polytechnic University of the Philippines – Manila)

---

## Overview

ParoKonek allows parishioners to request a **Baptismal Certificate** or submit a **Mass Intention** online, upload supporting requirements ahead of their office visit, and claim their request on a scheduled date using a **single-use QR code ticket**. Parish staff use a web dashboard to review requests, manage schedules, scan QR tickets, and publish public announcements.

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript (`strict` mode)
- **Styling & UI:** Tailwind CSS v4 + PUP Maroon & Gold semantic design tokens (`next-themes` light/dark mode)
- **Backend & Database:** Supabase (PostgreSQL, Row Level Security, Auth, Storage, Realtime)
- **Forms & Validation:** React Hook Form + Zod
- **Security & Notifications:** hCaptcha, `qrcode` + `html5-qrcode`, Resend, Vercel Cron

## Official Parish Schedule & Contact

- **Office Hours:** Monday – Sunday, 9:00 AM – 6:00 PM (Lunch Break: 12:00 PM – 2:00 PM)
- **Mass Schedules:**
  - **Monday – Saturday:** 6:30 AM (Tagalog Mass), 6:30 PM (English Mass)
  - **Saturday Devotional Mass:** 12:00 PM
  - **Sunday:** 6:30 AM (Tagalog Mass), 9:00 AM (English Mass), 5:00 PM (Tagalog Mass), 6:30 PM (English Mass)
- **Contact:** Landline `(02) 8777-9425` · Mobile `0951-974-7578` · Email `nsdsalvacion@gmail.com`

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
   - Required for core database & auth: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (used server-side for MPIN lockout checks, staff provisioning, and ticket expiry cron), and `NEXT_PUBLIC_SITE_URL`.
   - Production integrations: `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `CRON_SECRET`.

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

## Production Deployment (Vercel)

See [docs/deployment-guide.md](docs/deployment-guide.md) for the complete Vercel + Supabase production setup checklist (Auth Redirect URLs, hCaptcha allowlist, daily cron `/api/cron/expire-tickets`, HTTP security headers, `/api/health`, and initial Admin bootstrap).

## Manuals & Documentation

- [Production Deployment & Operations Guide](docs/deployment-guide.md)
- [Parishioner User Guide](docs/manuals/parishioner-guide.md)
- [Parish Staff & Administrator Counter Manual](docs/manuals/staff-admin-manual.md)
- [Capstone Defense Technical Reference](docs/capstone-defense-notes.md)
- [Changelog](CHANGELOG.md) · Phase Reports in `docs/accomplishments/`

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
