---
name: ParoKonek
description: "Web-based parish ticketing, scheduling, and QR claim system for Nuestra Señora de Salvacion Parish (Baseline v2 incumbent system prior to Phase 15 refinement)."
colors:
  background: "#fbf8f3"
  foreground: "#221a17"
  card: "#ffffff"
  primary: "#7b1e2b"
  primary-foreground: "#ffffff"
  secondary: "#f5e9c8"
  secondary-foreground: "#4a3500"
  muted: "#f1ece4"
  muted-foreground: "#685a53"
  accent: "#f7edd3"
  accent-foreground: "#5c1520"
  gold: "#d4a024"
  gold-foreground: "#2a1e00"
  border: "#e4dacb"
  input: "#8e7f72"
  destructive: "#b42318"
  success: "#17703a"
  warning: "#9a4a06"
  info: "#1d5fa8"
typography:
  display:
    fontFamily: "Geist, system-ui, -apple-system, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Geist, system-ui, -apple-system, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist, system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Geist, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Geist, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "0.05em"
  mono:
    fontFamily: "Geist Mono, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  "2xl": "16px"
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
    rounded: "{rounded.xl}"
    padding: "24px"
---

# Design System: ParoKonek

## Overview

**Creative North Star: "Warm Parish Archive & Counter Folio"** *(Incumbent v2 baseline captured prior to Phase 15 refinement; updated direction pending audit approval).*

ParoKonek currently pairs warm alabaster stone surfaces with PUP-rooted deep parish maroon and liturgical brass gold accents. Built rapidly across Phases 1–14, the interface uses Tailwind CSS v4 CSS custom properties, `next-themes` light and dark mode, `Geist` / `Geist Mono`, and uniformly rounded card containers.

**Key Characteristics (Incumbent State):**
- Semantic CSS variables in `app/globals.css` with zero hex literals in React components.
- Dual surface modes spanning public Persuade pages (`/`), mobile-first parishioner Operate tasks (`/home`, `/services/*`, `/ticket`, `/profile`), elderly Walk-In & TV Kiosk screens (`/walk-in`, `/queue-display`), and staff workflows (`/staff/*`).
- Currently relies heavily on generic SaaS habits (`Geist` default typography, `rounded-xl`/`rounded-2xl` bordered cards inside bordered cards, badge pills everywhere, and `text-xs` body copy).

## Colors

The incumbent palette anchors deep burgundy-maroon for primary authority and warm parchment neutrals for readability across daylight parish visits and low-glare dark mode.

### Primary
- **Parish Maroon** (`#7b1e2b` light / `#e9b8bf` dark): Primary CTAs, active navigation state, brand wordmark, and left borders on key banners.

### Secondary
- **Sanctuary Gold** (`#d4a024` light / `#e3b341` dark): Secondary warm brass highlights, step-2 accent chips, and "Official Portal" pill badges; paired with `#f5e9c8` soft parchment fills (`#3a2c12` dark).

### Neutral
- **Alabaster Parchment** (`#fbf8f3` light / `#17110f` dark): Page canvas background.
- **Warm Vellum Card** (`#ffffff` light / `#211917` dark): Elevated card and header surface (`bg-card/90` on sticky header).
- **Umber Ink** (`#221a17` light / `#f4ede4` dark): Primary text ink.
- **Muted Clay** (`#685a53` light / `#b9aba1` dark): Secondary metadata and helper copy.
- **Limestone Border** (`#e4dacb` light / `#3d302b` dark): Structural card, table, and header hairline dividers.

### Named Rules
**The Zero-Hex-In-JSX Rule.** All components consume semantic tokens (`bg-card`, `text-primary`, `border-border`) defined in `app/globals.css`; no raw `#hex` literals appear inside `app/` or `components/`.

## Typography

**Display Font:** `Geist` (`--font-geist-sans`, fallback `system-ui, -apple-system, sans-serif`)
**Body Font:** `Geist` (`--font-geist-sans`)
**Label/Mono Font:** `Geist Mono` (`--font-geist-mono`, monospace)

**Character:** Clean geometric/grotesque tech default currently shared identically across landing headlines, forms, tables, and queue slips, leaving institutional warmth under-expressed.

### Hierarchy
- **Display** (`700`, `1.875rem–2.25rem`, `line-height: 1.2`, `tracking-tight`): Landing and kiosk main headings.
- **Headline** (`700`, `1.25rem–1.5rem`, `line-height: 1.25`): Section titles (`Available Parish Services`, `Latest Parish Announcements`).
- **Title** (`600`, `1rem–1.125rem`, `line-height: 1.35`): Card headers and form section headings.
- **Body** (`400`, `0.875rem–1rem`, `line-height: 1.625`): Card prose (`0.875rem`) and descriptions; heavy use of `0.75rem` (`text-xs`) in cards and lists.
- **Label** (`600`, `0.75rem`, `tracking-wider`, `uppercase`): Kicker labels and table headings (`11px–12px`).

## Layout

Page shells center content inside `max-w-6xl` (`1152px`) with `px-4 sm:px-6` horizontal padding and vertical section stacking via `space-y-8` to `space-y-12` (`32px–48px`). Grids default to `grid-cols-1` on mobile and expand to `md:grid-cols-2`, `lg:grid-cols-3`, or 12-column asymmetric splits (`lg:col-span-7` / `lg:col-span-5`) on desktop. Staff and mobile tables collapse gracefully below `640px` via `.responsive-table` `@container (width < 640px)` rules.

## Elevation & Depth

Surfaces rely primarily on `1px solid var(--border)` hairline framing combined with subtle `shadow-xs` (`box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05)`) rather than deep drop shadows, paired with sticky header translucency (`bg-card/90 backdrop-blur-md`). Nested containers currently repeat `border + rounded-xl + bg-card` inside `rounded-2xl` outer containers.

## Shapes

- **Large cards & hero panels:** Softly rounded rectangles (`16px` / `rounded-2xl`).
- **Standard cards, tables, modals & sub-panels:** `12px–14px` (`rounded-xl`) built atop `--radius: 0.625rem` (`10px`).
- **Buttons, nav items, inputs & icon badges:** `8px` (`rounded-lg`).
- **Status pills & metadata tags:** Full capsule pills (`9999px` / `rounded-full`) or `6px` (`rounded-md`) micro-chips.

## Components

### Buttons
- **Shape:** Rounded rectangle (`8px` radius).
- **Primary:** Solid `bg-primary text-primary-foreground`, `px-5 py-2.5` (or compact `px-3 py-1.5` in header), hover opacity shift (`hover:opacity-90`), `focus-visible:outline-2 outline-offset-2 outline-ring`.
- **Secondary / Ghost:** `border border-border bg-background` transitioning to `bg-accent text-accent-foreground` on hover.

### Cards / Containers
- **Corner Style:** `12px–16px` (`rounded-xl` / `rounded-2xl`).
- **Background:** `bg-card` on `bg-background`, with nested `bg-muted/50` inner boxes.
- **Border:** `1px solid var(--border)`.
- **Internal Padding:** `20px–40px` (`p-5` to `p-10`).

### Navigation
- **Header:** Sticky top bar (`z-30`, `backdrop-blur-md`) switching cleanly between Public links (`Home`, `Announcements`, `Schedules`) and Portal links (`/home`, `/services`, `/ticket`, `/profile` or `/staff/*`) plus mobile secondary nav strip (`ParishionerNav`).
- **Pagination:** Shared `PaginationControls` bar (`max 5 items/page`) with tabular numerals and explicit Previous/Next/Page buttons.

## Do's and Don'ts

### Do:
- **Do** route every color through CSS semantic tokens in `app/globals.css` and verify contrast in both light and dark themes.
- **Do** preserve keyboard focus indicators (`focus-visible:outline-2 focus-visible:outline-ring`) and `min-h-9`–`min-h-11` interactive touch targets.
- **Do** maintain strict RA 10173 zero-PII protections on `/queue-display`, QR ticket codes, and kiosk queue slips.

### Don't:
- **Don't** introduce raw `#hex` colors inside `app/` or `components/`.
- **Don't** invent decorative claims or remove required workflow guardrails (3-day certificate lead time, 2-day Mass notice, max-5 pagination, soft-archiving).
- **Don't** shrink mobile tap targets below usable ergonomic thresholds or strip dark-mode variants.
