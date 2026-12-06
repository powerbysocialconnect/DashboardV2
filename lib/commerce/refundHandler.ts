import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { handleRefundEvent } from "./refund";
import { logStoreEvent } from "./logStoreEvent";
import { canCancelOrder, derivePaymentStatus } from "./orderTransitions";

export interface RestockItemInput {
  productId?: string | null;
  variantId?: string | null;
  quantity: number;
}

export interface RefundStripeClient {
  refunds: {
    create(
      params: Stripe.RefundCreateParams,
      options?: Stripe.RequestOptions
    ): Promise<{ id: string; amount: number; status: string | null }>;
  };
}

export interface OrderRecordForAction {
  id: string;
  store_id: string;
  total: number;
  currency: string;
  status: string;
  payment_status?: string | null;
  fulfillment_status: string | null;
  refund_status?: string | null;
  refunded_amount?: number | null;
  stripe_payment_intent_id?: string | null;
  products?: Array<{
    product_id?: string | null;
    variant_id?: string | null;
    quantity?: number;
  }> | null;
  stores?: {
    owner_id?: string | null;
    stripe_account_id?: string | null;
  } | null;
}

function lineKey(productId?: string | null, variantId?: string | null): string {
  return `${productId || ""}::${variantId || ""}`;
}

async function getRemainingRestockableByLine(
  supabase: SupabaseClient,
  order: OrderRecordForAction
): Promise<Map<string, { productId: string | null; variantId: string | null; remaining: number }>> {
  const { data: dbItems } = await supabase
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", order.id);

  const sourceLines: RestockItemInput[] =
    dbItems && dbItems.length > 0
      ? dbItems.map((it) => ({
          productId: it.product_id ?? null,
          variantId: it.variant_id ?? null,
          quantity: Number(it.quantity || 0),
        }))
      : (order.products || []).map((it) => ({
          productId: it.product_id ?? null,
          variantId: it.variant_id ?? null,
          quantity: Number(it.quantity || 0),
        }));

  const purchased = new Map<
    string,
    { productId: string | null; variantId: string | null; remaining: number }
  >();
  for (const line of sourceLines) {
    const qty = Math.max(0, Math.floor(Number(line.quantity) || 0));
    if (qty <= 0 || (!line.productId && !line.variantId)) continue;
    const key = lineKey(line.productId, line.variantId);
    const existing = purchased.get(key);
    if (existing) {
      existing.remaining += qty;
    } else {
      purchased.set(key, {
        productId: line.productId ?? null,
        variantId: line.variantId ?? null,
        remaining: qty,
      });
    }
  }

  // Subtract units already recorded in order.restocked events
  const { data: restockEvents } = await supabase
    .from("store_events")
    .select("payload")
    .eq("order_id", order.id)
    .eq("event_type", "order.restocked");

  for (const ev of restockEvents || []) {
    const evItems = Array.isArray((ev as { payload?: { items?: unknown } })?.payload?.items)
      ? ((ev as { payload: { items: RestockItemInput[] } }).payload.items)
      : [];
    for (const prev of evItems) {
      const key = lineKey(prev.productId, prev.variantId);
      const entry = purchased.get(key);
      if (entry) {
        const prevQty = Math.max(0, Math.floor(Number(prev.quantity) || 0));
        entry.remaining = Math.max(0, entry.remaining - prevQty);
      }
    }
  }

  return purchased;
}

export async function restockOrderItems(
  supabase: SupabaseClient,
  opts: {
    storeId: string;
    order: OrderRecordForAction;
    items: RestockItemInput[];
    actorId: string;
  }
): Promise<number> {
  const remainingMap = await getRemainingRestockableByLine(supabase, opts.order);
  const appliedItems: RestockItemInput[] = [];
  let restockedCount = 0;

  for (const item of opts.items) {
    const requestedQty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    if (requestedQty <= 0) continue;

    // Validate line belongs to this order & cap at remaining restockable quantity
    const key = lineKey(item.productId, item.variantId);
    const allowed = remainingMap.get(key);
    if (!allowed || allowed.remaining <= 0) continue;

    const qty = Math.min(requestedQty, allowed.remaining);
    if (qty <= 0) continue;

    if (allowed.variantId) {
      const { data: variant } = await supabase
        .from("product_variants")
        .select("id, product_id, stock")
        .eq("id", allowed.variantId)
        .maybeSingle();

      if (variant && typeof variant.stock === "number") {
        // Scope variant update through its product's store_id
        const { data: ownerProduct } = await supabase
          .from("products")
          .select("id")
          .eq("id", variant.product_id)
          .eq("store_id", opts.storeId)
          .maybeSingle();

        if (ownerProduct) {
          await supabase
            .from("product_variants")
            .update({ stock: variant.stock + qty })
            .eq("id", variant.id)
            .eq("product_id", ownerProduct.id);
          allowed.remaining -= qty;
          restockedCount += qty;
          appliedItems.push({
            productId: allowed.productId,
            variantId: allowed.variantId,
            quantity: qty,
          });
        }
      }
    } else if (allowed.productId) {
      const { data: product } = await supabase
        .from("products")
        .select("id, stock")
        .eq("id", allowed.productId)
        .eq("store_id", opts.storeId)
        .maybeSingle();

      if (product && typeof product.stock === "number") {
        await supabase
          .from("products")
          .update({ stock: product.stock + qty })
          .eq("id", product.id)
          .eq("store_id", opts.storeId);
        allowed.remaining -= qty;
        restockedCount += qty;
        appliedItems.push({
          productId: allowed.productId,
          variantId: null,
          quantity: qty,
        });
      }
    }
  }

  if (restockedCount > 0) {
    await logStoreEvent(supabase, {
      store_id: opts.storeId,
      order_id: opts.order.id,
      source: "dashboard",
      event_type: "order.restocked" as any,
      event_status: "success",
      payload: {
        restocked_units: restockedCount,
        items: appliedItems,
        actor_id: opts.actorId,
      },
    });
  }

  return restockedCount;
}

function mapStripeRefundReason(
  reason?: string | null
): Stripe.RefundCreateParams.Reason | undefined {
  if (reason === "duplicate" || reason === "fraudulent" || reason === "requested_by_customer") {
    return reason;
  }
  return "requested_by_customer";
}

export async function processOrderRefund(params: {
  supabase: SupabaseClient;
  stripeClient: RefundStripeClient;
  order: OrderRecordForAction;
  ownerId: string;
  amount: number;
  reason?: string | null;
  restockItems?: RestockItemInput[];
  idempotencyKey: string;
}): Promise<
  | {
      ok: true;
      refundId: string;
      refundedAmount: number;
      totalRefunded: number;
      refundStatus: string;
      restockedUnits: number;
      duplicate?: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const { order, ownerId } = params;
  if (order.stores?.owner_id !== ownerId) {
    return { ok: false, status: 403, error: "Forbidden" };
  }
  if (!params.idempotencyKey || !params.idempotencyKey.trim()) {
    return { ok: false, status: 400, error: "Missing idempotencyKey" };
  }
  if (!order.stripe_payment_intent_id || !order.stores?.stripe_account_id) {
    return {
      ok: false,
      status: 400,
      error: "Order is missing a Stripe payment intent or connected account",
    };
  }

  const orderTotal = Number(order.total || 0);
  const alreadyRefunded = Number(order.refunded_amount || 0);
  const remaining = Math.max(0, Math.round((orderTotal - alreadyRefunded) * 100) / 100);

  const requestedAmount = Math.round(Number(params.amount) * 100) / 100;
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    return { ok: false, status: 400, error: "Refund amount must be greater than zero" };
  }
  if (requestedAmount - remaining > 0.01) {
    return {
      ok: false,
      status: 400,
      error: `Refund amount (${requestedAmount.toFixed(2)}) exceeds remaining refundable balance (${remaining.toFixed(2)})`,
    };
  }

  const amountCents = Math.min(
    Math.round(requestedAmount * 100),
    Math.round(remaining * 100)
  );
  if (amountCents <= 0) {
    return { ok: false, status: 400, error: "Order has already been fully refunded" };
  }

  const refund = await params.stripeClient.refunds.create(
    {
      payment_intent: order.stripe_payment_intent_id,
      amount: amountCents,
      reason: mapStripeRefundReason(params.reason),
      metadata: {
        order_id: order.id,
        store_id: order.store_id,
        actor_id: ownerId,
        ...(params.reason ? { note: params.reason.slice(0, 200) } : {}),
      },
    },
    {
      stripeAccount: order.stores.stripe_account_id,
      idempotencyKey: params.idempotencyKey.trim(),
    }
  );

  // Use Stripe's returned refund amount; skip DB update & restock if already processed
  const createdAmount =
    Math.round((Number(refund.amount) > 0 ? Number(refund.amount) : amountCents)) / 100;
  const totalRefunded = Math.min(
    orderTotal,
    Math.round((alreadyRefunded + createdAmount) * 100) / 100
  );

  const refundRes = await handleRefundEvent(params.supabase, {
    orderId: order.id,
    storeId: order.store_id,
    refundedAmount: totalRefunded,
    orderTotal,
    stripeRefundId: refund.id,
    reason: params.reason ?? undefined,
    source: "dashboard",
    actorId: ownerId,
  });

  if (refundRes.duplicate) {
    return {
      ok: true,
      refundId: refund.id,
      refundedAmount: createdAmount,
      totalRefunded: alreadyRefunded,
      refundStatus: refundRes.refundStatus,
      restockedUnits: 0,
      duplicate: true,
    };
  }

  const restockedUnits = params.restockItems?.length
    ? await restockOrderItems(params.supabase, {
        storeId: order.store_id,
        order,
        items: params.restockItems,
        actorId: ownerId,
      })
    : 0;

  return {
    ok: true,
    refundId: refund.id,
    refundedAmount: createdAmount,
    totalRefunded,
    refundStatus: refundRes.refundStatus,
    restockedUnits,
  };
}

export async function processOrderCancel(params: {
  supabase: SupabaseClient;
  stripeClient: RefundStripeClient | null;
  order: OrderRecordForAction;
  ownerId: string;
  reason?: string | null;
}): Promise<
  | {
      ok: true;
      refundId: string | null;
      refundedAmount: number;
      restockedUnits: number;
    }
  | { ok: false; status: number; error: string }
> {
  const { order, ownerId } = params;
  if (order.stores?.owner_id !== ownerId) {
    return { ok: false, status: 403, error: "Forbidden" };
  }
  if (!canCancelOrder(order.fulfillment_status)) {
    return {
      ok: false,
      status: 400,
      error: `Cannot cancel order with fulfilment status "${order.fulfillment_status || "unfulfilled"}"`,
    };
  }

  // Retry safety: if order.cancelled event already exists, do not re-restock or re-cancel
  const { data: existingCancelEvent } = await params.supabase
    .from("store_events")
    .select("id, payload")
    .eq("order_id", order.id)
    .eq("event_type", "order.cancelled")
    .limit(1)
    .maybeSingle();

  if (existingCancelEvent) {
    const payload = (existingCancelEvent as { payload?: Record<string, unknown> }).payload || {};
    return {
      ok: true,
      refundId: typeof payload.refund_id === "string" ? payload.refund_id : null,
      refundedAmount: Number(payload.refunded_amount || 0),
      restockedUnits: 0,
    };
  }

  const paymentStatus = derivePaymentStatus(order);
  const orderTotal = Number(order.total || 0);
  const alreadyRefunded = Number(order.refunded_amount || 0);
  const remaining = Math.max(0, Math.round((orderTotal - alreadyRefunded) * 100) / 100);

  let refundId: string | null = null;
  let refundedAmount = 0;
  if (
    (paymentStatus === "paid" || paymentStatus === "partially_refunded") &&
    remaining > 0 &&
    params.stripeClient &&
    order.stripe_payment_intent_id &&
    order.stores?.stripe_account_id
  ) {
    const amountCents = Math.round(remaining * 100);
    const refund = await params.stripeClient.refunds.create(
      {
        payment_intent: order.stripe_payment_intent_id,
        amount: amountCents,
        reason: "requested_by_customer",
        metadata: {
          order_id: order.id,
          store_id: order.store_id,
          actor_id: ownerId,
          cancelled: "true",
        },
      },
      {
        stripeAccount: order.stores.stripe_account_id,
        idempotencyKey: `cancel-order-${order.id}`,
      }
    );
    refundId = refund.id;
    refundedAmount =
      Math.round((Number(refund.amount) > 0 ? Number(refund.amount) : amountCents)) / 100;

    await handleRefundEvent(params.supabase, {
      orderId: order.id,
      storeId: order.store_id,
      refundedAmount: Math.min(orderTotal, Math.round((alreadyRefunded + refundedAmount) * 100) / 100),
      orderTotal,
      stripeRefundId: refund.id,
      reason: params.reason ?? "Order cancelled",
      source: "dashboard",
      actorId: ownerId,
    });
  }

  // Mark order cancelled BEFORE restocking for retry safety
  const now = new Date().toISOString();
  const { error: updateErr } = await params.supabase
    .from("orders")
    .update({
      fulfillment_status: "cancelled",
      status: "cancelled",
      cancelled_at: now,
      cancel_reason: params.reason?.trim() || null,
      updated_at: now,
    })
    .eq("id", order.id)
    .eq("store_id", order.store_id);

  if (updateErr) throw updateErr;

  // Restock only when order was paid or partially refunded, subtracting already-restocked units
  let restockedUnits = 0;
  if (paymentStatus === "paid" || paymentStatus === "partially_refunded") {
    const remainingMap = await getRemainingRestockableByLine(params.supabase, order);
    const itemsToRestock: RestockItemInput[] = Array.from(remainingMap.values())
      .filter((entry) => entry.remaining > 0)
      .map((entry) => ({
        productId: entry.productId,
        variantId: entry.variantId,
        quantity: entry.remaining,
      }));

    if (itemsToRestock.length > 0) {
      restockedUnits = await restockOrderItems(params.supabase, {
        storeId: order.store_id,
        order,
        items: itemsToRestock,
        actorId: ownerId,
      });
    }
  }

  await logStoreEvent(params.supabase, {
    store_id: order.store_id,
    order_id: order.id,
    source: "dashboard",
    event_type: "order.cancelled" as any,
    event_status: "success",
    payload: {
      reason: params.reason?.trim() || null,
      refund_id: refundId,
      refunded_amount: refundedAmount,
      restocked_units: restockedUnits,
      actor_id: ownerId,
    },
  });

  return {
    ok: true,
    refundId,
    refundedAmount,
    restockedUnits,
  };
}
