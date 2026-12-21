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
