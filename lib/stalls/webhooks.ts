/**
 * PixeoCommerce Stalls — Stripe Webhook Handlers (Batch 2, Hardened)
 *
 * - checkout.session.completed / async_payment_succeeded:
 *   Only marks paid when session.payment_status === 'paid', atomically claims pending -> paid,
 *   verifies digital billing country, decrements stock atomically (auto-refunding on oversell),
 *   and marks accepted offers used.
 * - checkout.session.expired / async_payment_failed:
 *   Marks pending stall order expired/failed and releases reserved offers.
 * - charge.refunded:
 *   Marks stall order payout_status = 'refunded'.
 * - Connect account.updated & charge.dispute.{created,closed,funds_withdrawn}:
 *   Syncs account flags and updates dispute state without ever overwriting 'refunded'.
 */

import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import {
  aggregateCheckoutQuantities,
  computeStallReleaseAt,
  DIGITAL_HOLD_DAYS,
  refundStallOrder,
  releaseStallOrderPayout,
  restoreStallOrderStock,
  unreversedAmount,
} from "./money";
import { NOT_RECOVERED } from "@/lib/issues/rules";
import { isNoHoldStall } from "./noHold";
import { markOfferUsed, releaseReservedOffer } from "./offers";
import { redeemStallDiscountSlot, releaseStallDiscountSlot } from "./discounts";
import { isIssueRefund } from "@/lib/issues/refund";
import { sendStallDisputeEmail } from "./emailTriggers";
import {
  sendStallNewOrderEmails,
  sendStallOrderRefundedEmail,
  type StallOrderEmailDeps,
} from "./orderEmails";

export const AUTO_REFUND_FAILED_PREFIX = "auto-refund failed";

interface StallOrderProductLine {
  product_id?: string;
  /** Set when the buyer picked a Colour / Size: that variant's stock is taken. */
  variant_id?: string;
  quantity?: number;
  stock_decremented?: boolean;
  [key: string]: unknown;
}

export function hasPendingStockDecrement(products: unknown): boolean {
  if (!Array.isArray(products)) return false;
  return (products as StallOrderProductLine[]).some(
    (item) => Boolean(item?.product_id) && item.stock_decremented !== true
  );
}

/**
 * Atomically decrements stock for any line items not yet marked `stock_decremented: true`,
 * persists the marker on `orders.products`, and auto-refunds (or freezes) on oversell.
 * Safe to invoke on webhook retry or cron reconcile if a crash happened after the paid claim.
 */
export async function reconcileStallOrderStock(
  supabase: SupabaseClient,
  order: { id: string; store_id: string; products: unknown },
  offerId: string | null = null
): Promise<{ ok: boolean; oversold?: boolean; alreadyDone?: boolean }> {
  const items = Array.isArray(order.products) ? (order.products as StallOrderProductLine[]) : [];
  const pendingItems = items.filter(
    (item) => Boolean(item?.product_id) && item.stock_decremented !== true
  );
  if (pendingItems.length === 0) {
    return { ok: true, alreadyDone: true };
  }

  const quantities = aggregateCheckoutQuantities(
    pendingItems.map((item) => ({
      productId: item.product_id!,
      variantId: item.variant_id,
      quantity: Number(item.quantity || 1),
    }))
  );

  const decremented: Array<{ productId: string; variantId?: string; qty: number }> = [];
  let oversold = false;
  let failed = false;

  for (const [key, qty] of quantities.entries()) {
    const [productId, variantId] = key.split("|");
    if (variantId) {
      // Takes the variant's stock and keeps the item total in step, in one statement.
      const { data: ok, error } = await supabase.rpc("decrement_variant_stock_atomic", {
        p_product_id: productId,
        p_variant_id: variantId,
        p_qty: qty,
      });
      if (error) {
        // Not a sell-out: put everything back and leave the order unmarked, so the reconcile job tries again.
        console.error(`[stall-webhook] decrement_variant_stock_atomic failed for ${variantId} (-${qty}):`, error.message);
        failed = true;
        break;
      }
      if (ok !== true) {
        oversold = true;
        break;
      }
      decremented.push({ productId, variantId, qty });
      continue;
    }
    const { data: ok, error: rpcErr } = await supabase.rpc("decrement_product_stock_atomic", {
      p_product_id: productId,
      p_qty: qty,
    });
    if (!rpcErr) {
      if (ok === true) {
        decremented.push({ productId, qty });
      } else {
        oversold = true;
        break;
      }
    } else {
      const { data: prod } = await supabase
        .from("products")
        .select("id, stock")
        .eq("id", productId)
        .maybeSingle();
      if (!prod || typeof prod.stock !== "number" || prod.stock < qty) {
        oversold = true;
        break;
      }
      const { data: updatedProd } = await supabase
        .from("products")
        .update({ stock: prod.stock - qty })
        .eq("id", productId)
        .gte("stock", qty)
        .select("id")
        .maybeSingle();
      if (!updatedProd) {
        oversold = true;
        break;
      }
      decremented.push({ productId, qty });
    }
  }

  if (oversold || failed) {
    for (const d of decremented) {
      const fn = d.variantId ? "increment_variant_stock_atomic" : "increment_product_stock_atomic";
      const { error: incErr } = await supabase.rpc(fn, {
        p_product_id: d.productId,
        ...(d.variantId ? { p_variant_id: d.variantId } : {}),
        p_qty: d.qty,
      });
      if (incErr) {
        console.error(`[stall-webhook] ${fn} failed for ${d.variantId ?? d.productId} (+${d.qty}):`, incErr.message);
      }
    }
    if (failed) return { ok: false };
    await attemptAutoRefundOrFreeze(
      supabase,
      order.id,
      "Automatic 100% refund: item sold out while checkout was completing"
    );
    if (offerId) {
      await releaseReservedOffer(supabase, {
        offerId,
        storeId: order.store_id,
        orderId: order.id,
      }).catch(() => {});
    }
    await releaseStallDiscountSlot(supabase, order.id).catch(() => {});
    return { ok: false, oversold: true };
  }

  const markedProducts = items.map((item) =>
    item?.product_id ? { ...item, stock_decremented: true } : item
  );
  await supabase
    .from("orders")
    .update({
      products: markedProducts,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  return { ok: true };
}

async function attemptAutoRefundOrFreeze(
  supabase: SupabaseClient,
  orderId: string,
  reason: string
): Promise<boolean> {
  try {
    const res = await refundStallOrder(supabase, orderId, reason);
    if (res.ok) return true;
    throw new Error(res.error || "Refund returned not ok");
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[stall-webhook] Auto-refund failed for order ${orderId}:`, errMsg);
    const now = new Date().toISOString();
    await supabase
      .from("orders")
      .update({
        payout_status: "frozen",
        problem_reported_at: now,
        problem_reason: `${AUTO_REFUND_FAILED_PREFIX}: ${reason.slice(0, 220)}`,
        updated_at: now,
      })
      .eq("id", orderId)
      .neq("payout_status", "refunded");
    return false;
  }
}

/** Pays the seller right after payment. A refusal leaves the order "held" for the daily job and never fails the webhook. */
async function releaseNoHoldPayout(supabase: SupabaseClient, orderId: string): Promise<void> {
  try {
    const res = await releaseStallOrderPayout(supabase, orderId);
    if (!res.ok) console.error(`[stall-webhook] Payout for order ${orderId} did not go out, the daily job retries it:`, res.error);
  } catch (err) {
    console.error(
      `[stall-webhook] Payout for order ${orderId} did not go out, the daily job retries it:`,
      err instanceof Error ? err.message : err
    );
  }
}

export async function handleStallCheckoutCompleted(
  supabase: SupabaseClient,
  session: Stripe.Checkout.Session,
  options?: { emailDeps?: StallOrderEmailDeps }
): Promise<boolean> {
  if (session.metadata?.is_stall_order !== "true" || !session.metadata?.order_id) {
    return false;
  }

  // Should-Fix (b): Only mark paid when Stripe confirms payment_status === 'paid'.
  if (session.payment_status !== "paid") {
    return true;
  }

  const orderId = session.metadata.order_id;
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select(
      "id, store_id, status, payment_status, payout_status, problem_reason, products, buyer_country, buyer_state, offer_id, stall_discount_id"
    )
    .eq("id", orderId)
    .maybeSingle();

  if (orderError) {
    console.error(`[stall-webhook] Failed to load order ${orderId}:`, orderError.message);
    throw new Error(`Failed to load stall order ${orderId}: ${orderError.message}`);
  }

  if (!order) return true;

  const now = new Date();
  const isDigitalOnly = session.metadata.is_digital_only === "true";
  const noHold = isNoHoldStall(order.store_id);
  // Without a hold the payout is due now, so the daily job retries it if the attempt below fails.
  const releaseAt = noHold
    ? now
    : computeStallReleaseAt({
        isDigitalOnly,
        tracked: !isDigitalOnly,
        paidAt: now,
      });

  const shippingAddr =
    session.collected_information?.shipping_details?.address ??
    session.customer_details?.address ??
    null;
  const billingCountry = (session.customer_details?.address?.country || "").toUpperCase().slice(0, 2);
  const claimedCountry = (session.metadata.buyer_country || order.buyer_country || "GB")
    .toUpperCase()
    .slice(0, 2);
  const buyerCountry = (shippingAddr?.country || billingCountry || claimedCountry).toUpperCase().slice(0, 2);
  const buyerState =
    buyerCountry === "US"
      ? (shippingAddr?.state || session.metadata.buyer_state || order.buyer_state || "")
          .toUpperCase()
          .slice(0, 2) || null
      : null;

  const taxMinor = Math.max(0, Math.round(Number(session.total_details?.amount_tax ?? 0)));
  const totalMajor =
    typeof session.amount_total === "number" ? session.amount_total / 100 : undefined;

  // Must-Fix 6: Atomic conditional claim — use plain .eq() filters instead of
  // .or("...,and(...)") because PostgREST generates an invalid `orders.payment_status`
  // reference on UPDATE when .or() contains a nested and().
  const paidUpdate = {
    status: "paid",
    payment_status: "paid",
    payout_status: "held",
    stripe_payment_intent_id: paymentIntentId,
    tax_minor: taxMinor,
    tax: taxMinor / 100,
    ...(totalMajor !== undefined ? { total: totalMajor } : {}),
    buyer_country: buyerCountry,
    buyer_state: buyerState,
    address: shippingAddr
      ? {
          name:
            session.collected_information?.shipping_details?.name ||
            session.customer_details?.name ||
            null,
          email: session.customer_details?.email || null,
          ...shippingAddr,
        }
      : session.customer_details
      ? {
          name: session.customer_details.name || null,
          email: session.customer_details.email || null,
        }
      : null,
    fulfillment_status: isDigitalOnly ? "delivered" : "unfulfilled",
    ...(isDigitalOnly ? { delivered_at: now.toISOString() } : {}),
    ...(releaseAt
      ? {
          release_at: releaseAt.toISOString(),
          ...(!noHold && isDigitalOnly ? { payout_hold_days: DIGITAL_HOLD_DAYS } : {}),
        }
      : {}),
    updated_at: now.toISOString(),
  };

  let { data: claimed, error: claimError } = await supabase
    .from("orders")
    .update(paidUpdate)
    .eq("id", orderId)
    .eq("payment_status", "pending")
    .select("id")
    .maybeSingle();

  if (claimError) {
    console.error(`[stall-webhook] Failed to claim order ${orderId} as paid:`, claimError.message);
    throw new Error(`Failed to claim stall order ${orderId} as paid: ${claimError.message}`);
  }

  if (!claimed) {
    const retryClaim = await supabase
      .from("orders")
      .update(paidUpdate)
      .eq("id", orderId)
      .eq("payment_status", "paid")
      .eq("payout_status", "pending")
      .select("id")
      .maybeSingle();

    if (retryClaim.error) {
      console.error(`[stall-webhook] Failed to claim order ${orderId} as paid:`, retryClaim.error.message);
      throw new Error(`Failed to claim stall order ${orderId} as paid: ${retryClaim.error.message}`);
    }
    claimed = retryClaim.data;
  }

  const offerId = session.metadata?.offer_id || (order.offer_id as string | null) || null;

  if (!claimed) {
    // Must-Fix 1: If a prior webhook run claimed paid and froze due to a failed auto-refund,
    // safely re-run the idempotent refund on retry without repeating stock restore.
    if (
      order.payment_status === "paid" &&
      order.payout_status === "frozen" &&
      typeof order.problem_reason === "string" &&
      order.problem_reason.startsWith(AUTO_REFUND_FAILED_PREFIX)
    ) {
      const retryReason =
        order.problem_reason.slice(AUTO_REFUND_FAILED_PREFIX.length).replace(/^:\s*/, "") ||
        "Automatic refund retry";
      await attemptAutoRefundOrFreeze(supabase, orderId, retryReason);
      if (offerId) {
        await releaseReservedOffer(supabase, {
          offerId,
          storeId: order.store_id,
          orderId,
        }).catch(() => {});
      }
      return true;
    }

    // Reconcile stock decrement if a previous webhook run crashed between claiming paid and marking stock_decremented.
    if (order.payment_status === "paid" && order.payout_status === "held") {
      if (hasPendingStockDecrement(order.products)) {
        const retryStock = await reconcileStallOrderStock(supabase, order, offerId);
        if (!retryStock.ok) return true;
      }
      // Safe on retry: deterministic idempotency keys deliver a lost email once without duplicating a sent one.
      await sendStallNewOrderEmails(
        supabase,
        {
          orderId,
          buyerEmail: session.customer_details?.email ?? null,
          buyerName:
            session.collected_information?.shipping_details?.name ||
            session.customer_details?.name ||
            null,
        },
        options?.emailDeps
      );
      if (noHold) await releaseNoHoldPayout(supabase, orderId);
    }
    return true;
  }

  // Should-Fix (e): For digital-only orders, verify billing country matches claimed country (and is GB at launch).
  if (isDigitalOnly && (!billingCountry || billingCountry !== claimedCountry || billingCountry !== "GB")) {
    await attemptAutoRefundOrFreeze(
      supabase,
      orderId,
      `Automatic refund: billing country (${billingCountry || "unknown"}) does not match eligible country (${claimedCountry})`
    );
    if (offerId) {
      await releaseReservedOffer(supabase, {
        offerId,
        storeId: order.store_id,
        orderId,
      }).catch(() => {});
    }
    await releaseStallDiscountSlot(supabase, orderId).catch(() => {});
    return true;
  }

  // Must-Fix 6 & Tidy (d): Decrement stock atomically and persist stock_decremented marker on orders.products.
  const stockRes = await reconcileStallOrderStock(supabase, order, offerId);
  if (!stockRes.ok) {
    return true;
  }

  // Count a stall discount code use ONLY after payment succeeded and stock was claimed (idempotent).
  const stallDiscountId =
    session.metadata?.stall_discount_id ||
    (order as { stall_discount_id?: string | null }).stall_discount_id ||
    null;
  if (stallDiscountId) {
    await redeemStallDiscountSlot(supabase, orderId).catch((err) => {
      console.warn("[stall-webhook] redeemStallDiscountSlot failed:", err);
    });
  }

  if (offerId) {
    try {
      const marked = await markOfferUsed(supabase, {
        offerId,
        storeId: order.store_id,
        itemId: session.metadata?.offer_item_id || undefined,
      });
      if (!marked) {
        console.warn(
          `[stall-webhook] markOfferUsed returned false for order ${orderId}, offer ${offerId}`
        );
      }
    } catch (err) {
      console.warn("[stall-webhook] markOfferUsed failed:", err);
    }
  }

  // Send buyer receipt + seller alert ONLY after payment is claimed and stock succeeded.
  await sendStallNewOrderEmails(
    supabase,
    {
      orderId,
      buyerEmail: session.customer_details?.email ?? null,
      buyerName:
        session.collected_information?.shipping_details?.name ||
        session.customer_details?.name ||
        null,
    },
    options?.emailDeps
  );

  // Last, so nothing above depends on it: stock is taken and an oversold order has already returned.
  if (noHold) await releaseNoHoldPayout(supabase, orderId);

  return true;
}

export async function handleStallCheckoutExpired(
  supabase: SupabaseClient,
  session: Stripe.Checkout.Session
): Promise<boolean> {
  if (session.metadata?.is_stall_order !== "true" || !session.metadata?.order_id) {
    return false;
  }

  const orderId = session.metadata.order_id;
  const { data: order } = await supabase
    .from("orders")
    .select("id, store_id, status, payment_status, offer_id")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return true;

  if (order.status === "pending" && order.payment_status !== "paid") {
    await supabase
      .from("orders")
      .update({
        status: "expired",
        payment_status: "failed",
        payout_status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id)
      .eq("status", "pending");
  }

  const offerId = session.metadata?.offer_id || (order.offer_id as string | null) || null;
  if (order.payment_status !== "paid") {
    await releaseStallDiscountSlot(supabase, order.id).catch(() => {});
  }
  if (offerId && order.payment_status !== "paid") {
    try {
      await releaseReservedOffer(supabase, {
        offerId,
        storeId: order.store_id,
        orderId: order.id,
      });
    } catch (err) {
      console.warn("[stall-webhook] releaseReservedOffer failed:", err);
    }
  }

  return true;
}

/**
 * Must-Fix 3 & Should-Fix (i): Handle both full and partial refunds on stall charges.
 * Full refund -> marks order & payout 'refunded'.
 * Partial refund -> records partial refund and freezes payout for admin review without marking whole order refunded.
 */
export async function handleStallChargeRefunded(
  supabase: SupabaseClient,
  charge: Stripe.Charge,
  options?: {
    emailDeps?: StallOrderEmailDeps;
    stripeAccount?: string | null;
    checkIsIssueRefund?: (charge: Stripe.Charge, stripeAccount?: string | null) => Promise<boolean>;
  }
): Promise<boolean> {
  const paymentIntentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id ?? null;
  if (!paymentIntentId) return false;

  const { data: order } = await supabase
    .from("orders")
    .select("id, is_stall_order, total, payout_status, issue_refunded_minor")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .eq("is_stall_order", true)
    .maybeSingle();

  if (!order) return false;

  const amountMinor = Math.max(0, Math.round(Number(charge.amount ?? 0)));
  const amountRefundedMinor = Math.max(0, Math.round(Number(charge.amount_refunded ?? 0)));
  const isFullRefund =
    charge.refunded === true || (amountMinor > 0 && amountRefundedMinor >= amountMinor);
  const refundedMajor =
    amountRefundedMinor > 0 ? amountRefundedMinor / 100 : Number(order.total || 0);
  const now = new Date().toISOString();

  if (isFullRefund) {
    await supabase
      .from("orders")
      .update({
        payout_status: "refunded",
        payment_status: "refunded",
        status: "refunded",
        refund_status: "refunded",
        refunded_amount: refundedMajor,
        refunded_at: now,
        updated_at: now,
      })
      .eq("id", order.id);

    const restockRes = await restoreStallOrderStock(supabase, order.id);
    if (!restockRes.ok) {
      // Throw so the webhook route rolls back the dedup claim and Stripe retries the failed restock.
      // Lines that already succeeded remain stock_decremented=false; the refunded email is idempotent.
      throw new Error(
        `[stall-webhook] Failed to restore stock for refunded order ${order.id}`
      );
    }

    // A full refund made through a buyer's refund request already sent sendIssueEmail(..., "refunded").
    let fromIssueRefund = false;
    if (Number(order.issue_refunded_minor || 0) > 0) {
      try {
        fromIssueRefund = await (options?.checkIsIssueRefund ?? isIssueRefund)(charge, options?.stripeAccount);
      } catch (err) {
        console.warn("[stall-webhook] isIssueRefund check failed for order", order.id, err instanceof Error ? err.message : "unknown");
      }
    }

    if (!fromIssueRefund) {
      await sendStallOrderRefundedEmail(
        supabase,
        {
          orderId: order.id,
          refundAmount: refundedMajor,
          refundId: charge.refunds?.data?.[0]?.id ?? null,
        },
        options?.emailDeps
      );
    }
  } else if (amountRefundedMinor > 0 && amountRefundedMinor <= Number(order.issue_refunded_minor || 0)) {
    // Our own part refund from a refund request: that code already took it off the payout and records it.
    return true;
  } else if (amountRefundedMinor > 0) {
    // Tidy (c): Only freeze 'held' payouts; for 'released'/'releasing' (or other non-held states),
    // preserve payout_status and flag for admin review.
    const formattedAmount = (amountRefundedMinor / 100).toFixed(2);
    const shouldFreeze = order.payout_status === "held";
    const shouldFlag = order.payout_status !== "refunded";
    await supabase
      .from("orders")
      .update({
        refund_status: "partial",
        refunded_amount: refundedMajor,
        refunded_at: now,
        ...(shouldFreeze ? { payout_status: "frozen" } : {}),
        ...(shouldFlag
          ? {
              problem_reported_at: now,
              problem_reason: shouldFreeze
                ? `Partial refund issued (${formattedAmount}) — payout frozen for admin review`
                : `Partial refund issued (${formattedAmount}) while payout '${order.payout_status}' — admin review required`,
            }
          : {}),
        updated_at: now,
      })
      .eq("id", order.id);
  }

  return true;
}

/**
 * Should-Fix (a): Sync Connect Express account flags from account.updated webhook.
 */
export async function handleStallConnectAccountUpdated(
  supabase: SupabaseClient,
  account: Stripe.Account
): Promise<boolean> {
  if (!account.id) return false;

  const { data: store } = await supabase
    .from("stores")
    .select("id, seller_type, trader_kind, trader_verified_at, trader_business_name, trader_business_address, business_contact")
    .eq("stripe_account_id", account.id)
    .maybeSingle();

  if (!store) return false;

  const chargesEnabled = Boolean(account.charges_enabled);
  const payoutsEnabled = Boolean(account.payouts_enabled);
  const detailsSubmitted = Boolean(account.details_submitted);
  const ready = chargesEnabled && payoutsEnabled;
  const biz = (store.business_contact && typeof store.business_contact === "object"
    ? store.business_contact
    : {}) as Record<string, unknown>;

  const autoVerifyIndividual =
    ready && store.seller_type === "trader" && store.trader_kind === "individual" && !store.trader_verified_at;

  await supabase
    .from("stores")
    .update({
      stripe_charges_enabled: chargesEnabled,
      stripe_payouts_enabled: payoutsEnabled,
      stripe_details_submitted: detailsSubmitted,
      stripe_connected: ready,
      ...(autoVerifyIndividual
        ? {
            trader_verified_at: new Date().toISOString(),
            ...(!store.trader_business_name && typeof biz.businessName === "string" && biz.businessName.trim()
              ? { trader_business_name: biz.businessName.trim() }
              : {}),
            ...(!store.trader_business_address && typeof biz.address === "string" && biz.address.trim()
              ? { trader_business_address: biz.address.trim() }
              : {}),
          }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", store.id);

  return true;
}

/** Stripe's closing statuses. Only "lost" means the buyer's bank took the money. */
const CLOSED_DISPUTE_STATUSES = ["won", "lost", "warning_closed", "prevented"];

type DisputedOrder = {
  id: string;
  store_id: string;
  payout_status: string | null;
  stripe_transfer_id: string | null;
  stripe_transfer_reversal_id: string | null;
  issue_seller_deduction_minor?: number | null;
  lost_dispute_id?: string | null;
  problem_reported_at?: string | null;
  problem_reason?: string | null;
  dispute_prior_state?: PriorState | null;
};

/** What a dispute interrupted, so an order that survives one goes back exactly where it was. */
type PriorState = { payout_status: string | null; problem_reported_at: string | null; problem_reason: string | null };

const priorState = (order: DisputedOrder): PriorState => ({
  payout_status: order.payout_status,
  problem_reported_at: order.problem_reported_at ?? null,
  problem_reason: order.problem_reason ?? null,
});

/** The reason this file writes while a dispute holds an order. Anything else was added by someone else. */
const isDisputeReason = (reason: string | null | undefined) => (reason ?? "").startsWith("Stripe dispute");

async function findDisputedOrder(supabase: SupabaseClient, dispute: Stripe.Dispute): Promise<DisputedOrder | null> {
  const paymentIntentId =
    typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id ?? null;
  if (!paymentIntentId) return null;
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, store_id, is_stall_order, payout_status, stripe_transfer_id, stripe_transfer_reversal_id, issue_seller_deduction_minor, lost_dispute_id, problem_reported_at, problem_reason, dispute_prior_state"
    )
    .eq("stripe_payment_intent_id", paymentIntentId)
    .eq("is_stall_order", true)
    .maybeSingle();
  // Thrown so Stripe sends the event again, rather than the dispute being dropped.
  if (error) throw new Error(`[stall-dispute] Could not read the order: ${error.message}`);
  return (data as DisputedOrder | null) ?? null;
}

/** What Stripe says about the dispute now: an event can arrive late, so its own copy may be old. */
async function currentDisputeStatus(dispute: Stripe.Dispute): Promise<string> {
  try {
    return (await stripe.disputes.retrieve(dispute.id)).status || dispute.status;
  } catch (err) {
    console.error("[stall-dispute] Could not re-read the dispute:", dispute.id, err instanceof Error ? err.message : "unknown");
    return dispute.status;
  }
}

/** Takes the seller's transfer back, once. A failure leaves it for PixeoCommerce to recover. */
async function reverseForDispute(order: DisputedOrder, disputeId: string): Promise<string | null> {
  if (!order.stripe_transfer_id || order.stripe_transfer_reversal_id) return order.stripe_transfer_reversal_id ?? null;
  try {
    const reversal = await stripe.transfers.createReversal(
      order.stripe_transfer_id,
      { ...(await unreversedAmount(order)), metadata: { order_id: order.id, dispute_id: disputeId } },
      { idempotencyKey: `stall_dispute_rev_${disputeId}` }
    );
    return reversal.id;
  } catch (err) {
    console.error("[stall-dispute] Transfer reversal failed (recover from future payouts):", err);
    return null;
  }
}

function sendDisputeNotice(
  supabase: SupabaseClient,
  order: DisputedOrder,
  dispute: Stripe.Dispute,
  status: "opened" | "won" | "lost" | "warning_closed",
  extra: { dueBy?: string | null; needsReview?: boolean } = {}
) {
  return sendStallDisputeEmail(supabase, {
    orderId: order.id,
    storeId: order.store_id,
    disputeId: dispute.id,
    status,
    amountMinor: Math.max(0, Math.round(dispute.amount ?? 0)),
    currency: (dispute.currency || "gbp").toUpperCase(),
    reason: dispute.reason || null,
    ...extra,
  });
}

/** A second dispute on the same payment can still be open when the first one ends. */
async function anotherDisputeOpen(dispute: Stripe.Dispute): Promise<boolean> {
  const paymentIntent =
    typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
  if (!paymentIntent) return false;
  const all = await stripe.disputes.list({ payment_intent: paymentIntent, limit: 100 });
  return all.data.some((d) => d.id !== dispute.id && !CLOSED_DISPUTE_STATUSES.includes(d.status));
}

/**
 * A closed dispute. Lost is final: the order stays blocked like any disputed one and is marked with the
 * dispute that took it. Won, or a bank question closed with no chargeback: the order returns to what it was
 * before the dispute when no money ever moved to the seller, otherwise it is frozen for a person. Never
 * overwrites 'refunded'.
 */
async function closeStallDispute(
  supabase: SupabaseClient,
  order: DisputedOrder,
  dispute: Stripe.Dispute,
  status: string
): Promise<void> {
  const now = new Date().toISOString();
  const write = async (patch: Record<string, unknown>) => {
    const { error } = await supabase
      .from("orders")
      .update({ ...patch, updated_at: now })
      .eq("id", order.id)
      .neq("payout_status", "refunded");
    if (error) throw new Error(`[stall-dispute] Could not update the order: ${error.message}`);
  };

  if (status === "lost") {
    const reversalId = await reverseForDispute(order, dispute.id);
    // A late win restores from this. A lost event can arrive without an "opened" one, and a flag added while
    // the dispute ran is about to be overwritten.
    const keep =
      order.payout_status !== "disputed"
        ? { dispute_prior_state: priorState(order) }
        : order.problem_reason && !isDisputeReason(order.problem_reason) && !order.lost_dispute_id
          ? { dispute_prior_state: { ...priorState(order), payout_status: "frozen" } }
          : {};
    await write({
      ...keep,
      payout_status: "disputed",
      lost_dispute_id: order.lost_dispute_id ?? dispute.id,
      stripe_transfer_reversal_id: reversalId,
      problem_reported_at: now,
      problem_reason:
        order.stripe_transfer_id && !reversalId
          ? `${NOT_RECOVERED}: lost bank dispute`
          : `Stripe dispute lost: ${dispute.reason || "chargeback"}`,
    });
    await sendDisputeNotice(supabase, order, dispute, "lost");
    return;
  }

  // Only the same dispute turning into a late win reopens a lost order.
  const lateWin = status === "won" && order.lost_dispute_id === dispute.id;
  if (order.lost_dispute_id && !lateWin) return;

  if (status !== "won" && status !== "warning_closed") {
    // Any other ending may or may not have returned money to the buyer, so a person decides.
    await write({
      payout_status: "frozen",
      problem_reported_at: now,
      problem_reason: `needs-admin: dispute closed as ${status}`,
      dispute_prior_state: null,
    });
    return;
  }

  // Nothing to undo unless the dispute is what is holding this order.
  if (order.payout_status !== "disputed") return;
  if (await anotherDisputeOpen(dispute)) return;
  const moneyMoved = Boolean(order.stripe_transfer_id || order.stripe_transfer_reversal_id);
  const ended = status === "won" ? "won" : "closed";
  const prior = order.dispute_prior_state;
  let back: Record<string, unknown>;
  if (moneyMoved) {
    back = {
      payout_status: "frozen",
      problem_reported_at: now,
      problem_reason: `needs-admin: dispute ${ended} after prior transfer/reversal`,
    };
  } else if (order.problem_reason && !isDisputeReason(order.problem_reason)) {
    // Flagged while the dispute ran (a partial refund): that flag still stands.
    back = { payout_status: "frozen" };
  } else if (!prior) {
    back = {
      payout_status: "frozen",
      problem_reported_at: now,
      problem_reason: `needs-admin: dispute ${ended}, earlier state not recorded`,
    };
  } else {
    // A payout caught mid-release never sent anything (no transfer), so it goes back in the queue.
    back = { ...prior, payout_status: prior.payout_status === "releasing" ? "held" : prior.payout_status };
  }
  await write({ ...back, lost_dispute_id: null, dispute_prior_state: null });
  await sendDisputeNotice(supabase, order, dispute, status, { needsReview: moneyMoved });
}

/**
 * Holds the order for an open dispute, saving what it was first. A repeated event or a second dispute finds it
 * already held and leaves both the saved state and the reason alone. The write only lands if the status is still
 * the one just read; otherwise it reads again.
 */
async function holdForDispute(supabase: SupabaseClient, dispute: Stripe.Dispute, reversalId: string | null) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const order = await findDisputedOrder(supabase, dispute);
    if (!order || order.payout_status === "refunded" || order.lost_dispute_id) return;
    const now = new Date().toISOString();
    const hold =
      order.payout_status === "disputed"
        ? {}
        : {
            payout_status: "disputed",
            problem_reported_at: now,
            problem_reason: `Stripe dispute: ${dispute.reason || "chargeback"}`,
            dispute_prior_state: priorState(order),
          };
    const { data, error } = await supabase
      .from("orders")
      .update({ ...hold, stripe_transfer_reversal_id: reversalId ?? order.stripe_transfer_reversal_id, updated_at: now })
      .eq("id", order.id)
      .eq("payout_status", order.payout_status)
      .select("id");
    if (error) throw new Error(`[stall-dispute] Could not hold the order: ${error.message}`);
    if (data?.length) return;
  }
  // Thrown so Stripe sends the event again.
  throw new Error("[stall-dispute] Could not hold the order: it kept changing");
}

export async function handleStallChargeDispute(
  supabase: SupabaseClient,
  dispute: Stripe.Dispute
): Promise<boolean> {
  const order = await findDisputedOrder(supabase, dispute);
  if (!order) return false;
  // Should-Fix (a): Never overwrite 'refunded'.
  if (order.payout_status === "refunded") return true;

  const status = await currentDisputeStatus(dispute);
  if (CLOSED_DISPUTE_STATUSES.includes(status)) {
    // A late "opened" event must not reopen a dispute that has ended.
    await closeStallDispute(supabase, order, dispute, status);
    return true;
  }
  if (order.lost_dispute_id) return true;

  const reversalId = await reverseForDispute(order, dispute.id);

  await holdForDispute(supabase, dispute, reversalId);

  await sendDisputeNotice(supabase, order, dispute, "opened", {
    dueBy: dispute.evidence_details?.due_by
      ? new Date(dispute.evidence_details.due_by * 1000).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : null,
  });

  return true;
}

/** Should-Fix (a) & (d): charge.dispute.closed. See closeStallDispute for what each ending does. */
export async function handleStallChargeDisputeClosed(
  supabase: SupabaseClient,
  dispute: Stripe.Dispute
): Promise<boolean> {
  const order = await findDisputedOrder(supabase, dispute);
  if (!order) return false;
  if (order.payout_status === "refunded") return true;

  const status = await currentDisputeStatus(dispute);
  // Reopened since (an appeal): it is still open, so leave it as it is.
  if (CLOSED_DISPUTE_STATUSES.includes(status)) await closeStallDispute(supabase, order, dispute, status);
  return true;
}

/**
 * Should-Fix (a): charge.dispute.funds_withdrawn — keeps order disputed without overwriting 'refunded'.
 */
export async function handleStallChargeDisputeFundsWithdrawn(
  supabase: SupabaseClient,
  dispute: Stripe.Dispute
): Promise<boolean> {
  return handleStallChargeDispute(supabase, dispute);
}
