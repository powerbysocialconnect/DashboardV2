import crypto from "node:crypto";

// Server only: uses node:crypto, so no browser component may import this file. Plain helpers stay in ./rules.

/**
 * Derived HMAC manage link token + SHA-256 hash for DB storage.
 */
function getManageTokenSecret(): string {
  const secret =
    process.env.BOOKING_MANAGE_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("BOOKING_MANAGE_TOKEN_SECRET must be configured in production");
  }
  return "pixeocommerce-local-dev-booking-manage-secret";
}

export function deriveManageToken(bookingId: string, version = 1, secret?: string): string {
  const key = secret ?? getManageTokenSecret();
  return crypto
    .createHmac("sha256", key)
    .update(`booking-manage-token:${bookingId}:${version}`)
    .digest("base64url");
}

export function hashManageToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function verifyManageTokenHash(token: string, expectedHash: string | null): boolean {
  if (!token || !expectedHash) return false;
  const computed = hashManageToken(token);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashClientIp(ip: string | null | undefined, secret?: string): string | null {
  if (!ip) return null;
  const cleaned = ip.split(",")[0]?.trim();
  if (!cleaned) return null;
  return crypto
    .createHmac("sha256", secret ?? getManageTokenSecret())
    .update(`booking-ip:${cleaned}`)
    .digest("hex");
}

export function generateBookingReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `BK-${code}`;
}
