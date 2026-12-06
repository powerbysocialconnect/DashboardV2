import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { handleRefundEvent } from "./refund";
import { logStoreEvent } from "./logStoreEvent";
import { canCancelOrder } from "./orderTransitions";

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

export async function restockOrderItems(
  supabase: SupabaseClient,
  opts: {
    storeId: string;
    orderId: string;
    items: RestockItemInput[];
    actorId: string;
  }
): Promise<number> {
  let restockedCount = 0;

  for (const item of opts.items) {
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    if (qty <= 0) continue;

    if (item.variantId) {
      const { data: variant } = await supabase
        .from("product_variants")
        .select("id, stock")
        .eq("id", item.variantId)
        .maybeSingle();
      if (variant && typeof variant.stock === "number") {
        await supabase
          .from("product_variants")
          .update({ stock: variant.stock + qty })
          .eq("id", variant.id);
        restockedCount += qty;
      }
    } else if (item.productId) {
      const { data: product } = await supabase
        .from("products")
        .select("id, stock")
        .eq("id", item.productId)
        .eq("store_id", opts.storeId)
        .maybeSingle();
      if (product && typeof product.stock === "number") {
        await supabase
          .from("products")
          .update({ stock: product.stock + qty })
          .eq("id", product.id);
        restockedCount += qty;
      }
    }
  }

  if (restockedCount > 0) {
    await logStoreEvent(supabase, {
      store_id: opts.storeId,
      order_id: opts.orderId,
      source: "dashboard",
      event_type: "order.restocked" as any,
      event_status: "success",
      payload: {
        restocked_units: restockedCount,
        items: opts.items,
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
    }
  | { ok: false; status: number; error: string }
> {
  const { order, ownerId } = params;
  if (order.stores?.owner_id !== ownerId) {
    return { ok: false, status: 403, error: "Forbidden" };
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
      idempotencyKey: params.idempotencyKey,
    }
  );

  const totalRefunded = Math.min(
    orderTotal,
    Math.round((alreadyRefunded + amountCents / 100) * 100) / 100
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

  const restockedUnits = params.restockItems?.length
    ? await restockOrderItems(params.supabase, {
        storeId: order.store_id,
        orderId: order.id,
        items: params.restockItems,
        actorId: ownerId,
      })
    : 0;

  return {
    ok: true,
    refundId: refund.id,
    refundedAmount: amountCents / 100,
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

  const orderTotal = Number(order.total || 0);
  const alreadyRefunded = Number(order.refunded_amount || 0);
  const remaining = Math.max(0, Math.round((orderTotal - alreadyRefunded) * 100) / 100);

  let refundId: string | null = null;
  if (
    remaining > 0 &&
    params.stripeClient &&
    order.stripe_payment_intent_id &&
    order.stores?.stripe_account_id
  ) {
    const refund = await params.stripeClient.refunds.create(
      {
        payment_intent: order.stripe_payment_intent_id,
        amount: Math.round(remaining * 100),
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

    await handleRefundEvent(params.supabase, {
      orderId: order.id,
      storeId: order.store_id,
      refundedAmount: orderTotal,
      orderTotal,
      stripeRefundId: refund.id,
      reason: params.reason ?? "Order cancelled",
      source: "dashboard",
      actorId: ownerId,
    });
  }

  // Restock items from order_items table (or products snapshot fallback)
  const { data: dbItems } = await params.supabase
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", order.id);

  const itemsToRestock: RestockItemInput[] =
    dbItems && dbItems.length > 0
      ? dbItems.map((it) => ({
          productId: it.product_id,
          variantId: it.variant_id,
          quantity: Number(it.quantity || 0),
        }))
      : (order.products || []).map((it) => ({
          productId: it.product_id ?? null,
          variantId: it.variant_id ?? null,
          quantity: Number(it.quantity || 0),
        }));

  const restockedUnits = itemsToRestock.length
    ? await restockOrderItems(params.supabase, {
        storeId: order.store_id,
        orderId: order.id,
        items: itemsToRestock,
        actorId: ownerId,
      })
    : 0;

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

  await logStoreEvent(params.supabase, {
    store_id: order.store_id,
    order_id: order.id,
    source: "dashboard",
    event_type: "order.cancelled" as any,
    event_status: "success",
    payload: {
      reason: params.reason?.trim() || null,
      refund_id: refundId,
      refunded_amount: refundId ? remaining : 0,
      restocked_units: restockedUnits,
      actor_id: ownerId,
    },
  });

  return {
    ok: true,
    refundId,
    refundedAmount: refundId ? remaining : 0,
    restockedUnits,
  };
}
