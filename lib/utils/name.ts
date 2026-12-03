export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 100;

export const FULL_NAME_ERROR_MESSAGE =
  "Full name may only contain letters, spaces, periods (.), hyphens (-), and apostrophes (').";

const DISALLOWED_NAME_CHARS_REGEX = /[^\p{L}\s.'\u2019-]/gu;
const ALLOWED_FULL_NAME_REGEX = /^[\p{L}\s.'\u2019-]+$/u;
const START_END_NAME_REGEX = /^\p{L}.*[\p{L}.]$/u;
const CONSECUTIVE_PUNCT_REGEX = /[.'\u2019-]{2,}/u;
const SINGLE_LETTER_REGEX = /\p{L}/gu;

/**
 * Strips disallowed characters (digits, symbols, HTML brackets, etc.) while
 * typing or pasting a person's full name. Preserves accented Filipino/Spanish
 * letters (e.g., ñ/Ñ), spaces, periods, hyphens, and apostrophes.
 */
export function sanitizeFullNameInput(raw: string): string {
  return raw.replace(DISALLOWED_NAME_CHARS_REGEX, "");
}

/**
 * Trims outer whitespace and collapses repeated internal spacing for storage
 * and Zod validation.
 */
export function normalizeFullName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/**
 * Validates that a normalized full name contains only valid name characters,
 * at least 2 Unicode letters, starts with a letter, and avoids stacked
 * punctuation like `..` or `--`.
 */
export function isValidFullName(
  raw: string,
  maxLength: number = FULL_NAME_MAX_LENGTH
): boolean {
  const value = normalizeFullName(raw);
  if (value.length < FULL_NAME_MIN_LENGTH || value.length > maxLength) {
    return false;
  }

  if (!ALLOWED_FULL_NAME_REGEX.test(value)) {
    return false;
  }

  const letterCount = (value.match(SINGLE_LETTER_REGEX) ?? []).length;
  if (letterCount < 2) {
    return false;
  }

  if (!START_END_NAME_REGEX.test(value)) {
    return false;
  }

  if (CONSECUTIVE_PUNCT_REGEX.test(value)) {
    return false;
  }

  return true;
}
