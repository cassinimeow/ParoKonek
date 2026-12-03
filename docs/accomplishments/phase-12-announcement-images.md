# Phase 12 Accomplishment Report — Announcement Cover Images (`phase-12-announcement-images`)

**Date:** 2026-12-03  
**Branch:** `phase-12-announcement-images` (branched off `phase-11-pagination-and-history` at `81aeddb`)  
**Partner Parish:** Nuestra Señora de Salvacion Parish (PUP Manila Capstone Project)

---

## 1. Summary

Phase 12 introduces **optional cover image uploads and display for official parish announcements**, allowing parish staff and administrators to attach a poster or banner image (JPG, PNG, or WebP, up to 5 MB) with optional descriptive alt text when composing or editing announcements, while preserving clean text-only cards when no image is uploaded.

Uploaded posters are validated both on the client and server (file size, MIME type, and raw file magic bytes), stored in a dedicated public `announcement-images` Supabase Storage bucket protected by staff/admin write RLS policies, automatically cleaned up on failed inserts or image replacement/removal, and rendered seamlessly with zero Cumulative Layout Shift (`16:9` aspect framing) across `/staff/announcements`, `/`, `/home`, and `/announcements` in both Light and Dark modes.

---

## 2. Features / Tasks Completed

- **Database Schema & Hardened Storage RLS (`supabase/migrations/20261203000002_announcement_images.sql`):**
  - Added `image_path text` and `image_alt text` columns to `public.announcements`, with a `200`-character check constraint (`announcements_image_alt_length_check`).
  - Provisioned the `announcement-images` Storage bucket (`public = true`, `file_size_limit = 5242880` / 5 MB, `image/jpeg`, `image/png`, `image/webp`).
  - Added 4 explicit `storage.objects` policies allowing public/authenticated `SELECT` only for published unarchived announcements (or staff/admin), and restricting `INSERT`, `UPDATE`, and `DELETE` strictly to `(select private.is_staff_or_admin())`.
- **Shared Validation, Magic-Bytes Check & URL Safety (`lib/utils/announcements.ts`):**
  - Added `validateAnnouncementImageFile`, `getAnnouncementImageExtension`, `hasValidImageMagicBytes` (verifying JPEG, PNG, and WebP RIFF headers), and `getAnnouncementImagePublicUrl` (blocking path traversal or malformed keys).
- **Server Actions & Orphaned File Prevention (`lib/validations/admin.ts`, `lib/actions/admin.ts`):**
  - Extended `announcementInputSchema` and `announcementUpdateSchema` with `imageAlt` (`max(200)`).
  - Updated `createAnnouncementAction` and `updateAnnouncementAction` to accept both typed objects and `FormData`, upload verified cover images cleanly, delete newly uploaded files automatically if the database write fails, remove superseded/deleted Storage files after successful updates, record `has_image` / `image_action` metadata in `audit_logs`, and revalidate `/` + `/home` + `/announcements` + `/staff/announcements`.
- **Staff Announcements Composer & Management (`app/staff/announcements/page.tsx`, `components/staff/announcements-manager.tsx`):**
  - Added optional cover image selection (`accept="image/jpeg,image/png,image/webp"`), live `URL.createObjectURL` preview with effect cleanup, `Clear Selected Image`, Edit-mode keep/replace/remove controls (`Remove Current Image` / `Undo Remove`), optional alt text input with outside live counter (`0/200`), and compact `16:9` thumbnails in the published/draft announcement list.
- **Public & Parishioner Feed Rendering (`components/announcements/announcement-cover-image.tsx`, `app/announcements/page.tsx`, `components/announcements/announcements-feed.tsx`, `app/page.tsx`, `app/home/page.tsx`):**
  - Created `<AnnouncementCoverImage />` with `16:9` aspect ratio (`width={960}`, `height={540}`, `unoptimized`, eager + `fetchPriority="high"` on the top item and lazy loading below, graceful `onError` fallback).
  - Updated `/` Landing, `/home` Parishioner Dashboard, and `/announcements` Public Feed queries and cards to display cover posters while keeping text-only announcements clean and balanced.

---

## 3. Files and Modules Added or Changed

### Added
- `supabase/migrations/20261203000002_announcement_images.sql` — Adds `image_path`/`image_alt` columns, constraint, `announcement-images` bucket, and 4 `storage.objects` RLS policies.
- `lib/utils/announcements.ts` — Storage bucket constants, MIME/size validation, magic-bytes verification, and safe public URL builder.
- `components/announcements/announcement-cover-image.tsx` — Responsive `16:9` zero-CLS announcement cover component with fallback handling.
- `docs/accomplishments/phase-12-announcement-images.md` — Phase 12 accomplishment report saved in repository docs.
- `docs/screenshots/phase-12/*.png` — Verified screenshots covering Staff Composer preview, Public Feed, Landing Page, and Dark Mode Home Feed.

### Modified
- `types/database.ts` — Added `image_path` and `image_alt` to `announcements` `Row`, `Insert`, and `Update`.
- `lib/validations/admin.ts` — Added `imageAlt` (`max 200`) validation to announcement schemas.
- `lib/actions/admin.ts` — Added `uploadAnnouncementImageIfPresent()`, `removeAnnouncementImageQuietly()`, `FormData` upload/replace/remove support, rollback cleanup, audit metadata, and `/home` revalidation.
- `app/staff/announcements/page.tsx` & `components/staff/announcements-manager.tsx` — Added image upload/preview/edit/remove UI, `0/200` alt counter, `FormData` submission, and card thumbnails.
- `app/announcements/page.tsx` & `components/announcements/announcements-feed.tsx` — Selected `image_path`/`image_alt` and rendered `<AnnouncementCoverImage />` on public cards.
- `app/page.tsx` & `app/home/page.tsx` — Selected `image_path`/`image_alt` and rendered cover posters on the latest homepage and dashboard announcement cards.
- `CHANGELOG.md` — Added Phase 12 changelog section.

---

## 4. Database Changes

- **Migration File:** `supabase/migrations/20261203000002_announcement_images.sql` *(created locally on branch `phase-12-announcement-images`; pending `npm run db:push` after user review)*:
  - `public.announcements`: added `image_path text` and `image_alt text`, plus `announcements_image_alt_length_check` (`image_alt is null or char_length(image_alt) <= 200`).
  - `storage.buckets`: upserted `announcement-images` (`public = true`, `5 MB` limit, JPG/PNG/WebP).
  - `storage.objects`: added 4 RLS policies (`storage_announcement_images_select_public`, `storage_announcement_images_insert_staff`, `storage_announcement_images_update_staff`, `storage_announcement_images_delete_staff`) using `(select private.is_staff_or_admin())`.

---

## 5. Testing Done

- **Static Quality & Color/Type Audits:**
  - `npm.cmd run typecheck`: `exit 0`.
  - `npm.cmd run lint`: `exit 0` (`0` errors, `0` warnings).
  - Static check across all 11 Phase 12 TS/TSX files confirmed zero hard-coded `#hex` colors and zero `any` types (`exit 0`).
  - Clean `.next` production build (`npm.cmd run build`): `exit 0`.
- **Phase 12 Unit, Server Action & Browser E2E Suite (`verify-phase-12.mjs`, `exit 0`):**
  - Verified URL traversal rejection, MIME/size rules, JPEG/PNG/WebP magic-byte enforcement, spoofed-file rejection, Storage cleanup on DB insert failure, and cleanup on image replacement/removal.
  - Verified `/staff/announcements` live blob preview, `36/200` alt-text counter, announcement publish flow, and `Remove Current Image` edit controls.
  - Verified `/announcements`, `/`, and `/home` (Dark Mode) render uploaded cover posters (`naturalWidth > 0`) alongside text-only announcements with zero horizontal overflow.
- **Regression Suites (`exit 0` across all prior v2 phases):**
  - `verify-phase-11.mjs`: `ALL PHASE 11 CHECKS PASSED!`
  - `verify-phase-10.mjs`: `ALL PHASE 10 CHECKS PASSED!`
  - `verify-phase-9.mjs`: `ALL PHASE 9 CHECKS PASSED!`

---

## 6. Screenshots

1. `docs/screenshots/phase-12/01-staff-announcement-composer-preview-light.png` — Staff Announcements Composer showing live selected cover image preview and field counters.
2. `docs/screenshots/phase-12/02-public-announcements-cover-light.png` — Public `/announcements` feed displaying `16:9` cover images in Light Mode.
3. `docs/screenshots/phase-12/03-landing-announcements-cover-light.png` — Public `/` Landing Page verified with cover-image announcements.
4. `docs/screenshots/phase-12/04-home-announcements-cover-dark.png` — Parishioner `/home` dashboard in Dark Mode displaying cover-image cards beside a text-only announcement card.

---

## 7. Issues and Deviations

- **Deferred Remote Migration Push:** Per workflow checkpoint, `supabase/migrations/20261203000002_announcement_images.sql` is ready in the branch and awaits explicit user confirmation to run `npm run db:push` before testing live Supabase Storage uploads against the remote project.
- **Unrelated Workspace State Preserved:** Left local `.vscode/` and the user's `allowedDevOrigins` adjustment in `next.config.ts` untouched and unstaged.

---

## 8. Next Steps

1. Push `supabase/migrations/20261203000002_announcement_images.sql` via `npm run db:push` when ready to test live announcement cover uploads on `localhost`.
2. Commit and push `phase-12-announcement-images` once reviewed.
3. Proceed to **Phase 13 (`phase-13-walkin-kiosk-queue`)** for the elderly Walk-In kiosk flow, printable queue slip, auto-logout, and `/queue-display` office TV queue monitor.
