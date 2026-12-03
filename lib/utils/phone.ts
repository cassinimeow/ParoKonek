/**
 * Canonical Philippine mobile number format: `+639XXXXXXXXX` (10 national digits after `+63`).
 */
export const PH_MOBILE_E164_REGEX = /^\+639\d{9}$/;

export const PH_MOBILE_ERROR_MESSAGE =
  "Enter a valid 10-digit Philippine mobile number starting with 9 (e.g., +63 9171234567).";

/**
 * Extracts the up-to-10-digit national mobile suffix (`9XXXXXXXXX`) from any raw
 * or pasted value (e.g. `0917-123-4567`, `+63 917 123 4567`, `639171234567`, `9171234567`).
 * Non-digit characters are stripped cleanly.
 */
export function extractPhMobileSuffix(raw: string | null | undefined): string {
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("639")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("09")) {
    digits = digits.slice(1);
  } else if (digits.startsWith("63") && digits.length > 2) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length > 1) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

/**
 * Normalizes a raw/pasted phone value to `+63<digits>` (or `""` if empty).
 */
export function normalizePhMobileToE164(
  raw: string | null | undefined
): string {
  const suffix = extractPhMobileSuffix(raw);
  if (!suffix) return "";
  return `+63${suffix}`;
}

export function isValidOptionalPhMobile(
  val: string | null | undefined
): boolean {
  if (!val || val.trim().length === 0) return true;
  return PH_MOBILE_E164_REGEX.test(val.trim());
}
