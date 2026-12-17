import { toCheckoutItem, type CartLineLike } from "./cartLine";
import { readErrorMessage } from "../apiErrorMessage";

/**
 * One place that asks the store for a Stripe payment page. The cart page, both cart drawers and
 * "Buy now" all call this, so they send the same request and handle the answer the same way.
 * Prices and delivery are re-checked on the server; the expected_* numbers only let it say
 * "the total has changed" instead of charging something the shopper did not see.
 */
export interface StartCheckoutInput {
  storeId: string;
  subdomain: string;
  origin: string;
  items: CartLineLike[];
  orderNote?: string | null;
  discountCode?: string | null;
  expectedSubtotal: number;
  expectedDiscount: number;
  /** Where the shopper chose to ship. Omitted for a bag with nothing to ship. */
  country?: string | null;
  postcode?: string | null;
  shippingRateId?: string | null;
  /** True when the shopper is on the store's own host (subdomain or custom domain) so return URLs omit /store/<sub>. */
  shortUrls?: boolean;
}

export type StartCheckoutResult =
  | { kind: "redirect"; url: string }
  | { kind: "price_changed"; error: any }
  | { kind: "error"; message: string };

export const CHECKOUT_FALLBACK_MESSAGE = "We could not start the payment. Please try again.";

export function buildCheckoutBody(input: StartCheckoutInput) {
  const country = (input.country || "").trim().toUpperCase();
  const postcode = (input.postcode || "").trim();
  const prefix = input.shortUrls ? "" : `/store/${input.subdomain}`;
  return {
    items: input.items.map((item) => toCheckoutItem(item)),
    order_note: input.orderNote || null,
    discount_code: input.discountCode || null,
    expected_subtotal: input.expectedSubtotal,
    expected_discount: input.expectedDiscount,
    ...(country ? { shipping_address: { country, postcode: postcode || null } } : {}),
    ...(input.shippingRateId ? { shipping_rate_id: input.shippingRateId } : {}),
    success_url: `${input.origin}${prefix}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.origin}${prefix}/cart`,
  };
}

export async function startCheckout(
  input: StartCheckoutInput,
  fetchImpl: typeof fetch = fetch
): Promise<StartCheckoutResult> {
  try {
    const response = await fetchImpl(`/api/headless/stores/${input.storeId}/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildCheckoutBody(input)),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 409 && data?.error?.code === "PRICE_CHANGED") {
      return { kind: "price_changed", error: data.error };
    }
    if (data?.url && typeof data.url === "string") return { kind: "redirect", url: data.url };
    return { kind: "error", message: readErrorMessage(data, CHECKOUT_FALLBACK_MESSAGE) };
  } catch {
    return { kind: "error", message: CHECKOUT_FALLBACK_MESSAGE };
  }
}
