export interface OrderState {
  paymentStatus: string;
  payoutStatus: string | null;
  fulfillmentStatus: string | null;
  withdrawalStatus?: string | null;
}

export type OrderGroup = "way" | "finished" | "problem";

/** The one word a buyer sees for an order, and the filter it sits under. */
export function orderStatus(order: OrderState): { label: string; group: OrderGroup; tone: "" | "is-accent" | "is-problem" } {
  if (order.paymentStatus === "refunded") return { label: "Refunded", group: "finished", tone: "" };
  if (order.payoutStatus === "frozen" || order.payoutStatus === "disputed") {
    return { label: order.withdrawalStatus ? "Return requested" : "Problem open", group: "problem", tone: "is-problem" };
  }
  if (order.payoutStatus === "released") return { label: "Completed", group: "finished", tone: "" };
  if (order.fulfillmentStatus === "delivered") return { label: "Delivered", group: "way", tone: "is-accent" };
  if (order.fulfillmentStatus === "shipped") return { label: "Posted", group: "way", tone: "" };
  return { label: "Paid", group: "way", tone: "" };
}

export const shortOrderId = (id: string) => id.slice(0, 8).toUpperCase();
