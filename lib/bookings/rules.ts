import crypto from "node:crypto";
import type { BookingDepositType, BookingPriceType, BookingStatus } from "./types";

/** Stripe minimum charge amounts in minor units by 3-letter ISO currency. */
const STRIPE_MIN_MINOR_BY_CURRENCY: Record<string, number> = {
  GBP: 30,
  USD: 50,
  EUR: 50,
  CAD: 50,
  AUD: 50,
  NZD: 50,
  PLN: 200,
};

export function getStripeMinimumMinor(currency: string): number {
  return STRIPE_MIN_MINOR_BY_CURRENCY[currency.toUpperCase()] ?? 50;
}

export interface PriceAndDepositResult {
  totalPriceMinor: number;
  depositAmountMinor: number;
  belowStripeMinimum: boolean;
  stripeMinimumMinor: number;
}

export function calculateBookingPriceAndDeposit(opts: {
  priceType: BookingPriceType;
  basePriceMinor: number;
  staffPriceOverrideMinor?: number | null;
  addonsPriceMinor: number[];
  depositType: BookingDepositType;
  depositValue: number;
  currency: string;
}): PriceAndDepositResult {
  const effectiveBase =
    opts.priceType === "free"
      ? 0
      : Math.max(0, opts.staffPriceOverrideMinor ?? opts.basePriceMinor);
  const addonsTotal = opts.addonsPriceMinor.reduce((acc, v) => acc + Math.max(0, v), 0);
  const totalPriceMinor = opts.priceType === "free" ? 0 : effectiveBase + addonsTotal;

  let depositAmountMinor = 0;
  if (totalPriceMinor > 0 && opts.depositType !== "none") {
    if (opts.depositType === "full") {
      depositAmountMinor = totalPriceMinor;
    } else if (opts.depositType === "fixed") {
      depositAmountMinor = Math.min(Math.max(0, opts.depositValue), totalPriceMinor);
    } else if (opts.depositType === "percent") {
      const pct = Math.min(100, Math.max(0, opts.depositValue));
      depositAmountMinor = Math.round((totalPriceMinor * pct) / 100);
    }
  }

  const stripeMinimumMinor = getStripeMinimumMinor(opts.currency);
  const belowStripeMinimum = depositAmountMinor > 0 && depositAmountMinor < stripeMinimumMinor;

  return {
    totalPriceMinor,
    depositAmountMinor,
    belowStripeMinimum,
    stripeMinimumMinor,
  };
}

export interface CancelPolicyEvaluation {
  canClientCancel: boolean;
  refundEligible: boolean;
  refundAmountMinor: number;
  reason: string;
}

/**
 * Evaluates whether a client can cancel and whether their paid deposit is refundable.
 * Anti-dodge rule: uses LEAST(original_starts_at, starts_at) so moving a booking later
 * cannot restore a lapsed free-cancellation window.
 */
export function evaluateClientCancellation(opts: {
  status: BookingStatus;
  startsAtMs: number;
  originalStartsAtMs: number;
  nowMs: number;
  cancelCutoffHours: number;
  paidAmountMinor: number;
  refundedAmountMinor: number;
}): CancelPolicyEvaluation {
  const remainingPaid = Math.max(0, opts.paidAmountMinor - opts.refundedAmountMinor);

  if (opts.status === "cancelled" || opts.status === "expired" || opts.status === "completed" || opts.status === "no_show") {
    return {
      canClientCancel: false,
      refundEligible: false,
      refundAmountMinor: 0,
      reason: "This booking can no longer be cancelled.",
    };
  }

  if (opts.status === "arrived") {
    return {
      canClientCancel: false,
      refundEligible: false,
      refundAmountMinor: 0,
      reason: "This appointment is already underway.",
    };
  }

  // Pending approval requests always refund in full if client cancels before owner approves
  if (opts.status === "pending_approval") {
    return {
      canClientCancel: true,
      refundEligible: remainingPaid > 0,
      refundAmountMinor: remainingPaid,
      reason:
        remainingPaid > 0
          ? "Your request has not been approved yet, so your full deposit will be refunded."
          : "Your booking request will be cancelled.",
    };
  }

  // Held (unpaid) bookings can be cancelled cleanly
  if (opts.status === "held") {
    return {
      canClientCancel: true,
      refundEligible: false,
      refundAmountMinor: 0,
      reason: "Your unpaid hold will be released.",
    };
  }

  // Confirmed booking: compare against LEAST(original_starts_at, starts_at)
  const effectiveStartMs = Math.min(opts.originalStartsAtMs, opts.startsAtMs);
  if (opts.nowMs >= opts.startsAtMs) {
    return {
      canClientCancel: false,
      refundEligible: false,
      refundAmountMinor: 0,
      reason: "This appointment has already started.",
    };
  }

  const cutoffMs = effectiveStartMs - Math.max(0, opts.cancelCutoffHours) * 3600000;
  const withinFreeWindow = opts.nowMs <= cutoffMs;

  if (remainingPaid === 0) {
    return {
      canClientCancel: true,
      refundEligible: false,
      refundAmountMinor: 0,
      reason: "No deposit was paid, so cancelling is free.",
    };
  }

  if (withinFreeWindow) {
    return {
      canClientCancel: true,
      refundEligible: true,
      refundAmountMinor: remainingPaid,
      reason: `You are cancelling within the free cancellation window (${opts.cancelCutoffHours}h notice), so your full deposit will be refunded.`,
    };
  }

  return {
    canClientCancel: true,
    refundEligible: false,
    refundAmountMinor: 0,
    reason: `This is within ${opts.cancelCutoffHours} hours of the appointment, so the deposit is non-refundable.`,
  };
}

export function evaluateClientReschedule(opts: {
  status: BookingStatus;
  startsAtMs: number;
  nowMs: number;
  rescheduleCutoffHours: number;
}): { canReschedule: boolean; reason: string } {
  if (opts.status !== "confirmed" && opts.status !== "pending_approval") {
    return { canReschedule: false, reason: "This booking cannot be moved." };
  }
  const cutoffMs = opts.startsAtMs - Math.max(0, opts.rescheduleCutoffHours) * 3600000;
  if (opts.nowMs > cutoffMs) {
    return {
      canReschedule: false,
      reason: `Bookings can only be moved at least ${opts.rescheduleCutoffHours} hours before the appointment.`,
    };
  }
  return { canReschedule: true, reason: "You can move this booking to another free time." };
}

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

export function formatMoneyMinor(minor: number, currency = "GBP"): string {
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(minor / 100);
  } catch {
    const major = (minor / 100).toFixed(minor % 100 === 0 ? 0 : 2);
    return `${currency.toUpperCase()} ${major}`;
  }
}

/**
 * Only show a "Refund owed" prompt when an automatic refund was supposed to start
 * but failed to create a refund row (`refund_not_started` event), there is still
 * unrefunded money, and no active pending/retryable refund row already covers it.
 * Never shows for late non-refundable client cancellations or owner cancels with refund_deposit=false.
 */
export function shouldShowRefundOwedBanner(opts: {
  paidAmountMinor: number;
  refundedAmountMinor: number;
  refunds: ReadonlyArray<{ status: string; retryable?: boolean }>;
  events: ReadonlyArray<{ event_type: string }>;
}): boolean {
  const unrefundedMinor = Math.max(0, opts.paidAmountMinor - opts.refundedAmountMinor);
  if (unrefundedMinor <= 0) return false;
  const hasActiveRefund = opts.refunds.some(
    (r) => r.status === "pending" || (r.status === "failed" && r.retryable)
  );
  if (hasActiveRefund) return false;
  return opts.events.some((ev) => ev.event_type === "refund_not_started");
}
