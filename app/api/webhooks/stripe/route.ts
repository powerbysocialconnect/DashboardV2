import { recordDeliveryChoice } from "@/lib/commerce/deliveryChoice";
import crypto from "node:crypto";
import { orderAddressFromSession } from "@/lib/orders/stripeOrderAddress";
import { normalizeOrderNote } from "@/lib/orders/orderNote";
import { NextRequest, NextResponse, after } from "next/server";
import Stripe from "stripe";
import {
  handleStallChargeDispute,
  handleStallChargeDisputeClosed,
  handleStallChargeDisputeFundsWithdrawn,
  handleStallChargeRefunded,
  handleStallCheckoutCompleted,
  handleStallCheckoutExpired,
} from "@/lib/stalls/webhooks";
import { createAdminClient } from "@/lib/supabase/server";
import { resolveStoreFromStripeEvent } from "@/lib/commerce/resolveStore";
import { logStoreEvent, logStoreEventOnce } from "@/lib/commerce/logStoreEvent";
import { loadShippingSetup } from "@/lib/shipping/loadShippingConfig";
import { recheckDeliveryZone } from "@/lib/shipping/deliveryRecheck";
import { decodeModifiersMetadata } from "@/lib/commerce/modifiers";
import { handleRefundEvent } from "@/lib/commerce/refund";
import { isIssueRefund } from "@/lib/issues/refund";
import { sendNewOrderEmails, sendOrderRefundedEmail } from "@/lib/email/send";
import { setStorefrontReviewsEnabled } from "@/lib/billing/reviewsAddon";
import { isReviewsAddonSubscriptionActive } from "@/lib/reviews/plan";
import { stripe as stallStripe } from "@/lib/stripe";
import {
  handleStallBillingCheckout,
  revokeStallThemePurchase,
  syncStallSubscription,
} from "@/lib/stalls/stallBilling";
import {
  handleStallDomainCheckout,
  handleStallDomainCheckoutExpired,
  syncStallDomainSubscription,
} from "@/lib/stalls/domainPurchase";
import {
  handleStallSetupServiceCheckout,
  revokeStallSetupServiceByPaymentIntent,
} from "@/lib/stalls/setupServiceServer";
import { realPurchaseDeps } from "@/lib/stalls/domainDeps";
import { autoRegistrar } from "@/lib/stalls/domainRegistrar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: "2025-02-24.acacia",
  });
}

function getWebhookSecrets(): string[] {
  return [
    process.env.STRIPE_PLATFORM_WEBHOOK_SECRET,
    process.env.STRIPE_WEBHOOK_SECRET,
    process.env.STRIPE_CONNECT_WEBHOOK_SECRET,
  ].filter((s): s is string => Boolean(s));
}

// Namespace DashboardV2 dedup rows so the legacy www.pixeocommerce.com app
// (which writes bare event_id values with default status='processed' to the
// shared stripe_webhook_events table) can never poison DashboardV2's dedup.
const DEDUP_KEY_PREFIX = "dashboard:";

/**
 * Single Stripe webhook for all stores.
 *
 * Handles:
 * - checkout.session.completed  (existing V1/V2 flow preserved)
 * - payment_intent.succeeded
 * - payment_intent.payment_failed
 * - charge.refunded
 *
 * Each handler:
 * 1. Resolves the store_id safely
 * 2. Inserts a store_events row
 * 3. Performs any order updates needed
 * 4. Returns a retryable response if processing fails
 */
export async function POST(request: NextRequest) {
  let event: Stripe.Event;

  try {
    // 1. Get exact raw body as Buffer for byte-perfect signature verification
    const arrayBuffer = await request.arrayBuffer();
    const rawBody = Buffer.from(arrayBuffer);
    const sig = request.headers.get("stripe-signature");

    if (!sig) {
      return NextResponse.json(
        { error: "Missing stripe-signature header" },
        { status: 400 }
      );
    }

    const stripe = getStripe();
    const secrets = getWebhookSecrets();
    if (secrets.length === 0) {
      return NextResponse.json(
        { error: "Webhook secret not configured" },
        { status: 500 }
      );
    }

    let verifiedEvent: Stripe.Event | null = null;
    let lastErr: unknown = null;
    for (const secret of secrets) {
      try {
        verifiedEvent = stripe.webhooks.constructEvent(rawBody, sig, secret);
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!verifiedEvent) {
      throw lastErr instanceof Error ? lastErr : new Error("Webhook verification failed");
    }
    event = verifiedEvent;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook verification failed";
    console.error("[stripe-webhook] Verification error:", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const supabase = createAdminClient();

  // Claim the event before processing it. Stale processing claims can be reclaimed
  // after a crashed invocation so Stripe retries are not lost.
  const dedupKey = `${DEDUP_KEY_PREFIX}${event.id}`;
  const claimedAt = new Date().toISOString();
  const { error: dedupError } = await supabase
    .from("stripe_webhook_events")
    .insert({
      event_id: dedupKey,
      account_id: event.account ?? null,
      event_type: event.type,
      status: "processing",
      updated_at: claimedAt,
    });

  if (dedupError) {
    if (dedupError.code !== "23505") {
      console.error("[stripe-webhook] Idempotency log error:", dedupError.message);
      return NextResponse.json(
        { error: `Idempotency check failed: ${dedupError.message}` },
        { status: 500 }
      );
    }

    const { data: existingEvent, error: readEventError } = await supabase
      .from("stripe_webhook_events")
      .select("status")
      .eq("event_id", dedupKey)
      .maybeSingle();

    if (readEventError || !existingEvent) {
      return NextResponse.json(
        { error: readEventError?.message || "Could not read webhook event state" },
        { status: 500 }
      );
    }

    if (existingEvent.status === "processed") {
      console.log(`[stripe-webhook] Duplicate event skipped: ${event.id}`);
      return NextResponse.json({ received: true, deduplicated: true });
    }

    const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: reclaimedEvent, error: reclaimError } = await supabase
      .from("stripe_webhook_events")
      .update({ updated_at: claimedAt })
      .eq("event_id", dedupKey)
      .eq("status", "processing")
      .lt("updated_at", staleBefore)
      .select("event_id")
      .maybeSingle();

    if (reclaimError) {
      return NextResponse.json({ error: reclaimError.message }, { status: 500 });
    }
    if (!reclaimedEvent) {
      return NextResponse.json(
        { error: "Webhook event is already being processed; retry later" },
        { status: 500 }
      );
    }
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await handleCheckoutCompleted(supabase, event);
        break;

      case "checkout.session.async_payment_failed":
      case "checkout.session.expired":
        await handleCheckoutFailed(supabase, event);
        break;

      case "payment_intent.succeeded":
        await handlePaymentSucceeded(supabase, event);
        break;

      case "payment_intent.payment_failed":
        await handlePaymentFailed(supabase, event);
        break;

      case "charge.refunded":
        await handleChargeRefunded(supabase, event);
        break;

      case "charge.dispute.created": {
        // B4b: a disputed stall theme payment takes the theme away, like a refund (keyed by the theme's payment intent only).
        const dispute = event.data.object as Stripe.Dispute;
        const disputedIntent = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
        if (disputedIntent) {
          await revokeStallThemePurchase(supabase, disputedIntent);
          await revokeStallSetupServiceByPaymentIntent(supabase, disputedIntent, "disputed");
        }
        // B2: a disputed stall order freezes its payout (no-op for anything that is not a stall order).
        await handleStallChargeDispute(supabase, dispute);
        break;
      }

      case "charge.dispute.closed":
        await handleStallChargeDisputeClosed(supabase, event.data.object as Stripe.Dispute);
        break;

      case "charge.dispute.funds_withdrawn":
        await handleStallChargeDisputeFundsWithdrawn(supabase, event.data.object as Stripe.Dispute);
        break;

      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        // Stall domain subscriptions, then Stall Plus/Pro subscriptions;
        if (await syncStallDomainSubscription(supabase, event.data.object as Stripe.Subscription, { stripe: stallStripe, registrar: await autoRegistrar() })) break;
        // anything else is the reviews add-on.
        if ((await syncStallSubscription(supabase, event.data.object as Stripe.Subscription, { stripe: stallStripe })).handled) break;
        await handleReviewsAddonSubscriptionChange(supabase, event);
        break;

      default:
        // Unhandled event types — log but do not error
        console.log(`[stripe-webhook] Unhandled event type: ${event.type}`);
    }
  } catch (err) {
    // Roll back dedupe record so Stripe's retry can re-process the failed event
    const { error: cleanupError } = await supabase
      .from("stripe_webhook_events")
      .delete()
      .eq("event_id", dedupKey)
      .eq("status", "processing")
      .eq("updated_at", claimedAt);

    if (cleanupError) {
      console.error(
        `[stripe-webhook] Failed to roll back dedupe row for ${event.id}:`,
        cleanupError.message
      );
    }

    const message = err instanceof Error ? err.message : "Webhook handler failed";
    console.error(`[stripe-webhook] Handler error for ${event.type}:`, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const processedAt = new Date().toISOString();
  const { data: completedEvent, error: completionError } = await supabase
    .from("stripe_webhook_events")
    .update({ status: "processed", processed_at: processedAt, updated_at: processedAt })
    .eq("event_id", dedupKey)
    .eq("status", "processing")
    .eq("updated_at", claimedAt)
    .select("event_id")
    .maybeSingle();

  if (completionError || !completedEvent) {
    const message = completionError?.message || "Could not mark webhook event processed";
    console.error(`[stripe-webhook] Event completion update failed for ${event.id}:`, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

// ---------------------------------------------------------------------------
// checkout.session.completed
// Preserves existing V1/V2 behavior: order creation + inventory decrement.
// Additionally stores payment_intent_id on the order and logs an event.
// ---------------------------------------------------------------------------
async function handleCheckoutCompleted(
  supabase: ReturnType<typeof createAdminClient>,
  event: Stripe.Event
) {
  console.log("[stripe-webhook] NEW VERSION RUNNING");
  const session = event.data.object as Stripe.Checkout.Session;

  // Stall custom domain purchase (lib/stalls/domainPurchase.ts): the order goes to the admin queue
  if (await handleStallDomainCheckout(supabase, session, await realPurchaseDeps(supabase, "stripe-webhook"))) return;

  // PixeoCommerce Stalls: held-payment checkout (separate charges & transfers)
  if (await handleStallCheckoutCompleted(supabase, session)) {
    return;
  }

  // Stall theme shop and Plus/Pro plan checkouts (lib/stalls/stallBilling.ts)
  if (await handleStallBillingCheckout(supabase, session, { stripe: stallStripe })) return;

  // Paid Stall Setup Service one-off checkout (lib/stalls/setupServiceServer.ts)
  if ((await handleStallSetupServiceCheckout(supabase, session)).handled) return;

  // Platform add-on checkout: £10/month Reviews add-on
  if (session.metadata?.addons === "reviews-monthly" && session.metadata?.storeId) {
    const addonStoreId = session.metadata.storeId;
    const subId =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id ?? null;

    await supabase
      .from("stores")
      .update({
        reviews_addon_active: true,
        ...(subId ? { reviews_addon_subscription_id: subId } : {}),
      })
      .eq("id", addonStoreId);

    await setStorefrontReviewsEnabled(supabase, addonStoreId, true, true);

    if (session.metadata.userId) {
      const { data: existingAddon } = await supabase
        .from("addon_purchases")
        .select("id")
        .eq("stripe_session_id", session.id)
        .maybeSingle();

      if (!existingAddon) {
        await supabase.from("addon_purchases").insert({
          user_id: session.metadata.userId,
          store_id: addonStoreId,
          addon_slug: "reviews-monthly",
          stripe_session_id: session.id,
          stripe_price_id: process.env.STRIPE_ADDON_REVIEWS_MONTHLY ?? null,
          amount_pence: session.amount_total ?? 1000,
          source: "buy_extras",
          status: "paid",
          details: subId ? { subscription_id: subId } : {},
        });
      }
    }
    return;
  }

  const resolved = await resolveStoreFromStripeEvent(supabase, event);

  if (!resolved) {
    console.warn("[checkout.session.completed] Could not resolve store");
    return;
  }

  // 1. Check if an order already exists for this session (hollow order created by storefront)
  const { data: existingOrder, error: existingOrderError } = await supabase
    .from("orders")
    .select("id")
    .eq("stripe_session_id", session.id)
    .maybeSingle();
  if (existingOrderError) throw existingOrderError;

  const stripe = getStripe();
  console.log(`[stripe-webhook] Processing ${session.id} (Existing order: ${existingOrder?.id || "No"})`);

  // 2. Retrieve the FULL expanded session
  const fullSession = await stripe.checkout.sessions.retrieve(
    session.id,
    {
      expand: [
        "line_items",
        "line_items.data.price.product",
        "payment_intent",
        "shipping_cost",
      ],
    },
    event.account ? { stripeAccount: event.account } : undefined
  );

  const metadata = fullSession.metadata ?? {};

  // 3. Metadata Guard: Only process store purchases
  if (metadata.type !== "store_order" && metadata.headless !== "true") {
    console.log(`[stripe-webhook] Ignoring non-store-order session: ${session.id}`);
    return;
  }



  // 4. Build local products array from expanded line items
  const lineItems = fullSession.line_items?.data ?? [];
  const productsArray = lineItems.map(item => {
    const stripeProduct = item.price?.product as Stripe.Product;
    const prodMetadata = stripeProduct.metadata || {};
    return {
      product_id: prodMetadata.supabase_product_id || metadata[`product_${item.id}`] || null,
      variant_id: prodMetadata.supabase_variant_id || null,
      quantity: item.quantity ?? 1,
      price: (item.amount_total ?? 0) / 100,
      unit_price: (item.price?.unit_amount ?? 0) / 100,
      name: stripeProduct.name,
      image: stripeProduct.images?.[0] || null,
      stripe_product_id: stripeProduct.id,
      stripe_price_id: item.price?.id
    };
  });

  // 5. Extract Best Available Address
  const addressObj = orderAddressFromSession(fullSession as any);

  // 6. Resolve or Create Customer if missing
  let customerId = metadata.customer_id || null;
  if (!customerId && fullSession.customer_details?.email) {
    const customerEmail = fullSession.customer_details.email;
    const customerName = fullSession.customer_details.name || metadata.customer_name || "Guest";
    
    console.log(`[stripe-webhook] Resolving customer for email: ${customerEmail}`);
    
    const { data: existingCustomer } = await supabase
      .from("customers")
      .select("id")
      .eq("store_id", resolved.storeId)
      .eq("email", customerEmail)
      .single();

    if (existingCustomer) {
      console.log(`[stripe-webhook] Found existing customer: ${existingCustomer.id}`);
      customerId = existingCustomer.id;
    } else {
      console.log(`[stripe-webhook] Creating new customer record...`);
      const { data: newCust, error: custRepoError } = await supabase
        .from("customers")
        .insert({
          store_id: resolved.storeId,
          email: customerEmail,
          name: customerName,
          address: addressObj
        })
        .select("id")
        .single();
      
      if (!custRepoError && newCust) {
        customerId = newCust.id;
      } else {
        console.warn(`[stripe-webhook] Customer creation failed:`, custRepoError?.message);
      }
    }
  }

  // 6. Create or Enrich the order
  let order;
  const paid =
    fullSession.payment_status === "paid" ||
    fullSession.payment_status === "no_payment_required";

  const orderData: Record<string, unknown> = {
    store_id: resolved.storeId,
    customer_id: customerId,
    status: paid ? "paid" : "pending",
    payment_status: paid ? "paid" : "pending",
    total: (fullSession.amount_total ?? 0) / 100,
    subtotal: (fullSession.amount_subtotal ?? 0) / 100,
    tax: 0,
    shipping_cost: (fullSession.shipping_cost?.amount_total ?? 0) / 100,
    discount_amount: (fullSession.total_details?.amount_discount ?? 0) / 100,
    currency: fullSession.currency?.toUpperCase() ?? "GBP",
    stripe_session_id: fullSession.id,
    stripe_payment_intent_id:
      typeof fullSession.payment_intent === "string"
        ? fullSession.payment_intent
        : (fullSession.payment_intent as Stripe.PaymentIntent)?.id ?? null,
    fulfillment_status: "unfulfilled",
    products: productsArray,
    address: addressObj,
    customer_note: normalizeOrderNote(metadata.order_note),
  };

  try {
    if (existingOrder) {
      const { data: current, error: currentErr } = await supabase
        .from("orders")
        .select("status")
        .eq("id", existingOrder.id)
        .single();
      if (currentErr) throw currentErr;

      if (["refunded", "cancelled"].includes(current?.status ?? "")) {
        console.log(`[stripe-webhook] Order ${existingOrder.id} is terminal (${current?.status}); skipping overwrite`);
        return;
      }
      if (!paid && current?.status === "paid") {
        delete orderData.status;
        delete orderData.payment_status;
      }

      console.log(`[stripe-webhook] Enriching existing order: ${existingOrder.id}`);
      const { data, error: updateError } = await supabase
        .from("orders")
        .update(orderData)
        .eq("id", existingOrder.id)
        .select("id")
        .single();

      if (updateError) throw updateError;
      order = data;
    } else {
      console.log(`[stripe-webhook] Creating new order for session: ${fullSession.id}`);
      const { data, error: orderError } = await supabase
        .from("orders")
        .insert({
          ...orderData,
          status_token: crypto.randomBytes(24).toString("hex"),
        })
        .select("id")
        .single();

      if (orderError) throw orderError;
      order = data;
    }
  } catch (err) {
    console.error(`[stripe-webhook] CRITICAL: Order process failed!`, err);
    throw err;
  }

  // 7. Create individual order items + atomically decrement inventory per item.
  const { data: existingOrderItems, error: existingItemsError } = await supabase
    .from("order_items")
    .select("id, product_id, variant_id, quantity")
    .eq("order_id", order.id)
    .order("id", { ascending: true });

  if (existingItemsError) throw existingItemsError;

  const unmatchedExistingItems = [...(existingOrderItems || [])];
  const itemFailures: string[] = [];

  for (const item of lineItems) {
    const stripeProduct = item.price?.product as Stripe.Product;
    const prodMetadata = stripeProduct.metadata || {};
    const productId = prodMetadata.supabase_product_id || metadata[`product_${item.id}`] || null;
    const variantId = prodMetadata.supabase_variant_id || null;
    const modifiers = decodeModifiersMetadata(prodMetadata);
    const quantity = item.quantity ?? 1;
    const lineTotal = (item.amount_total ?? 0) / 100;
    const unitPrice =
      quantity > 0
        ? Number((lineTotal / quantity).toFixed(2))
        : (item.price?.unit_amount ?? 0) / 100;

    // Match each line item 1-to-1 against existing order_items so repeated lines in one order stay distinct
    const matchIndex = unmatchedExistingItems.findIndex(
      (row) =>
        (row.product_id ?? null) === (productId ?? null) &&
        (row.variant_id ?? null) === (variantId ?? null) &&
        row.quantity === quantity
    );

    let orderItemId: string;
    if (matchIndex !== -1) {
      const [matched] = unmatchedExistingItems.splice(matchIndex, 1);
      orderItemId = matched.id;
      console.log(`[stripe-webhook] Order item already exists (${orderItemId}), skipping insert`);
    } else {
      console.log(`[stripe-webhook] Inserting order_items for: ${productId}`);
      const { data: insertedItem, error: itemsError } = await supabase
        .from("order_items")
        .insert({
          order_id: order.id,
          product_id: productId,
          variant_id: variantId,
          quantity,
          price: unitPrice,
          unit_price: unitPrice,
          total_price: lineTotal,
          modifiers,
        })
        .select("id")
        .single();

      if (itemsError || !insertedItem) {
        console.error(`[stripe-webhook] order_items insert failed:`, itemsError);
        itemFailures.push(`${productId ?? "unknown"}: ${itemsError?.message ?? "insert failed"}`);
        continue;
      }
      orderItemId = insertedItem.id;
    }

    if (productId && quantity > 0) {
      const { error: inventoryError } = await supabase.rpc(
        "decrement_order_item_stock",
        { p_order_item_id: orderItemId }
      );
      if (inventoryError) {
        itemFailures.push(`stock(${orderItemId}): ${inventoryError.message}`);
        continue;
      }
    }
  }

  if (itemFailures.length > 0) {
    await logStoreEvent(supabase, {
      store_id: resolved.storeId,
      order_id: order.id,
      customer_id: customerId,
      source: "system",
      event_type: "order.items_partial_failure",
      event_status: "failed",
      payload: { failures: itemFailures, line_item_count: lineItems.length },
    });
    if (lineItems.length > 0 && itemFailures.length === lineItems.length) {
      throw new Error(`All order items failed for order ${order.id}: ${itemFailures.join("; ")}`);
    }
  }

  await logStoreEventOnce(supabase, {
    store_id: resolved.storeId,
    order_id: order.id,
    customer_id: customerId,
    source: "stripe",
    event_type: "checkout.session.completed",
    event_status: "success",
    payload: {
      stripe_session_id: session.id,
      amount_total: session.amount_total,
      currency: session.currency,
    },
  });

  await logStoreEventOnce(supabase, {
    store_id: resolved.storeId,
    order_id: order.id,
    customer_id: customerId,
    source: "system",
    event_type: "order.created",
    event_status: "success",
    payload: { order_id: order.id },
  });

  try {
    await recordDeliveryChoice(supabase, { storeId: resolved.storeId, orderId: order.id, customerId, metadata });
  } catch (err) {
    console.error("[stripe-webhook] saving the chosen delivery failed (order kept):", err);
  }

  // Stripe locks the country but not the postcode: flag the order (never block it) when the postcode
  // entered at payment is in a different delivery zone than the one quoted.
  try {
    if (metadata.quoted_country) {
      const sd = (fullSession as any).shipping_details?.address ?? (fullSession as any).customer_details?.address ?? null;
      const actual = { country: String(sd?.country || "").toUpperCase(), postcode: sd?.postal_code ?? null };
      const quoted = { country: String(metadata.quoted_country).toUpperCase(), postcode: metadata.quoted_postcode || null };
      if (actual.country) {
        const { profiles } = await loadShippingSetup(supabase, resolved.storeId);
        const check = recheckDeliveryZone({ profiles, quoted, actual });
        if (check.status === "changed") {
          await logStoreEvent(supabase, {
            store_id: resolved.storeId,
            order_id: order.id,
            customer_id: customerId,
            source: "system",
            event_type: "order.delivery_check",
            event_status: "needs_review",
            payload: {
              reason: check.reason,
              quoted_country: quoted.country,
              quoted_postcode: quoted.postcode,
              paid_country: actual.country,
              paid_postcode: actual.postcode,
              quoted_zone: check.quotedZone,
              paid_zone: check.actualZone,
            },
          });
        }
      }
    }
  } catch (err) {
    console.error("[stripe-webhook] delivery check failed (order kept):", err);
  }

  if (paid) {
    // Sent after the response, so a slow or failing email never delays the order or webhook.
    after(() =>
      sendNewOrderEmails({
        admin: supabase,
        stripe,
        session: fullSession,
        stripeAccount: event.account,
        storeId: resolved.storeId,
        orderId: order.id,
        paymentIntentId: orderData.stripe_payment_intent_id as string | null,
        currency: String(orderData.currency || "GBP"),
        subtotal: fullSession.amount_subtotal == null ? null : Number(orderData.subtotal),
        shippingCost: Number(orderData.shipping_cost ?? 0),
        discountAmount: Number(orderData.discount_amount ?? 0),
        // Stripe's own figure; the order row still stores tax as 0.
        tax: (fullSession.total_details?.amount_tax ?? 0) / 100,
        total: Number(orderData.total ?? 0),
        products: productsArray,
      })
    );
  }
}

// ---------------------------------------------------------------------------
// checkout.session.async_payment_failed / checkout.session.expired
// ---------------------------------------------------------------------------
async function handleCheckoutFailed(
  supabase: ReturnType<typeof createAdminClient>,
  event: Stripe.Event
) {
  const session = event.data.object as Stripe.Checkout.Session;

  // Stall custom domain purchase that was never paid
  if (await handleStallDomainCheckoutExpired(supabase, session)) return;

  // PixeoCommerce Stalls: mark pending order expired and release any reserved accepted offer.
  if (await handleStallCheckoutExpired(supabase, session)) {
    return;
  }

  const resolved = await resolveStoreFromStripeEvent(supabase, event);
  if (!resolved) return;

  const { data: updatedOrder, error: updateError } = await supabase
    .from("orders")
    .update({
      status: "failed",
      payment_status: "failed",
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_session_id", session.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (updateError) throw updateError;

  await logStoreEvent(supabase, {
    store_id: resolved.storeId,
    order_id: updatedOrder?.id ?? resolved.orderId ?? null,
    source: "stripe",
    event_type: "checkout.session.failed",
    event_status: "failed",
    payload: {
      stripe_event_id: event.id,
      stripe_event_type: event.type,
      stripe_session_id: session.id,
    },
  });
}

// ---------------------------------------------------------------------------
// payment_intent.succeeded
// ---------------------------------------------------------------------------
async function handlePaymentSucceeded(
  supabase: ReturnType<typeof createAdminClient>,
  event: Stripe.Event
) {
  const resolved = await resolveStoreFromStripeEvent(supabase, event);
  if (!resolved) return;

  await logStoreEvent(supabase, {
    store_id: resolved.storeId,
    order_id: resolved.orderId,
    source: "stripe",
    event_type: "payment.succeeded",
    event_status: "success",
    payload: {
      stripe_event_id: event.id,
      payment_intent_id: (event.data.object as Stripe.PaymentIntent).id,
    },
  });

  // Mark non-stall order as paid if it exists and isn't already.
  // Stall orders are claimed exclusively by handleStallCheckoutCompleted so payout_status='held',
  // atomic stock decrement, discount redemption, and offer mark-used are never skipped by event ordering.
  if (resolved.orderId) {
    const { error: paidUpdateError } = await supabase
      .from("orders")
      .update({
        status: "paid",
        payment_status: "paid",
        updated_at: new Date().toISOString(),
      })
      .eq("id", resolved.orderId)
      .or("is_stall_order.is.null,is_stall_order.eq.false")
      .in("status", ["pending", "processing"]);
    if (paidUpdateError) throw paidUpdateError;
  }
}

// ---------------------------------------------------------------------------
// payment_intent.payment_failed
// ---------------------------------------------------------------------------
async function handlePaymentFailed(
  supabase: ReturnType<typeof createAdminClient>,
  event: Stripe.Event
) {
  const resolved = await resolveStoreFromStripeEvent(supabase, event);
  if (!resolved) return;

  const pi = event.data.object as Stripe.PaymentIntent;

  await logStoreEvent(supabase, {
    store_id: resolved.storeId,
    order_id: resolved.orderId,
    source: "stripe",
    event_type: "payment.failed",
    event_status: "failed",
    payload: {
      stripe_event_id: event.id,
      payment_intent_id: pi.id,
      failure_code: pi.last_payment_error?.code ?? null,
      failure_message: pi.last_payment_error?.message ?? null,
    },
  });
}

// ---------------------------------------------------------------------------
// charge.refunded
// ---------------------------------------------------------------------------
async function handleChargeRefunded(
  supabase: ReturnType<typeof createAdminClient>,
  event: Stripe.Event
) {
  const charge = event.data.object as Stripe.Charge;
  // A fully refunded stall theme purchase is taken back (a partial refund keeps the theme)
  const stallIntent = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (charge.refunded === true && stallIntent) {
    if (await revokeStallThemePurchase(supabase, stallIntent)) return;
    if (await revokeStallSetupServiceByPaymentIntent(supabase, stallIntent, "refunded")) return;
  }
  // Must-Fix 3: Ensure stall orders transition payout_status to 'refunded', and never fall through
  // to the general store sendOrderRefundedEmail path.
  if (await handleStallChargeRefunded(supabase, charge, { stripeAccount: event.account })) return;
  const resolved = await resolveStoreFromStripeEvent(supabase, event);

  if (!resolved) {
    console.warn("[charge.refunded] Could not resolve store for charge:", charge.id);
    return;
  }

  if (!resolved.orderId) {
    // Log the event even if we can't find the order
    await logStoreEvent(supabase, {
      store_id: resolved.storeId,
      source: "stripe",
      event_type: "order.refunded",
      event_status: "warning",
      payload: {
        stripe_event_id: event.id,
        charge_id: charge.id,
        note: "Order not found for refund event",
      },
    });
    return;
  }

  // Get the order total to determine partial vs full refund
  const { data: order } = await supabase
    .from("orders")
    .select("total, issue_refunded_minor")
    .eq("id", resolved.orderId)
    .single();
  // A refund from a refund request is recorded, and the buyer told, by the code that sent it.
  if (order?.issue_refunded_minor && (await isIssueRefund(charge, event.account))) return;

  const refundedAmount = (charge.amount_refunded ?? 0) / 100;
  const orderTotal = order?.total ?? refundedAmount;

  // Get the latest refund id
  const latestRefund = charge.refunds?.data?.[0];

  const refundRes = await handleRefundEvent(supabase, {
    orderId: resolved.orderId,
    storeId: resolved.storeId,
    refundedAmount,
    orderTotal,
    stripeRefundId: latestRefund?.id,
    reason: latestRefund?.reason ?? undefined,
  });

  if (!refundRes.duplicate) {
    const stripe = getStripe();
    after(() =>
      sendOrderRefundedEmail({
        admin: supabase,
        stripe,
        orderId: resolved.orderId!,
        refundAmount: (latestRefund?.amount ?? charge.amount_refunded ?? 0) / 100 || refundedAmount,
        refundId: latestRefund?.id || event.id,
      })
    );
  }
}

async function handleReviewsAddonSubscriptionChange(
  supabase: ReturnType<typeof createAdminClient>,
  event: Stripe.Event
) {
  const subscription = event.data.object as Stripe.Subscription;
  const subActive = isReviewsAddonSubscriptionActive(event.type, subscription.status);
  const reviewPriceIds = new Set(
    [
      process.env.STRIPE_ADDON_REVIEWS_MONTHLY,
      process.env.STRIPE_ADDON_REVIEWS_YEARLY,
    ].filter((v): v is string => Boolean(v))
  );
  const items = subscription.items?.data ?? [];
  const matchingReviewItem = items.find((it) => {
    const pid = typeof it.price === "string" ? it.price : it.price?.id;
    return pid ? reviewPriceIds.has(pid) : false;
  });

  // Fallback / bundled lookup by subscription ID first so bundled item IDs are preserved accurately
  const { data: matchingStore } = await supabase
    .from("stores")
    .select("id, reviews_addon_subscription_item_id")
    .eq("reviews_addon_subscription_id", subscription.id)
    .maybeSingle();

  if (matchingStore) {
    const savedItemId = matchingStore.reviews_addon_subscription_item_id as string | null;
    if (savedItemId) {
      // Bundled add-on inside a plan subscription: active only while both subscription AND item exist
      const stillHasItem =
        items.some((it) => it.id === savedItemId) || Boolean(matchingReviewItem);
      const nextItemId =
        matchingReviewItem?.id ?? (items.some((it) => it.id === savedItemId) ? savedItemId : null);
      const active = subActive && stillHasItem;
      await supabase
        .from("stores")
        .update({
          reviews_addon_active: active,
          reviews_addon_subscription_id: active ? subscription.id : null,
          reviews_addon_subscription_item_id: active ? nextItemId : null,
        })
        .eq("id", matchingStore.id);
      return;
    }

    await supabase
      .from("stores")
      .update({
        reviews_addon_active: subActive,
        reviews_addon_subscription_id: subActive ? subscription.id : null,
        reviews_addon_subscription_item_id: null,
      })
      .eq("id", matchingStore.id);
    return;
  }

  const isReviewsSub = subscription.metadata?.addons === "reviews-monthly";
  const storeIdFromMeta = subscription.metadata?.storeId;
  if (isReviewsSub && storeIdFromMeta) {
    // Standalone add-on subscription bought from /dashboard/reviews
    await supabase
      .from("stores")
      .update({
        reviews_addon_active: subActive,
        reviews_addon_subscription_id: subActive ? subscription.id : null,
        reviews_addon_subscription_item_id: null,
      })
      .eq("id", storeIdFromMeta);
  }
}
