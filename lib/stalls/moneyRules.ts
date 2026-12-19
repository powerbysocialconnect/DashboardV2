/**
 * PixeoCommerce Stalls — Pure Payout Window & EU 14-Day Withdrawal Rules
 * (Zero Stripe/DB imports so client/unit tests can import safely.)
 */

import { isEuCountry } from "./currencies";
import { TRACKED_AUTO_RELEASE_DAYS, UNTRACKED_AUTO_RELEASE_DAYS } from "./shipping";

export const EU_WITHDRAWAL_WINDOW_DAYS = 14;
export const DIGITAL_HOLD_DAYS = 2;

/**
 * Matches Orion's B4a helper (merge-trivial): true when an admin has paused or closed the stall.
 * Distinct from stall_open (the seller's own toggle).
 */
export function isStallBlocked(
  store: { stall_closed_at?: string | null; stall_paused?: boolean | null } | null | undefined
): boolean {
  if (!store) return false;
  return Boolean(store.stall_paused) || Boolean(store.stall_closed_at);
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

export function computeStallReleaseAt(input: {
  isDigitalOnly: boolean;
  tracked: boolean;
  paidAt?: Date | null;
  shippedAt?: Date | null;
  deliveredAt?: Date | null;
}): Date | null {
  if (input.isDigitalOnly && input.paidAt) {
    return addDays(input.paidAt, DIGITAL_HOLD_DAYS);
  }
  if (input.tracked && input.deliveredAt) {
    return addDays(input.deliveredAt, TRACKED_AUTO_RELEASE_DAYS);
  }
  if (!input.tracked && input.shippedAt) {
    return addDays(input.shippedAt, UNTRACKED_AUTO_RELEASE_DAYS);
  }
  return null;
}

export function isEuWithdrawalEligible(input: {
  sellerType: string | null | undefined;
  buyerCountry: string | null | undefined;
  isDigitalOnly: boolean;
  digitalWaiverAcceptedAt: string | null | undefined;
  deliveredAt: string | null | undefined;
  status: string | null | undefined;
  withdrawalStatus: string | null | undefined;
  now?: Date;
}): boolean {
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
