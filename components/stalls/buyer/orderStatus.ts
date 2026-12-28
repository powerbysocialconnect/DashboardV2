export interface OrderState {
  paymentStatus: string;
  payoutStatus: string | null;
  fulfillmentStatus: string | null;
  orderStatus?: string | null;
  withdrawalStatus?: string | null;
  /** The seller is paid straight away, so the order is finished by delivery and not by the payout. */
  noHold?: boolean;
  buyerConfirmedAt?: string | null;
}

/** The colour of the status word. */
export type OrderTone = "" | "is-delivered" | "is-posted" | "is-problem";

export type OrderGroup = "way" | "finished" | "problem";

/** The one word a buyer sees for an order, and the filter it sits under. */
export function orderStatus(order: OrderState): { label: string; group: OrderGroup; tone: OrderTone } {
  if (order.paymentStatus === "refunded") return { label: "Refunded", group: "finished", tone: "" };
  if (order.fulfillmentStatus === "cancelled" || order.orderStatus === "cancelled") {
    return { label: "Cancelled", group: "finished", tone: "" };
  }
  if (order.payoutStatus === "dispute_lost") return { label: "Returned by bank", group: "finished", tone: "" };
  if (order.payoutStatus === "frozen" || order.payoutStatus === "disputed") {
    return { label: order.withdrawalStatus ? "Return requested" : "Problem open", group: "problem", tone: "is-problem" };
  }
  if (order.noHold) {
    if (order.withdrawalStatus === "requested" || order.withdrawalStatus === "approved") {
      return { label: "Return requested", group: "problem", tone: "is-problem" };
    }
    if (order.buyerConfirmedAt) return { label: "Completed", group: "finished", tone: "" };
    if (order.fulfillmentStatus === "delivered") return { label: "Delivered", group: "finished", tone: "is-delivered" };
  } else if (order.payoutStatus === "released") return { label: "Completed", group: "finished", tone: "" };
  if (order.fulfillmentStatus === "delivered") return { label: "Delivered", group: "way", tone: "is-delivered" };
  if (order.fulfillmentStatus === "shipped") return { label: "Posted", group: "way", tone: "is-posted" };
  return { label: "Paid", group: "way", tone: "" };
}

export const shortOrderId = (id: string) => id.slice(0, 8).toUpperCase();
