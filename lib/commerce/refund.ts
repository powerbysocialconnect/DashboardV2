import { SupabaseClient } from "@supabase/supabase-js";
import type { RefundStatus } from "@/types/database";
import { logStoreEvent } from "./logStoreEvent";

interface HandleRefundInput {
  orderId: string;
  storeId: string;
  refundedAmount: number;
  orderTotal: number;
  stripeRefundId?: string;
  reason?: string;
  source?: "stripe" | "dashboard" | "admin";
  actorId?: string;
}

/**
 * Handle a refund event idempotently.
 * Prevents double-counting when both dashboard refund and charge.refunded webhook run.
 */
export async function handleRefundEvent(
  supabase: SupabaseClient,
  input: HandleRefundInput
) {
  if (input.stripeRefundId) {
    const { data: existing } = await supabase
      .from("store_events")
      .select("id")
      .eq("order_id", input.orderId)
      .eq("event_type", "order.refunded")
      .contains("payload", { stripe_refund_id: input.stripeRefundId })
      .maybeSingle();

    if (existing) {
      const { data: currentOrder } = await supabase
        .from("orders")
        .select("refund_status")
        .eq("id", input.orderId)
        .maybeSingle();
      return {
        refundStatus: (currentOrder?.refund_status as RefundStatus) || "partial",
        success: true,
        duplicate: true,
      };
    }
  }

  const refundStatus: RefundStatus =
    input.refundedAmount >= input.orderTotal ? "full" : "partial";
  const paymentStatus = refundStatus === "full" ? "refunded" : "partially_refunded";

  const { error } = await supabase
    .from("orders")
    .update({
      refund_status: refundStatus,
      refunded_amount: input.refundedAmount,
      refunded_at: new Date().toISOString(),
      payment_status: paymentStatus,
      ...(refundStatus === "full" ? { status: "refunded" } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.orderId)
    .eq("store_id", input.storeId);

  if (error) {
    console.error("[handleRefundEvent] order update failed:", error.message);
    throw error;
  }

  await logStoreEvent(supabase, {
    store_id: input.storeId,
    order_id: input.orderId,
    source: input.source ?? "stripe",
    event_type: "order.refunded",
    event_status: "success",
    payload: {
      refund_status: refundStatus,
      payment_status: paymentStatus,
      refunded_amount: input.refundedAmount,
      order_total: input.orderTotal,
      stripe_refund_id: input.stripeRefundId ?? null,
      reason: input.reason ?? null,
      ...(input.actorId ? { actor_id: input.actorId } : {}),
    },
  });

  return { refundStatus, paymentStatus, success: true, duplicate: false };
}
