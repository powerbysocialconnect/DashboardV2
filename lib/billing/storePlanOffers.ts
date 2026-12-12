import { getPlan } from "./plans";

/**
 * Store plans an owner can buy, as sold on www.pixeocommerce.com/pricing.
 * Prices and feature lines mirror that page; keep them in sync when pricing changes.
 * Payment itself happens on pixeocommerce.com (Stripe Checkout or a prorated plan
 * change), which then writes the new plan to stores.current_plan_name.
 */
export const PIXEO_ACCOUNT_BILLING_URL = "https://www.pixeocommerce.com/dashboard?tab=billing";

export type StorePlanKey = "starter" | "premium" | "pro" | "custom";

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

export const STORE_PLAN_OFFERS: StorePlanOffer[] = [
  {
    key: "starter",
    checkoutSlug: "starter-store",
    name: "Starter",
    description: "For sellers launching their first branded shop.",
    priceMonthly: 10,
    priceYearly: 100,
    features: ["Up to 50 products", "Free themes", "Custom domain", "Payment gateway setup", "Email support"],
    rank: 1,
  },
  {
    key: "premium",
    checkoutSlug: "premium-store",
    name: "Premium",
    description: "For brands growing their product range.",
    priceMonthly: 14.99,
    priceYearly: 144,
    features: ["Up to 100 products", "Every theme, including Premium", "Custom homepage banner", "Shipping and tax setup", "Priority email support"],
    rank: 2,
  },
  {
    key: "pro",
    checkoutSlug: "pro-store",
    name: "Pro",
    description: "For established shops with more to add.",
    priceMonthly: 40,
    priceYearly: 400,
    features: ["Unlimited products", "Every theme", "PixeoCommerce checkout page", "Third-party integrations", "Priority support"],
    rank: 3,
  },
  {
    key: "custom",
    checkoutSlug: "custom-store",
    name: "Custom",
    description: "For shops with a specialist brief.",
    priceMonthly: 200,
    priceYearly: 2000,
    features: ["Unlimited products", "Fully custom design", "Advanced integrations", "Blog, reviews and forms", "Dedicated account manager"],
    rank: 4,
  },
];

export const STORE_MAINTENANCE_OFFER = {
  checkoutSlug: "maintain-store",
  name: "Store Maintenance",
  description: "We look after your shop: monthly product and content updates, monitoring and fixes, priority support.",
  priceMonthly: 35,
  priceYearly: 336,
};

export interface CurrentStorePlan {
  /** null when the store has no plan assigned */
  label: string | null;
  /** Position on the Starter (1) to Custom (4) ladder; null when not on the ladder. */
  rank: number | null;
  key: StorePlanKey | null;
}

const RANK_BY_PLAN: Record<string, { rank: number; key: StorePlanKey | null; label: string }> = {
  launch: { rank: 0, key: null, label: "Launch" },
  starter: { rank: 1, key: "starter", label: "Starter" },
  "growth-store": { rank: 1.5, key: null, label: "Growth" },
  premium: { rank: 2, key: "premium", label: "Premium" },
  pro: { rank: 3, key: "pro", label: "Pro" },
  custom: { rank: 4, key: "custom", label: "Custom" },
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

/**
 * Plan to highlight when an owner arrives from a locked feature (?plan=premium).
 * Growth is not sold on its own, so Growth-level themes point at Premium.
 */
export function highlightedOfferKey(requested: string | null | undefined): StorePlanKey | null {
  const value = (requested || "").toLowerCase().trim();
  if (!value) return null;
  if (value.includes("growth")) return "premium";
  const match = STORE_PLAN_OFFERS.find((o) => value === o.key || value === o.checkoutSlug);
  return match ? match.key : null;
}

export function formatGbp(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `£${amount.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
