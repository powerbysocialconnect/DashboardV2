export interface StallOrderSummaryInput {
  status?: string | null;
  payment_status?: string | null;
  payout_status?: string | null;
  refund_status?: string | null;
  fulfillment_status?: string | null;
  products?: Array<{ quantity?: number | null }> | null;
}

export interface StallOrderSummary {
  paidOrderCount: number;
  itemsSold: number;
  toShipCount: number;
  refundedOrderCount: number;
  itemsRefunded: number;
}

export function isPaidNonRefundedStallOrder(order: StallOrderSummaryInput): boolean {
  if (order.payment_status !== "paid") return false;
  if (order.status === "refunded") return false;
  if (order.payout_status === "refunded") return false;
  if (order.refund_status === "refunded") return false;
  return true;
}

/** Bought and then fully refunded. Expired and failed checkouts were never sales, so they do not count. */
function isRefundedStallOrder(order: StallOrderSummaryInput): boolean {
  if (order.payment_status !== "paid" && order.payment_status !== "refunded") return false;
  return !isPaidNonRefundedStallOrder(order);
}

function countItems(order: StallOrderSummaryInput): number {
  let count = 0;
  for (const line of order.products ?? []) {
    const qty = Number(line?.quantity ?? 1);
    if (Number.isFinite(qty) && qty > 0) count += qty;
  }
  return count;
}

export function summarizeStallOrders(
  orders: readonly StallOrderSummaryInput[] | null | undefined
): StallOrderSummary {
  let paidOrderCount = 0;
  let itemsSold = 0;
  let toShipCount = 0;
  let refundedOrderCount = 0;
  let itemsRefunded = 0;

  for (const order of orders ?? []) {
    if (isRefundedStallOrder(order)) {
      refundedOrderCount += 1;
      itemsRefunded += countItems(order);
    }
    if (!isPaidNonRefundedStallOrder(order)) continue;
    paidOrderCount += 1;
    if (order.fulfillment_status === "unfulfilled") {
      toShipCount += 1;
    }
    itemsSold += countItems(order);
  }

  return { paidOrderCount, itemsSold, toShipCount, refundedOrderCount, itemsRefunded };
}
