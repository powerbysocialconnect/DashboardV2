import type { FulfillmentStatus } from "@/types/database";

export type PaymentStatus =
  | "pending"
  | "paid"
  | "partially_refunded"
  | "refunded"
  | "failed";

const ALLOWED_FULFILLMENT_TRANSITIONS: Record<FulfillmentStatus, FulfillmentStatus[]> = {
  unfulfilled: ["unfulfilled", "processing", "shipped", "cancelled"],
  processing: ["processing", "shipped", "cancelled"],
  shipped: ["shipped", "delivered", "returned"],
  delivered: ["delivered", "returned"],
  cancelled: ["cancelled"],
  returned: ["returned"],
};

export function validateFulfillmentTransition(
  current: string | null | undefined,
  next: FulfillmentStatus
): { ok: true } | { ok: false; error: string } {
  const currentStatus = (current || "unfulfilled") as FulfillmentStatus;
  const allowed = ALLOWED_FULFILLMENT_TRANSITIONS[currentStatus];
  if (!allowed) {
    return { ok: false, error: `Unknown current fulfilment status: ${currentStatus}` };
  }
  if (!allowed.includes(next)) {
    return {
      ok: false,
      error: `Cannot transition fulfilment from "${currentStatus}" to "${next}"`,
    };
  }
  return { ok: true };
}

export function canCancelOrder(fulfillmentStatus: string | null | undefined): boolean {
  const current = (fulfillmentStatus || "unfulfilled") as FulfillmentStatus;
  return current === "unfulfilled" || current === "processing";
}

export function derivePaymentStatus(order: {
  payment_status?: string | null;
  refund_status?: string | null;
  status?: string | null;
}): PaymentStatus {
  if (
    order.payment_status === "paid" ||
    order.payment_status === "pending" ||
    order.payment_status === "partially_refunded" ||
    order.payment_status === "refunded" ||
    order.payment_status === "failed"
  ) {
    return order.payment_status;
  }
  if (order.refund_status === "full" || order.status === "refunded") return "refunded";
  if (order.refund_status === "partial") return "partially_refunded";
  if (order.status === "failed") return "failed";
  if (
    order.status === "paid" ||
    order.status === "processing" ||
    order.status === "shipped" ||
    order.status === "delivered"
  ) {
    return "paid";
  }
  return "pending";
}
