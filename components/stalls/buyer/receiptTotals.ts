export interface ReceiptOrder {
  is_stall_order: boolean | null;
  subtotal: number | string | null;
  shipping_cost: number | string | null;
  discount_amount: number | string | null;
  discount_minor: number | string | null;
  buyer_protection_fee_minor: number | string | null;
  tax_minor: number | string | null;
  total: number | string | null;
  refunded_amount: number | string | null;
}

export const toMinor = (amount: number | string | null | undefined) => Math.round(Number(amount ?? 0) * 100);

/**
 * Line total in minor units. Store webhook orders save `price` as the line total alongside `unit_price`;
 * stall orders save `price` as the unit price without `unit_price`.
 */
export function receiptLineMinor(item: { price?: number; unit_price?: number | null; quantity?: number }): number {
  const qty = Number(item.quantity) || 1;
  if (item.unit_price != null) return toMinor(item.price);
  return toMinor(item.price) * qty;
}

/**
 * The money rows of a receipt, in minor units. The rows must add up to the total.
 * Stall orders save `subtotal` after the discount and charge prices with tax included. Store orders
 * save `subtotal` before the discount and add tax on top.
 */
export function receiptTotals(
  order: ReceiptOrder,
  items: Array<{ price?: number; unit_price?: number | null; quantity?: number }>
) {
  const stall = Boolean(order.is_stall_order);
  const discount =
    Number(order.discount_minor ?? 0) > 0 ? Math.round(Number(order.discount_minor)) : toMinor(order.discount_amount);
  const lines = items.reduce((sum, it) => sum + receiptLineMinor(it), 0);
  const tax = Math.round(Number(order.tax_minor ?? 0));
  return {
    items: order.subtotal == null ? lines : toMinor(order.subtotal) + (stall ? discount : 0),
    postage: toMinor(order.shipping_cost),
    discount,
    buyerProtection: Math.round(Number(order.buyer_protection_fee_minor ?? 0)),
    /** Tax added on top of the rows above. */
    addedTax: stall ? 0 : tax,
    /** Tax that is already inside the total. */
    includedTax: stall ? tax : 0,
    total: toMinor(order.total),
    refunded: toMinor(order.refunded_amount),
  };
}
