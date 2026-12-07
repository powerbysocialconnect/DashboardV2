import { defaultShippingCountry, quoteShipping, type QuoteLine, type ShippingOption } from "./quote";
import type { Destination, ShippingProfile } from "./types";

export type CheckoutShippingResult =
  | {
      ok: true;
      /** null when nothing needs shipping. */
      option: ShippingOption | null;
      /** Countries Stripe may accept for the shipping address (locked to the quoted destination). */
      allowedCountries: string[];
      collectShippingAddress: boolean;
    }
  | { ok: false; status: number; code: string; message: string };

/**
 * Picks and re-prices the shipping option on the server. A client-sent rate id
 * is only a choice; its amount always comes from quoteShipping.
 */
export function resolveCheckoutShipping(input: {
  lines: QuoteLine[];
  discountedSubtotal: number;
  dest: Partial<Destination> | null | undefined;
  profiles: ShippingProfile[];
  freeShippingCoupon: boolean;
  requestedRateId?: string | null;
}): CheckoutShippingResult {
  if (!input.lines.some((l) => l.requiresShipping && l.qty > 0)) {
    return { ok: true, option: null, allowedCountries: [], collectShippingAddress: false };
  }

  const country = (input.dest?.country || defaultShippingCountry(input.profiles) || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    return { ok: false, status: 409, code: "NO_SHIPPING_ZONE", message: "We don't ship to this address yet." };
  }
  const dest: Destination = { country, postcode: input.dest?.postcode ?? null };

  const quote = quoteShipping({
    lines: input.lines,
    discountedSubtotal: input.discountedSubtotal,
    dest,
    profiles: input.profiles,
    freeShippingCoupon: input.freeShippingCoupon,
  });
  if (!quote.ok) {
    if (quote.reason === "nothing_to_ship") {
      return { ok: true, option: null, allowedCountries: [], collectShippingAddress: false };
    }
    if (quote.reason === "no_zone") {
      return { ok: false, status: 409, code: "NO_SHIPPING_ZONE", message: "We don't ship to this address yet." };
    }
    return { ok: false, status: 409, code: "NO_SHIPPING_RATE", message: "No delivery option fits this order. Please contact the store." };
  }

  let option = quote.options[0];
  if (input.requestedRateId) {
    const chosen = quote.options.find((o) => o.rateId === input.requestedRateId);
    if (!chosen) {
      return { ok: false, status: 400, code: "SHIPPING_RATE_INVALID", message: "That delivery option isn't available for this address. Please choose again." };
    }
    option = chosen;
  }

  return {
    ok: true,
    option,
    allowedCountries: [country],
    collectShippingAddress: option.kind !== "pickup",
  };
}
