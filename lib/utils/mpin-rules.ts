export const MPIN_REGEX = /^\d{4}$/;

export const WEAK_MPIN_ERROR_MESSAGE =
  "Please choose a stronger 4-digit MPIN. Avoid repeating digits (e.g., 0000), sequences (e.g., 1234), paired patterns (e.g., 1212), or recent years.";

const WEAK_MPIN_PATTERNS: readonly RegExp[] = [
  /^(\d)\1{3}$/, // 0000..9999
  /^(\d)\1(\d)\2$/, // 1122, 0099
  /^(\d)(\d)\1\2$/, // 1212, 8989
  /^(\d)(\d)\2\1$/, // 1221, 9009
];

const COMMON_WEAK_MPINS = new Set([
  "0123",
  "1234",
  "2345",
  "3456",
  "4567",
  "5678",
  "6789",
  "7890",
  "0987",
  "9876",
  "8765",
  "7654",
  "6543",
  "5432",
  "4321",
  "3210",
  "2580",
  "0852",
  "1379",
  "9731",
  "1357",
  "2468",
  "0246",
  "1004",
  "1230",
  "1999",
  "2000",
  "2001",
  "2020",
  "2021",
  "2022",
  "2023",
  "2024",
  "2025",
  "2026",
  "2027",
  "2028",
  "2029",
]);

/**
 * Checks whether a 4-digit MPIN is easily guessed (repeating, sequential,
 * keypad column, or recent year). Used on account creation and MPIN updates;
 * existing accounts are not blocked from signing in so they can still update.
 */
export function isWeakMpin(rawMpin: string): boolean {
  const trimmed = rawMpin.trim();
  if (!MPIN_REGEX.test(trimmed)) return false;
  if (COMMON_WEAK_MPINS.has(trimmed)) return true;
  return WEAK_MPIN_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function isStrongMpin(rawMpin: string): boolean {
  const trimmed = rawMpin.trim();
  return MPIN_REGEX.test(trimmed) && !isWeakMpin(trimmed);
}
