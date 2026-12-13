import { getPlan } from "./plans";

/**
 * Store plans an owner can buy, as sold on www.pixeocommerce.com/pricing.
 * Prices and feature lines mirror that page; keep them in sync when pricing changes.
 * Payment itself happens on pixeocommerce.com (Stripe Checkout or a prorated plan
 * change), which then writes the new plan to stores.current_plan_name.
 */
export const PIXEO_ACCOUNT_BILLING_URL = "https://www.pixeocommerce.com/dashboard?tab=billing";

export type StorePlanKey = "starter" | "growth" | "premium" | "pro" | "custom";

export interface StorePlanOffer {
  key: StorePlanKey;
  /** Slug understood by pixeocommerce.com's ?change= handoff. */
  checkoutSlug: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  features: string[];
  rank: number;
}

// Mirrors the store plans in pixeocommerce-register lib/pricing-v2.ts (PRICING_PLANS, track "store"):
// same names, prices, caps (products, pages, storage, bandwidth) and highlights, in the same order.
// Store Maintenance is retired there (RETIRED_PLAN_SLUGS), so it is not offered here either.
export const STORE_PLAN_OFFERS: StorePlanOffer[] = [
  {
    key: "starter",
    checkoutSlug: "starter-store",
    name: "Entry Online Store",
    description: "For sellers launching their first branded shop.",
    priceMonthly: 10,
    priceYearly: 100,
    features: ["50 products", "5 pages", "1 GB storage", "15 GB/mo bandwidth", "Standard template customisation", "Payment gateway setup", "Email support"],
    rank: 1,
  },
  {
    key: "growth",
    checkoutSlug: "growth-store",
    name: "Growth Store",
    description: "For shops that are outgrowing the entry plan.",
    priceMonthly: 15,
    priceYearly: 150,
    features: ["Unlimited products", "Unlimited pages", "2 GB storage", "25 GB/mo bandwidth", "Premium template selection", "Basic shipping and tax setup", "Priority email support"],
    rank: 2,
  },
  {
    key: "premium",
    checkoutSlug: "premium-store",
    name: "Premium Store",
    description: "For brands growing their product range.",
    priceMonthly: 20,
    priceYearly: 200,
    features: ["Unlimited products", "Unlimited pages", "10 GB storage", "100 GB/mo bandwidth", "Custom homepage banner", "Premium template selection", "Shipping and tax setup", "Priority email support"],
    rank: 3,
  },
  {
    key: "pro",
    checkoutSlug: "pro-store",
    name: "Pro Store",
    description: "For established shops with more features to add.",
    priceMonthly: 40,
    priceYearly: 400,
    features: ["Unlimited products", "Unlimited pages", "50 GB storage", "250 GB/mo bandwidth", "Customised store layout", "Payment, shipping and tax setup", "Third-party integrations", "2 rounds of revisions"],
    rank: 4,
  },
  {
    key: "custom",
    checkoutSlug: "custom-store",
    name: "Custom Store",
    description: "For shops with a specialist brief.",
    priceMonthly: 200,
    priceYearly: 2000,
    features: ["Unlimited products", "Unlimited pages", "100 GB storage", "Unlimited bandwidth", "Fully custom design", "Advanced integrations", "Blog, reviews and forms", "Dedicated account manager"],
    rank: 5,
  },
];

export interface CurrentStorePlan {
  /** null when the store has no plan assigned */
  label: string | null;
  /** Position on the Starter (1) to Custom (4) ladder; null when not on the ladder. */
  rank: number | null;
  key: StorePlanKey | null;
}

const RANK_BY_PLAN: Record<string, { rank: number; key: StorePlanKey | null; label: string }> = {
  launch: { rank: 0, key: null, label: "Launch Store" },
  starter: { rank: 1, key: "starter", label: "Entry Online Store" },
  "growth-store": { rank: 2, key: "growth", label: "Growth Store" },
  premium: { rank: 3, key: "premium", label: "Premium Store" },
  pro: { rank: 4, key: "pro", label: "Pro Store" },
  custom: { rank: 5, key: "custom", label: "Custom Store" },
};

export function resolveCurrentStorePlan(planName: string | null | undefined): CurrentStorePlan {
  if (!planName || !planName.trim()) return { label: null, rank: null, key: null };
  const plan = getPlan(planName);
  const known = RANK_BY_PLAN[plan.name];
  if (known) return { label: known.label, rank: known.rank, key: known.key };
  if (plan.name === "maintenance") return { label: "Store Maintenance", rank: null, key: null };
  return { label: plan.displayName, rank: null, key: null };
}

export type OfferAction = "current" | "upgrade" | "switch" | "choose";

export function offerAction(current: CurrentStorePlan, offer: StorePlanOffer): OfferAction {
  if (current.label === null) return "choose";
  if (current.key === offer.key) return "current";
  if (current.rank === null) return "switch";
  return offer.rank > current.rank ? "upgrade" : "switch";
}

/** Opens pixeocommerce.com Billing with the Change plan dialog on this plan. */
export function planChangeUrl(checkoutSlug: string): string {
  return `${PIXEO_ACCOUNT_BILLING_URL}&change=${encodeURIComponent(checkoutSlug)}`;
}

/** Plan to highlight when an owner arrives from a locked feature (?plan=premium). */
export function highlightedOfferKey(requested: string | null | undefined): StorePlanKey | null {
  const value = (requested || "").toLowerCase().trim();
  if (!value) return null;
  const match = STORE_PLAN_OFFERS.find((o) => value === o.key || value === o.checkoutSlug);
  return match ? match.key : null;
}

export function formatGbp(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `£${amount.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
