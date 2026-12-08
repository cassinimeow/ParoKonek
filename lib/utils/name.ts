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

export const MULTI_PERSON_NAME_ERROR_MESSAGE =
  "Names may only contain letters, spaces, periods (.), hyphens (-), apostrophes ('), commas (,), ampersands (&), and plus signs (+).";

const DISALLOWED_MULTI_NAME_CHARS_REGEX = /[^\p{L}\s.'\u2019,+&\r\n-]/gu;
const ALLOWED_MULTI_NAME_REGEX = /^[\p{L}\s.'\u2019,+&\r\n-]+$/u;

/**
 * Strips digits, asterisks, and other disallowed symbols from multi-person
 * name fields (e.g., Mass Intention names or Confirmation sponsors) while
 * permitting commas, ampersands, and plus prefixes for departed souls.
 */
export function sanitizeMultiPersonNameInput(raw: string): string {
  return raw.replace(DISALLOWED_MULTI_NAME_CHARS_REGEX, "");
}

/**
 * Trims edges and collapses repeated horizontal spaces in multi-person
 * name text while preserving intentional single/double line breaks.
 */
export function normalizeMultiPersonNames(raw: string): string {
  return raw
    .trim()
    .replace(/[ \t]+/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

/**
 * Validates multi-person name lists: disallows digits/symbols outside valid
 * name punctuation and list separators, requires at least 2 Unicode letters.
 */
export function isValidMultiPersonNames(
  raw: string,
  maxLength: number = 300
): boolean {
  const value = normalizeMultiPersonNames(raw);
  if (value.length < FULL_NAME_MIN_LENGTH || value.length > maxLength) {
    return false;
  }

  if (!ALLOWED_MULTI_NAME_REGEX.test(value)) {
    return false;
  }

  const letterCount = (value.match(SINGLE_LETTER_REGEX) ?? []).length;
  if (letterCount < 2) {
    return false;
  }

  if (CONSECUTIVE_PUNCT_REGEX.test(value)) {
    return false;
  }

  return true;
}
