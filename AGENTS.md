# ParoKonek — Agent Rules

## 1. Project Context
- ParoKonek is a capstone project (PUP Manila) for Nuestra Señora de Salvacion Parish: a web-based parish ticketing and scheduling system with QR code ticket claiming.
- **v1 baseline (Phases 1–8)** delivered Baptismal Certificate requests, Mass Intentions, public announcements, schedules, QR claim ticketing, reports, and Vercel deployment.
- **v2 post-deployment expansion (Phases 9–14, authorized after parish office & panel review)** adds performance optimization (removing blocking loading screens), Forgot MPIN recovery, strict `+63` mobile formatting, branded parish footer with social links, interactive calendars, purpose dropdowns, multi-intention schedules, 5 additional certificate/service types (1st Communion, Confirmation/Kumpil, Good Moral, Permission, No Record), max-5 pagination & history filters, announcement cover images, elderly Walk-In kiosk mode + live office TV queue display, and active device session management. Online payments and SMS gateways remain **out of scope**.
- The implementation plan is the source of truth for features, business rules, data model, and page map. If a request conflicts with it, point out the conflict before proceeding.

## 2. Tech Stack (fixed)
- Next.js 15 (App Router) + TypeScript, Tailwind CSS v4 + shadcn/ui, Supabase (Postgres, Auth, Storage, Realtime), React Hook Form + Zod, hCaptcha, lucide-react, next-themes, `qrcode` + `html5-qrcode`, Resend, Vercel.
- **Do not add new dependencies without asking first.** Explain why it is needed.

## 3. Git & Branch Workflow
Each development phase has its own branch:

| Branch | Phase |
| --- | --- |
| `phase-1-foundation` | Repo, Supabase, schema, RLS, design tokens |
| `phase-2-auth` | Landing page, announcements display, slide-in auth, hCaptcha, theme toggle |
| `phase-3-service-requests` | Request forms, document upload, status tracking, Home/Services/Ticket/Profile |
| `phase-4-staff-review` | Staff dashboard, review queue, approve/return/decline, scheduling, audit logs |
| `phase-5-qr-ticketing` | QR generation, scanner, validation API, expiry, email notifications |
| `phase-6-announcements-reports` | Announcement composer, admin schedules/settings, reports |
| `phase-7-testing-uat` | E2E testing, UAT fixes, polish |
| `phase-8-deployment` | Production deploy, manuals, documentation |
| `phase-9-perf-polish-footer` | Loading screen removal, auth/SSR speed optimization, Forgot MPIN, `+63` mobile input, branded footer |
| `phase-10-forms-and-services` | Calendar picker, Purpose dropdown, 150-char notes, multiple Mass intentions, Big 3 + 5 new certificate/service forms |
| `phase-11-pagination-and-history` | Max-5 pagination & filters across `/ticket`, `/staff/requests`, `/staff/users`, `/staff/scanner` (month filter) |
| `phase-12-announcement-images` | Optional cover image upload & display for announcements (`announcement-images` bucket) |
| `phase-13-walkin-kiosk-queue` | Elderly Walk-In kiosk flow (no ID upload, printable queue slip, auto-logout) & `/queue-display` TV monitor |
| `phase-14-device-sessions-uat` | Active device session list & remote sign-out on `/profile`, full v2 E2E UAT & documentation |
| `phase-15-ui-refinement` | Impeccable-guided UI refinement: typography, layout, component polish, anti-slop & a11y audit |

Rules:
- **Check the current branch before starting any work.** Only do work that belongs to that phase. If a request belongs to another phase, warn first.
- Never commit directly to `main`. Phase branches merge into `main` via pull request.
- Never push, merge, rebase, or force-push unless explicitly asked.
- Use Conventional Commits: `feat(scope): ...`, `fix(scope): ...`, `chore: ...`, `docs: ...`, `refactor: ...`, `test: ...`.
- Keep commits small and focused on one change.

## 4. Code Standards
- TypeScript `strict` mode. No `any`; use proper types or `unknown`.
- Server Components by default; add `"use client"` only when interactivity requires it.
- Validate all form input and API payloads with Zod; share schemas between client and server.
- File and folder names in `kebab-case`; React components in `PascalCase`.
- Keep components small and reusable; put shared UI in `components/`, Supabase helpers in `lib/supabase/`, schemas in `lib/validations/`.
- Handle loading, empty, and error states on every page.

## 5. Security & Privacy (RA 10173)
- **Every Supabase table must have Row Level Security enabled** with explicit policies.
- Never hard-code secrets. Use `.env.local` (git-ignored) and document variables in `.env.example`.
- Never expose the Supabase service role key to the client.
- QR codes encode **only** a random ticket code — never personal data.
- Uploaded documents go to **private** storage buckets, accessed via short-lived signed URLs.
- Records are archived, never hard-deleted. Every status change writes to `audit_logs`.
- Enforce business rules on the server (database constraints / RLS / server actions), not only in the UI.

## 6. UI & Branding
- Use the maroon and gold design tokens; no hard-coded hex colors in components.
- Every screen must work in both light and dark mode with WCAG AA contrast.
- Forms must be keyboard-navigable with visible focus states.
- Copy is plain, respectful English with natural Filipino touches (e.g., "Magandang araw!").

## 7. Working With the Team
- Explain what was changed and why, in simple terms — the team must be able to defend it to the panel.
- Ask before major changes to the database schema, folder structure, or authentication flow.
- Database changes go through migration files in `supabase/migrations/`, never manual edits only.
- Update `README.md` when setup steps change, and add a short entry to `CHANGELOG.md` at the end of each phase.

## 8. Phase Accomplishment Reports
- When a phase is finished, create an **accomplishment report** before the phase is merged:
  - Save it in the repo at `docs/accomplishments/<branch-name>.md` (e.g., `docs/accomplishments/phase-1-foundation.md`) and commit it on that phase branch.
  - Also present it to the user as an artifact.
- Each report must include:
  1. **Summary** — what the phase delivered, in plain language.
  2. **Features / tasks completed** — checked against the plan's scope for that phase.
  3. **Files and modules added or changed** — with a one-line purpose each.
  4. **Database changes** — migrations, tables, RLS policies (if any).
  5. **Testing done** — what was verified and how.
  6. **Screenshots** — of key screens, when the phase has UI.
  7. **Issues and deviations** — anything not done, changed from the plan, or deferred, with reasons.
  8. **Next steps** — what the next phase picks up.
- Write it so the team can use it directly in capstone documentation and panel defense.

