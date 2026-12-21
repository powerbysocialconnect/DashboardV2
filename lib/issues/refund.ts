/**
 * Sends an approved refund through Stripe. Safe to run again at any point: the database set the amount aside
 * first, Stripe calls carry fixed keys, and money already moved is looked up before anything new is created.
 *
 * Stall: the platform took the payment, so the platform refunds it, and takes the seller's part back from the
 * transfer if the payout already went out. Store: the shop's own Stripe account took it and refunds it.
 */
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { handleRefundEvent } from "@/lib/commerce/refund";
import { issueRpc, loadIssue, loadIssueOrder, type IssueRow, type LoadedOrder } from "./data";
import { hasOpenDispute } from "./disputes";
import { sendIssueEmail } from "./emails";
import { NOT_RECOVERED } from "./rules";

export type RefundOutcome =
  | { state: "refunded"; refundMinor: number }
  /** Stripe may or may not have done it yet. The daily job finishes it. */
  | { state: "processing" }
  /** Refused, and no money moved. The request is open again. */
  | { state: "failed"; message: string };

const DEFINITE = new Set([
  "StripeInvalidRequestError",
  "StripeCardError",
  "StripePermissionError",
  "StripeAuthenticationError",
]);
class Refused extends Error {}
/** Stripe understood and said no, as opposed to a lost connection where it may have worked. */
const isRefusal = (err: unknown) => err instanceof Refused || DEFINITE.has(String((err as { type?: unknown })?.type));
const messageOf = (err: unknown) => (err instanceof Error ? err.message : "Stripe error").slice(0, 400);

export async function executeIssueRefund(admin: SupabaseClient, requestId: string): Promise<RefundOutcome> {
  let request: IssueRow | null = null;
  let refund: Stripe.Refund | undefined;
  try {
    request = await loadIssue(admin, requestId);
    if (request?.status === "refunded") return { state: "refunded", refundMinor: request.refund_minor ?? 0 };
    if (request?.status !== "approved" || !request.refund_minor) return { state: "failed", message: "Nothing to refund." };
    const order = await loadIssueOrder(admin, request.order_id);
    if (!order) throw new Error("Order is missing");
    const paymentIntent = order.stripe_payment_intent_id;
    if (!paymentIntent) throw new Refused("This order has no card payment to refund.");
    const on = request.is_stall ? undefined : { stripeAccount: await storeAccount(admin, order.store_id) };

    refund = (await stripe.refunds.list({ payment_intent: paymentIntent, limit: 100 }, on)).data.find(
      (r) => r.metadata?.issue_request_id === requestId && r.status !== "failed" && r.status !== "canceled"
    );
    if (!refund) {
      if (order.payout_status === "disputed" || (await hasOpenDispute(admin, order))) throw new Refused("The buyer's bank is disputing this payment.");
      if (request.is_stall) await reverseSellerPart(admin, request, order);
      const created = await stripe.refunds.create(
        {
          payment_intent: paymentIntent,
          amount: request.refund_minor,
          reason: "requested_by_customer",
          metadata: { order_id: order.id, store_id: order.store_id, issue_request_id: request.id },
        },
        { ...on, idempotencyKey: `issue-refund:${request.id}:${request.refund_attempt}` }
      );
      if (created.status === "failed" || created.status === "canceled") throw new Refused("Stripe could not send the refund.");
      refund = created;
    }

    // Stripe's own running total, so every refund on this payment is counted exactly once.
    const { latest_charge: charge } = await stripe.paymentIntents.retrieve(paymentIntent, { expand: ["latest_charge"] }, on);
    if (!charge || typeof charge === "string") throw new Error("Stripe did not return the payment");

    if (!request.is_stall) {
      await handleRefundEvent(admin, {
        orderId: order.id,
        storeId: order.store_id,
        refundedAmount: Math.min(Number(order.total), charge.amount_refunded / 100),
        orderTotal: Number(order.total),
        stripeRefundId: refund.id,
        reason: "requested_by_customer",
        source: "dashboard",
      });
    }
    const done = await issueRpc(admin, "order_issue_finalize_refund", {
      p_request: request.id,
      p_refund_id: refund.id,
      p_charge_refunded_minor: charge.amount_refunded,
    });
    if (!done.ok) throw new Error(`finalize: ${done.code}`);
    if (!done.duplicate) {
      await sendIssueEmail(admin, request.id, "refunded");
      if (request.decided_role === "admin") await sendIssueEmail(admin, request.id, "settled");
    }
    return { state: "refunded", refundMinor: request.refund_minor };
  } catch (err) {
    console.error("[issue-refund] failed", requestId, messageOf(err));
    // Once the refund exists it can only go forward, whatever went wrong after it.
    if (!request || refund || !isRefusal(err)) return { state: "processing" };
    return giveBack(admin, request, messageOf(err));
  }
}

/**
 * True when the refund that brought this charge to its current total came from a refund request. Counted up
 * from the oldest, because the webhook can arrive after a newer refund was made.
 */
export async function isIssueRefund(charge: Stripe.Charge, stripeAccount?: string | null): Promise<boolean> {
  const { data } = await stripe.refunds.list({ charge: charge.id, limit: 100 }, stripeAccount ? { stripeAccount } : undefined);
  let total = 0;
  for (const refund of data.filter((r) => r.status !== "failed" && r.status !== "canceled").reverse()) {
    total += refund.amount;
    if (total === charge.amount_refunded) return Boolean(refund.metadata?.issue_request_id);
  }
  return false;
}

async function storeAccount(admin: SupabaseClient, storeId: string): Promise<string> {
  const { data, error } = await admin.from("stores").select("stripe_account_id").eq("id", storeId).maybeSingle();
  if (error) throw error;
  if (!data?.stripe_account_id) throw new Refused("The store is not connected to Stripe.");
  return data.stripe_account_id;
}

/** Takes the seller's part back when the payout already went out. Nothing to do while the money is still with us. */
async function reverseSellerPart(admin: SupabaseClient, request: IssueRow, order: LoadedOrder) {
  if (!order.stripe_transfer_id || request.stripe_transfer_reversal_id || !request.seller_deduction_minor) return;
  let reversalId: string | undefined;
  try {
    const past = await stripe.transfers.listReversals(order.stripe_transfer_id, { limit: 100 });
    reversalId = past.data.find((r) => r.metadata?.issue_request_id === request.id)?.id;
    if (!reversalId) {
      const transfer = await stripe.transfers.retrieve(order.stripe_transfer_id);
      const amount = Math.min(request.seller_deduction_minor, transfer.amount - transfer.amount_reversed);
      if (amount <= 0) return;
      const reversal = await stripe.transfers.createReversal(
        order.stripe_transfer_id,
        { amount, metadata: { order_id: order.id, issue_request_id: request.id } },
        { idempotencyKey: `issue-reversal:${request.id}:${request.refund_attempt}` }
      );
      reversalId = reversal.id;
    }
  } catch (err) {
    if (!isRefusal(err)) throw err;
    // A seller cannot spend the platform's money: when their part cannot be taken back, PixeoCommerce decides.
    if (request.decided_role !== "admin") throw new Refused(`${NOT_RECOVERED}: ${messageOf(err)}`);
    console.error("[issue-refund] seller part not recovered; PixeoCommerce decided to refund anyway", request.id);
    await admin.from("order_issue_events").insert({
      request_id: request.id,
      actor_role: "system",
      kind: "seller_part_not_recovered",
      note: messageOf(err),
      audience: "admin",
    });
    return;
  }
  request.stripe_transfer_reversal_id = reversalId;
  const { error } = await admin
    .from("order_issue_requests")
    .update({ stripe_transfer_reversal_id: reversalId, updated_at: new Date().toISOString() })
    .eq("id", request.id);
  if (error) throw error;
}

async function giveBack(admin: SupabaseClient, request: IssueRow, reason: string): Promise<RefundOutcome> {
  try {
    const res = await issueRpc(admin, "order_issue_fail_refund", {
      p_request: request.id,
      p_error: reason,
      p_escalate: request.is_stall && request.decided_role !== "admin",
    });
    if (res.ok) {
      if (res.status === "escalated") await sendIssueEmail(admin, request.id, "escalated");
      return { state: "failed", message: "The refund could not be sent, so no money has moved." };
    }
    if (res.code === "reversed") {
      // The seller's part is already back with us, so the refund has to go forward. A person needs to look.
      const { error } = await admin.from("order_issue_requests").update({ refund_error: reason }).eq("id", request.id);
      if (error) throw error;
      // Tried again every day, but only news is worth an email.
      if (request.refund_error !== reason) await sendIssueEmail(admin, request.id, "stuck");
    }
  } catch (err) {
    console.error("[issue-refund] could not record the failure", request.id, messageOf(err));
  }
  return { state: "processing" };
}
