export const ANNOUNCEMENT_IMAGES_BUCKET = "announcement-images";
export const MAX_ANNOUNCEMENT_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS = 200;

export const ALLOWED_ANNOUNCEMENT_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AnnouncementImageMimeType =
  (typeof ALLOWED_ANNOUNCEMENT_IMAGE_MIME_TYPES)[number];

/** Maps an allowed image MIME type to a canonical file extension. */
export function getAnnouncementImageExtension(
  mimeType: string
): "jpg" | "png" | "webp" | null {
  switch (mimeType.trim().toLowerCase()) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return null;
  }
}

/** Validates image size and MIME type before upload or server-side persistence. */
export function validateAnnouncementImageFile(file: {
  size: number;
  type: string;
}): string | null {
  const mime = file.type.trim().toLowerCase();
  const normalizedMime = mime === "image/jpg" ? "image/jpeg" : mime;
  if (
    !ALLOWED_ANNOUNCEMENT_IMAGE_MIME_TYPES.includes(
      normalizedMime as AnnouncementImageMimeType
    )
  ) {
    return "Please choose a JPG, PNG, or WebP image for the announcement cover.";
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "The selected cover image file appears to be empty.";
  }

  if (file.size > MAX_ANNOUNCEMENT_IMAGE_BYTES) {
    return "Cover image must be 5 MB or smaller.";
  }

  return null;
}

/** Verifies file header magic bytes match the declared JPEG, PNG, or WebP MIME type. */
export function hasValidImageMagicBytes(
  bytes: Uint8Array,
  mimeType: string
): boolean {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === "image/jpeg" || normalized === "image/jpg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (normalized === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (normalized === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && // R
      bytes[1] === 0x49 && // I
      bytes[2] === 0x46 && // F
      bytes[3] === 0x46 && // F
      bytes[8] === 0x57 && // W
      bytes[9] === 0x45 && // E
      bytes[10] === 0x42 && // B
      bytes[11] === 0x50 // P
    );
  }

  return false;
}

/**
 * Builds the public Storage object URL for a stored announcement cover image,
 * guarding against path traversal and malformed storage paths.
 */
export function getAnnouncementImagePublicUrl(
  imagePath: string | null | undefined,
  baseUrlOverride?: string
): string | null {
  if (!imagePath) return null;
  const trimmed = imagePath.trim();
  if (
    !trimmed ||
    trimmed.startsWith("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..")
  ) {
    return null;
  }

  const baseUrl = (
    baseUrlOverride ??
    process.env.MOCK_SUPABASE_LOCAL_ORIGIN ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!baseUrl) return null;

  const encodedPath = trimmed
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  if (!encodedPath) return null;
  return `${baseUrl}/storage/v1/object/public/${ANNOUNCEMENT_IMAGES_BUCKET}/${encodedPath}`;
}
