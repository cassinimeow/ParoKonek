---
name: ParoKonek
description: "Web-based parish ticketing, scheduling, and QR claim system for Nuestra Señora de Salvacion Parish (Phase 15 Impeccable Design System)."
colors:
  background: "#faf6ef"
  foreground: "#211916"
  card: "#ffffff"
  card-foreground: "#211916"
  primary: "#7b1e2b"
  primary-foreground: "#ffffff"
  brand: "#7b1e2b"
  brand-foreground: "#ffffff"
  secondary: "#f4e7c5"
  secondary-foreground: "#4a3200"
  muted: "#f2ebe0"
  muted-foreground: "#5e514a"
  accent: "#f6ebd2"
  accent-foreground: "#5c1520"
  gold: "#d4a024"
  gold-foreground: "#241800"
  border: "#dfd4c3"
  input: "#7a6b60"
  ring: "#7b1e2b"
  destructive: "#b42318"
  destructive-foreground: "#ffffff"
  success: "#176938"
  success-foreground: "#ffffff"
  warning: "#924405"
  warning-foreground: "#ffffff"
  info: "#1a5699"
  info-foreground: "#ffffff"
typography:
  display:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Source Sans 3, system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Source Sans 3, system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Source Sans 3, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "0.05em"
  mono:
    fontFamily: "JetBrains Mono, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  "2xl": "48px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  button-secondary:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  card-surface:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: "20px"
---

# Design System: ParoKonek

## Overview

**Creative North Star: "The Liturgical Ledger"**

ParoKonek balances the warmth of a Filipino Catholic parish archive with the clarity and speed of a municipal counter desk. Grounded in **Sanctum Linen** (`#faf6ef`) daylight surfaces and deep **Sanctuary Umber** (`#15100e`) dark surfaces, the system pairs scholarly **Source Serif 4** headings with disciplined **Source Sans 3** controls and **JetBrains Mono** tabular ticket/reference identifiers. Light mode anchors authority in **Parish Maroon** (`#7b1e2b`), while dark mode replaces low-contrast pastels with high-contrast **Sanctuary Gold** (`#e5b747`) interactive actions alongside rich **Parish Maroon** (`#8b2131`) structural mastheads.

**Key Characteristics:**
- Dual operating posture: **Persuade** (`/` public portal with editorial Source Serif 4 hierarchy and hairline liturgical steps) vs **Operate** (`/home`, `/services/*`, `/ticket`, `/profile`, `/walk-in`, `/queue-display`, `/staff/*` with flat single-surface discipline and high-density clarity).
- Strict semantic token discipline in `app/globals.css` with zero hard-coded `#hex` literals in JSX/TSX and WCAG AA contrast verified across light and dark themes.
- Printable archival paper geometry (`rounded-md` / `rounded-lg` built on `--radius: 0.5rem`), tabular numerals on all KPI metrics, ticket codes, and queue monitors, and accessible keyboard focus management across navigation, calendars, drawers, and dialogs.

## Colors

### Primary & Brand
- **Parish Maroon (`--brand`)** (`#7b1e2b` light / `#8b2131` dark; `--brand-foreground`: `#ffffff` / `#fffaf5`): Used for public authority mastheads, `.printable-ticket-pass` official headers, `/walk-in` and `/queue-display` institutional headers, and skip links.
- **Primary Interactive Action (`--primary`)**: **Parish Maroon** (`#7b1e2b` on `#ffffff` foreground in light mode) and **Sanctuary Gold** (`#e5b747` on `#201500` dark-bronze ink in dark mode), eliminating dark-mode washed pastel buttons.

### Secondary & Liturgical Accents
- **Sanctuary Gold (`--gold`)** (`#d4a024` light on `#241800` / `#e5b747` dark on `#201500`): High-contrast step accents, QR pass header borders, active status badges inside maroon mastheads, and 10-foot TV `Now Serving` callout numbers.
- **Parchment Soft Fill (`--secondary`)** (`#f4e7c5` light / `#352710` dark with `#4a3200` / `#f4db92` foregrounds): Secondary icon badges, walk-in channel tags, and warm highlight strips.

### Neutral Surfaces
- **Sanctum Linen (`--background`)** (`#faf6ef` light / `#15100e` dark): Primary page canvas.
- **Vellum Sheet (`--card`)** (`#ffffff` light / `#1f1715` dark): Flat resting surfaces framed by `1px solid var(--border)`.
- **Umber Ink (`--foreground`)** (`#211916` light / `#f5efe6` dark) and **Muted Stone (`--muted-foreground`)** (`#5e514a` light / `#bfb1a6` dark).
- **Hairline Border (`--border`)** (`#dfd4c3` light / `#3c2f2a` dark) and **Control Border (`--input`)** (`#7a6b60` light / `#88776e` dark, contrast `>= 3:1` against canvas).

### Semantic Status Tokens
- **Destructive (`--destructive`):** `#b42318` light / `#f2867b` dark
- **Success (`--success`):** `#176938` light / `#6fcf97` dark
- **Warning (`--warning`):** `#924405` light / `#f5b66b` dark
- **Info (`--info`):** `#1a5699` light / `#8dbdf2` dark

### Named Rules
- **The Zero-Hex-In-JSX Rule.** All React components and pages consume semantic CSS tokens (`bg-card`, `text-primary`, `bg-brand`, `border-border`) defined in `app/globals.css`; no raw `#hex` colors live in `app/` or `components/`.
- **The Flat Resting Surface Rule.** Resting cards, queue lists, and table wrappers rely on crisp `1px solid var(--border)` edges and tonal separation rather than ambient `shadow-xs` or nested cards-in-cards.
- **The Minimum Legibility Floor Rule.** All visible UI text, status chips, counters, and helper copy use `text-xs` (`12px`) or larger; zero `text-[10px]` or `text-[11px]` micro-labels appear anywhere in the codebase.

## Typography

- **Display Font (`--font-display`):** `Source Serif 4` (`400..700`, `normal` & `italic`), self-hosted via `next/font/local` from `app/fonts/` in `app/layout.tsx` and applied via `.font-display`.
- **Body & UI Font (`--font-sans`):** `Source Sans 3` (`400..700`), self-hosted via `next/font/local` from `app/fonts/` and applied on `<body>`.
- **Code & Identifier Font (`--font-mono`):** `JetBrains Mono` (`400..700`), self-hosted via `next/font/local` from `app/fonts/` and paired with `tabular-nums` for `PK-YYYY-NNNNN` references, `PKT-XXXX-XXXX-XXXX` claim pass codes, `W-`/`C-` queue numbers, and KPI counters.

## Modes, Elevation & Craft Floor

- **Persuade Mode (`/`):** Asymmetric hero (`lg:col-span-7` + `lg:col-span-5` numbered hairline folio), 3-column highlighted services + compact 4-item additional directory, editorial announcements, and Liturgical Timetable (`/schedules`).
- **Operate Mode (`/home`, `/services/*`, `/ticket`, `/profile`, `/walk-in`, `/queue-display`, `/staff/*`):** Eyebrow-free flat page headers, max-4 mobile bottom navigation, arrow-key accessible calendar grid (`DatePickerField`), 2-step confirmation on destructive actions, `aria-describedby` field error/counter linkage, perforated archival QR claim-pass stub (`QrTicketCard`), and uncluttered `/staff` overview without redundant admin shortcuts.
- **Motion & Print (`app/globals.css`):** Uses zero-dependency GPU-composited animations eased with `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` (`pk-hero-enter` 380ms, `pk-folio-step` 320ms with 60–180ms capped stagger, opacity-only `pk-page-settle` 160ms ease-out across `PortalFrame` and standalone routes to avoid sticky-header compositor traps, `pk-step-in` 220ms, `pk-sheet-right-in` 240ms, `pk-popover-in` 170ms, `pk-tv-callout` 450ms, `pk-badge-pop` 160ms, tactile `pk-press` 120ms, `.pk-card-interactive` hover lift, one-shot `.pk-ticket-sheen` gold sweep on QR claim pass mastheads, `.pk-scan-beam` camera viewfinder sweep, 3-cycle `.pk-live-dot` Realtime pulse, circular View Transition dark/light mode reveal (`ThemeToggle`, 460ms `clipPath` from trigger origin), progressive `@supports (animation-timeline: view())` `.pk-scroll-reveal` on landing sections, and `@starting-style` `.pk-dialog-animated` 200ms open / 140ms close). Decorative/spatial effects opt in via `@media (prefers-reduced-motion: no-preference)`, while reduced-motion users receive calm `120–150ms` `opacity`/`color` fades (`pk-fade-in`); `@media print` isolates `#walk-in-queue-slip` and `.printable-ticket-pass` on crisp white archival stock (`animation: none !important`).

### Surface Calibration Dials (1–10)
Borrowing the `taste-skill` (`DESIGN_VARIANCE` / `MOTION_INTENSITY` / `VISUAL_DENSITY`) calibration model keeps AI additions aligned to each ParoKonek surface without conflicting with the Liturgical Ledger tokens:

| Surface Group | `DESIGN_VARIANCE` | `MOTION_INTENSITY` | `VISUAL_DENSITY` | Design Intent |
| --- | :---: | :---: | :---: | --- |
| Public Editorial (`/`, `/announcements`, `/schedules`) | 5 | 4 | 4 | Warm editorial rhythm, calm focal entrance, generous reading breathing room. |
| Walk-In Kiosk & Office TV (`/walk-in`, `/queue-display`) | 2 | 2 | 2 | Zero ambiguity, large targets, one-shot callout only for elderly & counter clarity. |
| Parishioner & Staff Portals (`/home`, `/services/*`, `/ticket`, `/profile`, `/staff/*`) | 2 | 3 | 7 | Compact, predictable flat cards/tables with fast `180ms` settle and tactile feedback. |

## Do's and Don'ts

### Do:
- **Do** route all surfaces and interactive controls through `app/globals.css` tokens so Light and Dark modes stay WCAG AA (`>= 4.5:1` normal text, `>= 3.0:1` large text & UI controls).
- **Do** use `bg-brand` / `text-brand-foreground` and high-contrast `bg-gold` / `text-gold-foreground` badges on institutional mastheads instead of semi-transparent dark text on maroon.
- **Do** keep `12px` (`text-xs`) as the absolute type floor, tabular numerals on all IDs/counters, and visible `2px` focus rings (`outline-ring`) across interactive elements.

### Don't:
- **Don't** place decorative uppercase eyebrow kickers above operational headings, stack nested cards inside cards, or leave ambient `shadow-xs` on resting containers.
- **Don't** introduce raw `#hex` literals in `app/` or `components/` or add unapproved npm dependencies.
- **Don't** compromise RA 10173 privacy guardrails (zero PII in QR payloads or `/queue-display`, soft-archiving only, private signed-URL document access).
