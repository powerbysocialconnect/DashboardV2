/** Where the cart's discount code box shows, and whether it checks codes on the server. No React here, so tests can use it. */
export interface DiscountModeInput {
  stall: { discountCodes?: boolean } | null | undefined;
  isPreview: boolean;
  isSample: boolean;
  isDemo: boolean;
}

/**
 * `show`: live Pro stalls, the editor preview of a Pro stall, and demo or sample carts (no stall).
 * `live`: only a real Pro stall outside any preview, sample or demo. Elsewhere the box is a placeholder.
 */
export function discountBoxMode({ stall, isPreview, isSample, isDemo }: DiscountModeInput): { show: boolean; live: boolean } {
  const pro = Boolean(stall?.discountCodes);
  const live = pro && !isPreview && !isSample && !isDemo;
  const show = isDemo || live || (stall ? pro : isSample || isPreview);
  return { show, live };
}

/** The body every stall cart sends to checkout. The server works out the discount again from the code. */
export function buildStallCheckoutBody(input: {
  items: Array<{ id: string; variantId?: string; quantity: number; offerToken?: string }>;
  shippingServiceId: string | undefined;
  buyerCountry: string | undefined;
  digitalWaiverAccepted: boolean;
  discountCode?: string | null;
}) {
  return {
    items: input.items.map((it) => ({
      productId: it.id.split("|")[0],
      ...(it.variantId ? { variantId: it.variantId } : {}),
      quantity: it.quantity,
      offerToken: it.offerToken,
    })),
    shippingServiceId: input.shippingServiceId,
    buyerCountry: input.buyerCountry,
    digitalWaiverAccepted: input.digitalWaiverAccepted,
    ...(input.discountCode ? { discountCode: input.discountCode } : {}),
  };
}

/** The store checkout body for a store that was a stall. */
export function buildStoreCheckoutBody(input: {
  items: Array<{ id: string; variantId?: string; quantity: number; offerToken?: string }>;
  shippingRateId: string | undefined;
  buyerCountry: string | undefined;
  digitalWaiverAccepted?: boolean;
  discountCode?: string | null;
}) {
  return {
    items: input.items.map((it) => ({
      productId: it.id.split("|")[0],
      ...(it.variantId ? { variantId: it.variantId } : {}),
      quantity: it.quantity,
      ...(it.offerToken ? { offerToken: it.offerToken } : {}),
    })),
    ...(input.digitalWaiverAccepted ? { digital_waiver_accepted: true } : {}),
    ...(input.shippingRateId ? { shipping_rate_id: input.shippingRateId } : {}),
    ...(input.buyerCountry ? { shipping_address: { country: input.buyerCountry } } : {}),
    ...(input.discountCode ? { discount_code: input.discountCode } : {}),
  };
}

/** What a store code takes off a bag, in minor units. Checkout works it out again on the server. */
export function storeCodeDiscountMinor(
  discount: { type?: string; value?: number | string; min_order_amount?: number | string | null },
  subtotalMinor: number
): number | null {
  if (subtotalMinor < Math.round((Number(discount.min_order_amount) || 0) * 100)) return null;
  const value = Number(discount.value) || 0;
  if (discount.type === "percentage") return Math.round((subtotalMinor * value) / 100);
  if (discount.type === "fixed") return Math.min(subtotalMinor, Math.round(value * 100));
  return 0;
}
