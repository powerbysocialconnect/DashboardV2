/** Owner-facing words for the order timeline. Stored event keys are never shown to the shop owner. */
const EVENT_LABELS: Record<string, string> = {
  "order.created": "Order placed",
  "order.paid": "Payment received",
  "order.delivery_check": "Check the delivery charge",
  "order.delivery_chosen": "Delivery chosen",
  "order.items_partial_failure": "Some items need checking",
  "checkout.session.failed": "Payment not completed",
  "checkout.return_url_rejected": "Return link replaced",
  "inventory.decremented": "Stock updated",
  "payment.succeeded": "Payment succeeded",
  "payment.failed": "Payment failed",
  "order.shipped": "Marked as shipped",
  "order.tracking_updated": "Tracking updated",
  "order.delivered": "Marked as delivered",
  "order.fulfillment_updated": "Fulfilment updated",
  "order.refunded": "Refund issued",
  "order.restocked": "Inventory restocked",
  "order.cancelled": "Order cancelled",
};

const PAID_STATUSES = ["paid", "refunded", "partially_refunded"];

export function formatEventLabel(eventType: string, paymentStatus?: string | null): string {
  // A finished checkout is not money in the bank for pay-later methods, so follow the order.
  if (eventType === "checkout.session.completed") {
    return PAID_STATUSES.includes(paymentStatus ?? "") ? "Payment received" : "Checkout completed";
  }
  return EVENT_LABELS[eventType] ?? "Order updated";
}

const SOURCE_LABELS: Record<string, string> = {
  stripe: "Stripe",
  system: "Automatic",
  admin: "Store team",
  dashboard: "Store team",
};

export function formatEventSource(source: string): string {
  return SOURCE_LABELS[source] ?? "Automatic";
}

export function formatEventReason(reason: string): string {
  if (!/^[a-z]+(_[a-z]+)*$/.test(reason)) return reason;
  const words = reason.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
