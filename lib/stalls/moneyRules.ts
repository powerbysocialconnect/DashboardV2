/**
 * PixeoCommerce Stalls — Pure Payout Window, Token Hashing, Digital Path & EU Withdrawal Rules
 * (Zero Stripe/DB imports so client/unit tests can import safely.)
 */

import crypto from "crypto";
import { isEuCountry } from "./currencies";
import {
  DIGITAL_HOLD_DAYS,
  TRACKED_AUTO_RELEASE_DAYS,
  UNTRACKED_AUTO_RELEASE_DAYS,
  type ShippingSpeed,
} from "./shipping";

export { DIGITAL_HOLD_DAYS };
export const EU_WITHDRAWAL_WINDOW_DAYS = 14;
export const DEFAULT_TRACKED_MAX_DELIVERY_DAYS = 5;
export const STALL_DIGITAL_BUCKET = "stall-digital" as const;

export function generateBuyerAccessToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/**
 * Deterministic HMAC-based buyer order token derived from orderId and a server secret.
 * Allows transactional emails (receipt, posted, refunded) to link to `/stall-order/<id>?token=...`
 * without ever storing the raw token in the DB, Stripe metadata, or logs. Only its SHA-256 hash
 * is stored in `stall_order_tokens`, and email callers verify the derived token against that hash.
 */
export function deriveOrderBuyerToken(orderId: string, secret?: string): string | null {
  const key = (secret ?? process.env.STALL_ORDER_TOKEN_SECRET ?? process.env.STALL_CHAT_SECRET ?? "").trim();
  if (!orderId || key.length < 16) return null;
  return crypto
    .createHmac("sha256", key)
    .update(`stall-order-token:${orderId}`, "utf8")
    .digest("base64url");
}

export function hashBuyerAccessToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function verifyBuyerAccessTokenHash(rawToken: string, expectedHash: string): boolean {
  if (!rawToken || !expectedHash || !/^[0-9a-f]{64}$/i.test(expectedHash)) return false;
  const actualBuf = Buffer.from(hashBuyerAccessToken(rawToken), "hex");
  const expectedBuf = Buffer.from(expectedHash.toLowerCase(), "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/** Admin close/pause guard: B4a's helper is the single source of truth. */
export { isStallBlocked } from "./moderation";

/**
 * Matches Orion's B4a store-level payout freeze flag.
 */
export function isStorePayoutsFrozen(
  store: { payouts_frozen?: boolean | null } | null | undefined
): boolean {
  return Boolean(store?.payouts_frozen);
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Add UTC working days (Mon-Fri), preserving the exact UTC time of day. The day of posting is not counted:
 * Mon + 1 = Tue, Fri + 1 = Mon, Sat + 1 = Mon, Sun + 1 = Mon.
 * Bank holidays are intentionally not excluded; this small gap is accepted.
 */
export function addWorkingDaysUtc(base: Date, workingDays: number): Date {
  const count = Math.max(0, Math.round(workingDays));
  let ms = base.getTime();
  let remaining = count;
  while (remaining > 0) {
    ms += 24 * 60 * 60 * 1000;
    const dow = new Date(ms).getUTCDay();
    if (dow !== 0 && dow !== 6) remaining -= 1;
  }
  return new Date(ms);
}

/**
 * Extract the maximum expected delivery days from a carrier service label like "2–3 working days"
 * or "1 working day". Falls back to 2 (Express) or 5 (Standard).
 */
export function parseMaxDeliveryDays(
  daysLabel: string | null | undefined,
  speed?: ShippingSpeed | string | null
): number {
  if (typeof daysLabel === "string" && daysLabel.trim()) {
    const nums = daysLabel.match(/\d+/g)?.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0) ?? [];
    if (nums.length > 0) {
      return Math.min(30, Math.max(...nums));
    }
  }
  return speed === "Express" ? 2 : DEFAULT_TRACKED_MAX_DELIVERY_DAYS;
}

/**
 * Payout auto-release schedule (no carrier-tracking API at launch; sellers can NEVER self-declare delivery):
 * - Digital-only: paidAt + DIGITAL_HOLD_DAYS (7 calendar days)
 * - Tracked physical: shippedAt + expectedMaxDeliveryDays (UTC working days, Mon-Fri, no bank holidays) + TRACKED_AUTO_RELEASE_DAYS (7 calendar days)
 * - Untracked physical: shippedAt + expectedMaxDeliveryDays (UTC working days, Mon-Fri, no bank holidays) + UNTRACKED_AUTO_RELEASE_DAYS (7 calendar days)
 */
export function computeStallReleaseAt(input: {
  isDigitalOnly: boolean;
  tracked: boolean;
  paidAt?: Date | null;
  shippedAt?: Date | null;
  expectedMaxDeliveryDays?: number | null;
  speed?: ShippingSpeed | string | null;
}): Date | null {
  if (input.isDigitalOnly && input.paidAt) {
    return addDays(input.paidAt, DIGITAL_HOLD_DAYS);
  }
  if (input.shippedAt) {
    const maxDays =
      typeof input.expectedMaxDeliveryDays === "number" &&
      Number.isFinite(input.expectedMaxDeliveryDays) &&
      input.expectedMaxDeliveryDays > 0
        ? Math.min(30, Math.round(input.expectedMaxDeliveryDays))
        : parseMaxDeliveryDays(null, input.speed);
    const holdDays = input.tracked ? TRACKED_AUTO_RELEASE_DAYS : UNTRACKED_AUTO_RELEASE_DAYS;
    return addDays(addWorkingDaysUtc(input.shippedAt, maxDays), holdDays);
  }
  return null;
}

/**
 * Validates a private digital download path for a stall product.
 * Forces bucket 'stall-digital' (never encoded in the path), requires `${storeId}/` prefix,
 * and rejects path traversal (`..`), backslashes, null bytes, or leading slashes.
 */
export function validateStallDigitalFilePath(
  storeId: string,
  rawPath: string | null | undefined
): { ok: true; bucket: typeof STALL_DIGITAL_BUCKET; objectPath: string } | { ok: false; error: string } {
  const trimmed = (rawPath || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Digital file path is empty." };
  }
  if (!storeId || !/^[0-9a-f-]{36}$/i.test(storeId)) {
    return { ok: false, error: "Invalid store identifier." };
  }
  if (
    trimmed.startsWith("/") ||
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0")
  ) {
    return { ok: false, error: "Invalid digital file path." };
  }
  const requiredPrefix = `${storeId}/`;
  if (!trimmed.startsWith(requiredPrefix) || trimmed.length <= requiredPrefix.length) {
    return { ok: false, error: "Digital file path must be stored inside this stall's folder." };
  }
  const remainder = trimmed.slice(requiredPrefix.length);
  if (!remainder || remainder.startsWith("/") || remainder.includes("//")) {
    return { ok: false, error: "Invalid digital file path." };
  }
  return { ok: true, bucket: STALL_DIGITAL_BUCKET, objectPath: trimmed };
}

/**
 * The stock a cart or order line draws on: the item, or one variant of it. The dress in Clay / S and the
 * dress in Navy / S have separate stock.
 */
export const stockKey = (productId: string, variantId?: string | null) =>
  variantId ? `${productId}|${variantId}` : productId;

/**
 * Aggregate duplicate cart lines (same item, same variant) before checking stock to prevent oversell via split lines.
 */
export function aggregateCheckoutQuantities(
  items: Array<{ productId: string; variantId?: string | null; quantity: number }>
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const item of items) {
    if (!item.productId) continue;
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
    const key = stockKey(item.productId, item.variantId);
    totals.set(key, (totals.get(key) ?? 0) + qty);
  }
  return totals;
}

export function isEuWithdrawalEligible(input: {
  sellerType: string | null | undefined;
  buyerCountry: string | null | undefined;
  isDigitalOnly: boolean;
  digitalWaiverAcceptedAt: string | null | undefined;
  deliveredAt: string | null | undefined;
  status: string | null | undefined;
  paymentStatus?: string | null | undefined;
  withdrawalStatus: string | null | undefined;
  now?: Date;
}): boolean {
  if (input.paymentStatus !== undefined && input.paymentStatus !== "paid") return false;
  if (input.sellerType !== "trader") return false;
  if (!isEuCountry(input.buyerCountry)) return false;
  if (input.isDigitalOnly && input.digitalWaiverAcceptedAt) return false;
  if (input.status === "cancelled" || input.status === "refunded") return false;
  if (input.withdrawalStatus) return false;
  if (!input.deliveredAt) return true;
  const delivered = new Date(input.deliveredAt);
  if (Number.isNaN(delivered.getTime())) return false;
  const now = input.now ?? new Date();
  return now.getTime() <= addDays(delivered, EU_WITHDRAWAL_WINDOW_DAYS).getTime();
}
