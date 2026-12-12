import { defaultShippingCountry, quoteShipping, shippingCountries, type QuoteLine, type ShippingOption } from "./quote";
import type { Destination, ShippingProfile } from "./types";
import type { FreeShippingRule } from "../discounts/freeShippingRule";

export type CheckoutShippingResult =
  | {
      ok: true;
      /** null when nothing needs shipping. */
      option: ShippingOption | null;
      /** Countries Stripe may accept for the shipping address (locked to the quoted destination). */
      allowedCountries: string[];
      collectShippingAddress: boolean;
      /** The destination the price was quoted for (country is the default one when the shopper gave none). */
      quotedDest?: { country: string; postcode: string | null };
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
  freeShippingCoupon: FreeShippingRule | boolean | null;
  requestedRateId?: string | null;
  /** The store's own country, used when the shopper has not given one. */
  storeCountry?: string | null;
}): CheckoutShippingResult {
  if (!input.lines.some((l) => l.requiresShipping && l.qty > 0)) {
    return { ok: true, option: null, allowedCountries: [], collectShippingAddress: false };
  }

  const hasDest = Boolean(input.dest?.country);
  const country = (input.dest?.country || defaultShippingCountry(input.profiles, input.storeCountry) || "").toUpperCase();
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
  // Delivery is never picked for the shopper: with several options one must be named.
  if (quote.options.length > 1 && !input.requestedRateId) {
    return { ok: false, status: 400, code: "SHIPPING_RATE_REQUIRED", message: "Choose a delivery option." };
  }
  if (input.requestedRateId) {
    const chosen = quote.options.find((o) => o.rateId === input.requestedRateId);
    if (!chosen) {
      return { ok: false, status: 400, code: "SHIPPING_RATE_INVALID", message: "That delivery option isn't available for this address. Please choose again." };
    }
    option = chosen;
  }

  // With an address, Stripe is locked to that country. Without one (e.g. straight from the cart),
  // allow every country where the same rate costs the same, so the charge still matches the quote.
  let allowedCountries = [country];
  if (!hasDest) {
    allowedCountries = shippingCountries(input.profiles).filter((c) => {
      if (c === country) return true;
      const q = quoteShipping({
        lines: input.lines,
        discountedSubtotal: input.discountedSubtotal,
        dest: { country: c, postcode: null },
        profiles: input.profiles,
        freeShippingCoupon: input.freeShippingCoupon,
      });
      return q.ok && q.options.some((o) => o.rateId === option.rateId && o.amount === option.amount);
    });
  }

  return {
    ok: true,
    option,
    allowedCountries,
    collectShippingAddress: option.kind !== "pickup",
    quotedDest: { country: dest.country, postcode: dest.postcode ?? null },
  };
}
