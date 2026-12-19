/**
 * PixeoCommerce Stalls — Server-Side Money Engine (Batch 2)
 *
 * Separate charges and transfers:
 * - Buyer pays into PixeoCommerce's platform balance via Stripe Checkout.
 * - Payout is held until buyer taps "All good", or 2 days after tracked delivery,
 *   or UNTRACKED_AUTO_RELEASE_DAYS (7) after untracked dispatch, or 2 days for digital.
 * - Seller fee is 0%: transfer amount = item subtotal + postage (seller_payout_minor).
 * - Refunds on upheld claims & seller cancellations refund 100% including 100% of Buyer Protection.
 * - Chargebacks after payout reverse the Stripe Transfer (or mark for recovery from next payouts).
 * - Never call held payouts "escrow".
 */

import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { normalizeStallCurrency } from "./currencies";
export {
  addDays,
  computeStallReleaseAt,
  DIGITAL_HOLD_DAYS,
  EU_WITHDRAWAL_WINDOW_DAYS,
  isEuWithdrawalEligible,
} from "./moneyRules";

export function generateBuyerAccessToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export interface PayoutReleaseResult {
  ok: boolean;
  transferId?: string;
  skipped?: boolean;
  error?: string;
}

/**
 * Release a held stall order payout to the seller's Stripe Connect Express account.
 * Safe to call from buyer "All good", cron auto-release, or admin dispute resolution.
 */
export async function releaseStallOrderPayout(
  admin: SupabaseClient,
  orderId: string,
  options: { allowFromFrozen?: boolean } = {}
): Promise<PayoutReleaseResult> {
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, store_id, is_stall_order, currency, seller_payout_minor, payout_status, stripe_payment_intent_id, stripe_transfer_id, problem_reported_at, withdrawal_requested_at"
    )
    .eq("id", orderId)
    .maybeSingle();

  if (error || !order) return { ok: false, error: "Order not found." };
  if (!order.is_stall_order) return { ok: false, error: "Not a stall order." };
  if (order.payout_status === "released" && order.stripe_transfer_id) {
    return { ok: true, transferId: order.stripe_transfer_id, skipped: true };
  }
  const allowedStatuses = options.allowFromFrozen ? ["held", "frozen"] : ["held"];
  if (!order.payout_status || !allowedStatuses.includes(order.payout_status)) {
    return { ok: false, error: `Order payout cannot be released from status '${order.payout_status}'.` };
  }
  if (!options.allowFromFrozen && (order.problem_reported_at || order.withdrawal_requested_at)) {
    return { ok: false, error: "Order has an open problem or withdrawal request." };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, stripe_account_id, stripe_payouts_enabled")
    .eq("id", order.store_id)
    .maybeSingle();

  if (!store?.stripe_account_id) {
    return { ok: false, error: "Seller has not connected a Stripe Express account." };
  }

  const amountMinor = Math.max(0, Math.round(Number(order.seller_payout_minor || 0)));
  if (amountMinor <= 0) {
    return { ok: false, error: "Seller payout amount is zero." };
  }

  const currency = normalizeStallCurrency(order.currency).toLowerCase();
  let sourceTransaction: string | undefined;
  if (order.stripe_payment_intent_id && stripe) {
    try {
      const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
      if (typeof pi.latest_charge === "string") {
        sourceTransaction = pi.latest_charge;
      }
    } catch {
      // Fall back to standard platform-balance transfer if charge lookup fails in test mode.
    }
  }

  const transfer = await stripe.transfers.create(
    {
      amount: amountMinor,
      currency,
      destination: store.stripe_account_id,
      transfer_group: `stall_order_${order.id}`,
      ...(sourceTransaction ? { source_transaction: sourceTransaction } : {}),
      metadata: {
        order_id: order.id,
        store_id: order.store_id,
        platform: "PixeoCommerce Stalls",
      },
    },
    { idempotencyKey: `stall_payout_${order.id}` }
  );

  await admin
    .from("orders")
    .update({
      payout_status: "released",
      stripe_transfer_id: transfer.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  return { ok: true, transferId: transfer.id };
}

export interface StallRefundResult {
  ok: boolean;
  refundId?: string;
  transferReversalId?: string | null;
  error?: string;
}

/**
 * Full refund of a stall order from held funds — ALWAYS refunds 100% including
 * 100% of the Buyer Protection fee on upheld claims and seller cancellations.
 * If payout was already transferred, reverses the transfer too.
 */
export async function refundStallOrder(
  admin: SupabaseClient,
  orderId: string,
  reason: string
): Promise<StallRefundResult> {
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, store_id, is_stall_order, total, payout_status, stripe_payment_intent_id, stripe_transfer_id, stripe_transfer_reversal_id"
    )
    .eq("id", orderId)
    .maybeSingle();

  if (error || !order) return { ok: false, error: "Order not found." };
  if (!order.is_stall_order) return { ok: false, error: "Not a stall order." };
  if (order.payout_status === "refunded") {
    return { ok: true, transferReversalId: order.stripe_transfer_reversal_id ?? null };
  }

  let transferReversalId: string | null = order.stripe_transfer_reversal_id ?? null;
  if (order.stripe_transfer_id && !transferReversalId) {
    try {
      const reversal = await stripe.transfers.createReversal(
        order.stripe_transfer_id,
        { metadata: { order_id: order.id, reason: reason.slice(0, 200) } },
        { idempotencyKey: `stall_reversal_${order.id}` }
      );
      transferReversalId = reversal.id;
    } catch (err) {
      console.error("[stall-refund] Transfer reversal failed (recover from next payouts):", err);
    }
  }

  let refundId: string | undefined;
  if (order.stripe_payment_intent_id) {
    const refund = await stripe.refunds.create(
      {
        payment_intent: order.stripe_payment_intent_id,
        reason: "requested_by_customer",
        metadata: {
          order_id: order.id,
          includes_buyer_protection_100pct: "true",
          reason: reason.slice(0, 200),
        },
      },
      { idempotencyKey: `stall_refund_${order.id}` }
    );
    refundId = refund.id;
  }

  const now = new Date().toISOString();
  await admin
    .from("orders")
    .update({
      status: "refunded",
      payment_status: "refunded",
      refund_status: "refunded",
      refunded_amount: order.total,
      refunded_at: now,
      cancelled_at: now,
      cancel_reason: reason.slice(0, 400),
      payout_status: "refunded",
      stripe_transfer_reversal_id: transferReversalId,
      updated_at: now,
    })
    .eq("id", order.id);

  return { ok: true, refundId, transferReversalId };
}
