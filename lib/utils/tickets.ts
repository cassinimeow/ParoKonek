import { randomBytes } from "crypto";
import QRCode from "qrcode";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Generates an unguessable random ticket code encoding zero personal data (RA 10173).
 * Format: PKT-XXXX-XXXX-XXXX (12 random base-32 chars = 60 bits of entropy).
 */
export function generateRandomTicketCode(): string {
  const bytes = randomBytes(12);
  let chars = "";
  for (let i = 0; i < 12; i += 1) {
    chars += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `PKT-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/**
 * Renders a crisp high-contrast PNG data URL encoding ONLY the random ticket code.
 */
export async function generateQrDataUrl(ticketCode: string): Promise<string> {
  return QRCode.toDataURL(ticketCode, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 260,
  });
}
