/**
 * PixeoCommerce Stalls — Stripe Price Env Var Resolver (GBP, USD, EUR)
 *
 * Reads Stripe Price IDs strictly from environment variables (never hard-coded).
 * USD and EUR prices may not exist yet; returns null gracefully when unset.
 */

import type { StallCurrency } from "./currencies";
import type { StallPlanTier } from "./plans";

export type StallThemeTierPrice = "199" | "299" | "499";

/** All live Stall Stripe prices have tax_behavior unspecified; set exclusive tax behaviour in Checkout. */
export const STALL_STRIPE_TAX_BEHAVIOR = "exclusive" as const;

export const STALL_PLAN_DISPLAY_PRICES: Record<
  StallCurrency,
  { plusMinor: number; proMinor: number }
> = {
  GBP: { plusMinor: 399, proMinor: 750 },
  USD: { plusMinor: 499, proMinor: 950 },
  EUR: { plusMinor: 449, proMinor: 850 },
};

export function getStallPlanStripePriceId(
  tier: Exclude<StallPlanTier, "basic">,
  currency: StallCurrency = "GBP"
): { priceId: string | null; envVar: string; fallbackToGbp: boolean } {
  const base = tier === "plus" ? "STRIPE_STALL_PLUS_MONTHLY" : "STRIPE_STALL_PRO_MONTHLY";
  const envVar = currency === "GBP" ? base : `${base}_${currency}`;
  const exact = process.env[envVar]?.trim() || null;
  if (exact) return { priceId: exact, envVar, fallbackToGbp: false };

  if (currency !== "GBP") {
    const gbp = process.env[base]?.trim() || null;
    return { priceId: gbp, envVar, fallbackToGbp: Boolean(gbp) };
  }
  return { priceId: null, envVar, fallbackToGbp: false };
}

export function getStallThemeStripePriceId(
  tier: StallThemeTierPrice,
  currency: StallCurrency = "GBP"
): { priceId: string | null; envVar: string; fallbackToGbp: boolean } {
  const base = `STRIPE_STALL_THEME_${tier}`;
  const envVar = currency === "GBP" ? base : `${base}_${currency}`;
  const exact = process.env[envVar]?.trim() || null;
  if (exact) return { priceId: exact, envVar, fallbackToGbp: false };

  if (currency !== "GBP") {
    const gbp = process.env[base]?.trim() || null;
    return { priceId: gbp, envVar, fallbackToGbp: Boolean(gbp) };
  }
  return { priceId: null, envVar, fallbackToGbp: false };
}
