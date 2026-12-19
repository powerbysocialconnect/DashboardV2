/**
 * PixeoCommerce Stalls — Stripe Webhook Handlers (Batch 2)
 *
 * - checkout.session.completed (metadata.is_stall_order === "true"):
 *   Marks order paid & payout_status = 'held', records Stripe Tax + shipping address + buyer_state,
 *   decrements product stock, and sets release_at = +2 days for digital-only orders.
 * - charge.dispute.created:
 *   Freezes/disputes the order and reverses any already-sent Stripe Transfer so chargebacks
 *   after payout are recovered.
 */

import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { computeStallReleaseAt } from "./money";
import { markOfferUsed, releaseReservedOffer } from "./offers";

export async function handleStallCheckoutCompleted(
  supabase: SupabaseClient,
  session: Stripe.Checkout.Session
): Promise<boolean> {
  if (session.metadata?.is_stall_order !== "true" || !session.metadata?.order_id) {
    return false;
  }

  const orderId = session.metadata.order_id;
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  const { data: order } = await supabase
    .from("orders")
    .select("id, store_id, status, payment_status, products, buyer_country, buyer_state, offer_id")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return true;
  if (order.payment_status === "paid") return true;

  const now = new Date();
  const isDigitalOnly = session.metadata.is_digital_only === "true";
  const releaseAt = computeStallReleaseAt({
    isDigitalOnly,
    tracked: !isDigitalOnly,
    paidAt: now,
  });

  const shippingAddr =
    session.collected_information?.shipping_details?.address ??
    session.customer_details?.address ??
    null;
  const buyerCountry =
    (shippingAddr?.country || session.metadata.buyer_country || order.buyer_country || "GB")
      .toUpperCase()
      .slice(0, 2);
  const buyerState =
    buyerCountry === "US"
      ? (shippingAddr?.state || session.metadata.buyer_state || order.buyer_state || "")
          .toUpperCase()
          .slice(0, 2) || null
      : null;

  const taxMinor = Math.max(0, Math.round(Number(session.total_details?.amount_tax ?? 0)));
  const totalMajor =
    typeof session.amount_total === "number" ? session.amount_total / 100 : undefined;

  await supabase
    .from("orders")
    .update({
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
      ...(releaseAt ? { release_at: releaseAt.toISOString() } : {}),
      updated_at: now.toISOString(),
    })
    .eq("id", orderId);

  // Decrement stock for purchased items (best-effort atomic clamp at 0).
  const items = Array.isArray(order.products)
    ? (order.products as Array<{ product_id?: string; quantity?: number }>)
    : [];
  for (const item of items) {
    if (!item.product_id) continue;
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
    const { data: prod } = await supabase
      .from("products")
      .select("id, stock")
      .eq("id", item.product_id)
      .maybeSingle();
    if (prod && typeof prod.stock === "number") {
      await supabase
        .from("products")
        .update({ stock: Math.max(0, prod.stock - qty) })
        .eq("id", prod.id);
    }
  }

  const offerId = session.metadata?.offer_id || (order.offer_id as string | null) || null;
  if (offerId) {
    try {
      await markOfferUsed(supabase, {
        offerId,
        storeId: order.store_id,
        itemId: session.metadata?.offer_item_id || undefined,
      });
    } catch (err) {
      console.warn("[stall-webhook] markOfferUsed failed:", err);
    }
  }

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

export async function handleStallChargeDispute(
  supabase: SupabaseClient,
  dispute: Stripe.Dispute
): Promise<boolean> {
  const paymentIntentId =
    typeof dispute.payment_intent === "string"
      ? dispute.payment_intent
      : dispute.payment_intent?.id ?? null;
  if (!paymentIntentId) return false;

  const { data: order } = await supabase
    .from("orders")
    .select("id, is_stall_order, payout_status, stripe_transfer_id, stripe_transfer_reversal_id")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .eq("is_stall_order", true)
    .maybeSingle();

  if (!order) return false;

  let reversalId = order.stripe_transfer_reversal_id ?? null;
  if (order.stripe_transfer_id && !reversalId) {
    try {
      const reversal = await stripe.transfers.createReversal(
        order.stripe_transfer_id,
        { metadata: { order_id: order.id, dispute_id: dispute.id } },
        { idempotencyKey: `stall_dispute_rev_${dispute.id}` }
      );
      reversalId = reversal.id;
    } catch (err) {
      console.error("[stall-dispute] Transfer reversal failed (recover from future payouts):", err);
    }
  }

  await supabase
    .from("orders")
    .update({
      payout_status: "disputed",
      problem_reported_at: new Date().toISOString(),
      problem_reason: `Stripe dispute: ${dispute.reason || "chargeback"}`,
      stripe_transfer_reversal_id: reversalId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  return true;
}
