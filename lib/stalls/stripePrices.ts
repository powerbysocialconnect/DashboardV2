/**
 * PixeoCommerce Stalls — Stripe Price Env Var Resolver (GBP, USD, EUR)
 *
 * Reads Stripe Price IDs strictly from environment variables (never hard-coded).
 * Should-Fix (j): NEVER fall back to GBP when USD or EUR price ID is missing; fail explicitly.
 */

import type { StallCurrency } from "./currencies";
import type { StallPlanTier } from "./plans";

export type StallThemeTierPrice = "199" | "299" | "499";

/** Buyer Protection & EU consumer prices are shown tax-inclusive. */
export const STALL_STRIPE_TAX_BEHAVIOR = "inclusive" as const;

export const STALL_PLAN_DISPLAY_PRICES: Record<
  StallCurrency,
  { plusMinor: number; proMinor: number }
> = {
  GBP: { plusMinor: 399, proMinor: 750 },
  USD: { plusMinor: 499, proMinor: 950 },
  EUR: { plusMinor: 449, proMinor: 850 },
};

export interface ResolvedStripePrice {
  priceId: string | null;
  envVar: string;
  currency: StallCurrency;
  error?: string;
}

export function getStallPlanStripePriceId(
  tier: Exclude<StallPlanTier, "basic">,
  currency: StallCurrency = "GBP"
): ResolvedStripePrice {
  const base = tier === "plus" ? "STRIPE_STALL_PLUS_MONTHLY" : "STRIPE_STALL_PRO_MONTHLY";
  const envVar = currency === "GBP" ? base : `${base}_${currency}`;
  const exact = process.env[envVar]?.trim() || null;
  if (exact) return { priceId: exact, envVar, currency };

  return {
    priceId: null,
    envVar,
    currency,
    error: `Missing Stripe price ID for ${currency} (${envVar}).`,
  };
}

export function getStallThemeStripePriceId(
  tier: StallThemeTierPrice,
  currency: StallCurrency = "GBP"
): ResolvedStripePrice {
  const base = `STRIPE_STALL_THEME_${tier}`;
  const envVar = currency === "GBP" ? base : `${base}_${currency}`;
  const exact = process.env[envVar]?.trim() || null;
  if (exact) return { priceId: exact, envVar, currency };

  return {
    priceId: null,
    envVar,
    currency,
    error: `Missing Stripe theme price ID for ${currency} (${envVar}).`,
  };
}
