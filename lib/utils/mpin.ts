import { createHash } from "node:crypto";

/**
 * Expands a user's 4-digit MPIN + normalized email into a deterministic
 * 24-character credential so Supabase Auth's password rules are satisfied
 * transparently while the user only enters a 4-digit MPIN.
 */
export function deriveSupabasePasswordFromMpin(
  email: string,
  mpin: string
): string {
  const normalizedEmail = email.trim().toLowerCase();
  const digest = createHash("sha256")
    .update(`parokonek-mpin-v1:${normalizedEmail}:${mpin.trim()}`)
    .digest("hex")
    .slice(0, 16);
  return `PK#${mpin.trim()}!${digest}`;
}

