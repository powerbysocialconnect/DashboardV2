import { getPlan } from "./plans";
import { PRICES_NEW, WEBSITE_PLANS_LIVE, switchedPrice } from "./websitePlans";

/**
 * Plans an owner can buy, as sold on www.pixeocommerce.com/pricing.
 * Prices and feature lines mirror that page; keep them in sync when pricing changes.
 * Payment itself happens on pixeocommerce.com (Stripe Checkout or a prorated plan
 * change), which then writes the new plan to stores.current_plan_name.
 *
 * Prices follow NEXT_PUBLIC_WEBSITE_PLANS_LIVE (lib/billing/websitePlans.ts):
 * off shows today's prices, on shows the price list of 15 Dec 2026 and the bundles.
 */
const PIXEO_ACCOUNT_BILLING_URL = "https://www.pixeocommerce.com/dashboard?tab=billing";
export const PIXEO_CONTACT_URL = "https://www.pixeocommerce.com/contact";

export type StorePlanKey = "starter" | "growth" | "premium" | "pro" | "website-store-blog" | "custom";
export type WebsitePlanKey =
  | "basic-site"
  | "growth-site"
  | "premium-site"
  | "pro-site"
  | "website-blog"
  | "website-bookings-blog"
  | "website-store-blog"
  | "custom-site";
export type PlanOfferKey = StorePlanKey | WebsitePlanKey;

export interface StorePlanOffer {
  key: PlanOfferKey;
  /** Slug understood by pixeocommerce.com's ?change= handoff. */
  checkoutSlug: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  features: string[];
  rank: number;
  /** Shown as "Coming soon": never bought, the button asks to be told when it is ready. */
  comingSoon?: boolean;
}

function price(slug: string, live: boolean): { priceMonthly: number; priceYearly: number } {
  const p = switchedPrice(slug, live);
  if (!p) throw new Error(`No list price for ${slug}`);
  return { priceMonthly: p.monthly, priceYearly: p.yearly };
}

function bundlePrice(slug: string): { priceMonthly: number; priceYearly: number } {
  return { priceMonthly: PRICES_NEW[slug].monthly, priceYearly: PRICES_NEW[slug].yearly };
}

const WEBSITE_STORE_BLOG_FEATURES = [
  "Unlimited products",
  "Unlimited pages",
  "50 GB storage",
  "250 GB/mo bandwidth",
  "Everything in Website + Blog",
  "Cart and secure Stripe checkout",
  "Same store features as Pro Store",
];

// Mirrors the store plans in pixeocommerce-register lib/pricing-v2.ts (PRICING_PLANS, track "store"):
// same names, prices, caps (products, pages, storage, bandwidth) and highlights, in the same order.
// Store Maintenance is retired there (RETIRED_PLAN_SLUGS), so it is not offered here either.
export function storePlanOffers(live: boolean): StorePlanOffer[] {
  return [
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
      ...price("growth-store", live),
      features: ["Unlimited products", "Unlimited pages", "2 GB storage", "25 GB/mo bandwidth", "Premium template selection", "Basic shipping and tax setup", "Priority email support"],
      rank: 2,
    },
    {
      key: "premium",
      checkoutSlug: "premium-store",
      name: "Premium Store",
      description: "For brands growing their product range.",
      ...price("premium-store", live),
      features: ["Unlimited products", "Unlimited pages", "10 GB storage", "100 GB/mo bandwidth", "Custom homepage banner", "Premium template selection", "Shipping and tax setup", "Priority email support"],
      rank: 3,
    },
    {
      key: "pro",
      checkoutSlug: "pro-store",
      name: "Pro Store",
      description: "For established shops with more features to add.",
      ...price("pro-store", live),
      features: ["Unlimited products", "Unlimited pages", "50 GB storage", "250 GB/mo bandwidth", "Customised store layout", "Payment, shipping and tax setup", "Third-party integrations", "2 rounds of revisions"],
      rank: 4,
    },
    ...(live
      ? [
          {
            key: "website-store-blog" as const,
            checkoutSlug: "website-store-blog",
            name: "Website + Store + Blog",
            description: "A website, a blog and an online store in one plan.",
            ...bundlePrice("website-store-blog"),
            features: WEBSITE_STORE_BLOG_FEATURES,
            rank: 5,
          },
        ]
      : []),
    {
      key: "custom",
      checkoutSlug: "custom-store",
      name: "Custom Store",
      description: "For shops with a specialist brief.",
      priceMonthly: 200,
      priceYearly: 2000,
      features: ["Unlimited products", "Unlimited pages", "100 GB storage", "Unlimited bandwidth", "Fully custom design", "Advanced integrations", "Blog, reviews and forms", "Dedicated account manager"],
      rank: 6,
    },
  ];
}

// Mirrors the website plans in pixeocommerce-register lib/pricing-v2.ts (track "site").
// Website + Bookings + Blog is shown as "Coming soon" only and is never bought.
export function websitePlanOffers(live: boolean): StorePlanOffer[] {
  return [
    {
      key: "basic-site",
      checkoutSlug: "basic-site",
      name: "Entry Website",
      description: "For freelancers and small businesses.",
      priceMonthly: 10,
      priceYearly: 100,
      features: ["3 pages", "1 GB storage", "15 GB/mo bandwidth", "Choice of 2 templates", "Full colours and fonts", "Contact form with email alerts", "Remove PixeoCommerce branding"],
      rank: 1,
    },
    {
      key: "growth-site",
      checkoutSlug: "growth-site",
      name: "Growth Website",
      description: "For businesses that keep adding pages.",
      ...price("growth-site", live),
      features: ["Unlimited pages", "2 GB storage", "25 GB/mo bandwidth", "Premium templates", "Full colours and fonts", "Contact form with email alerts", "Newsletter and third-party integrations"],
      rank: 2,
    },
    ...(live
      ? [
          {
            key: "premium-site" as const,
            checkoutSlug: "premium-site",
            name: "Premium Website",
            description: "For businesses with more to show.",
            ...price("premium-site", true),
            features: ["Unlimited pages", "10 GB storage", "100 GB/mo bandwidth", "Premium templates", "Full colours and fonts", "Contact form with email alerts", "Remove PixeoCommerce branding"],
            rank: 3,
          },
          {
            key: "pro-site" as const,
            checkoutSlug: "pro-site",
            name: "Pro Website",
            description: "For businesses with lots of media and visitors.",
            ...price("pro-site", true),
            features: ["Unlimited pages", "50 GB storage", "250 GB/mo bandwidth", "Premium templates", "Full colours and fonts", "Contact form with email alerts", "Priority email support"],
            rank: 4,
          },
          {
            key: "website-blog" as const,
            checkoutSlug: "website-blog",
            name: "Website + Blog",
            description: "Everything in Pro Website, plus a blog.",
            ...bundlePrice("website-blog"),
            features: ["Unlimited pages", "50 GB storage", "250 GB/mo bandwidth", "Everything in Pro Website", "Blog with unlimited posts", "Latest posts section for your pages", "SEO title and description for every post"],
            rank: 5,
          },
          {
            key: "website-bookings-blog" as const,
            checkoutSlug: "website-bookings-blog",
            name: "Website + Bookings + Blog",
            description: "Website + Blog with quote requests and bookings.",
            ...bundlePrice("website-bookings-blog"),
            features: ["Unlimited pages", "50 GB storage", "250 GB/mo bandwidth", "Everything in Website + Blog", "Quote requests", "Booking calendar", "Deposits paid through Stripe"],
            rank: 6,
            comingSoon: true,
          },
          {
            key: "website-store-blog" as const,
            checkoutSlug: "website-store-blog",
            name: "Website + Store + Blog",
            description: "A website, a blog and an online store in one plan.",
            ...bundlePrice("website-store-blog"),
            features: WEBSITE_STORE_BLOG_FEATURES,
            rank: 7,
          },
        ]
      : []),
    {
      key: "custom-site",
      checkoutSlug: "custom-site",
      name: "Custom Site",
      description: "For businesses with a more complex brief.",
      priceMonthly: 179,
      priceYearly: 1718,
      features: live
        ? ["Unlimited pages", "100 GB storage", "Unlimited bandwidth", "Custom design based on your brief", "Blog included", "Advanced integrations", "Dedicated account manager"]
        : ["Unlimited pages", "100 GB storage", "Unlimited bandwidth", "Custom design based on your brief", "Advanced integrations", "Dedicated account manager"],
      rank: 8,
    },
  ];
}

export const STORE_PLAN_OFFERS: StorePlanOffer[] = storePlanOffers(WEBSITE_PLANS_LIVE);
export const WEBSITE_PLAN_OFFERS: StorePlanOffer[] = websitePlanOffers(WEBSITE_PLANS_LIVE);

/** "Tell me when it's ready" link for a plan that is not on sale yet. */
export function comingSoonUrl(checkoutSlug: string): string {
  return `${PIXEO_CONTACT_URL}?plan=${encodeURIComponent(checkoutSlug)}`;
}

export interface CurrentStorePlan {
  /** null when the store has no plan assigned */
  label: string | null;
  /** Position on the plan ladder (store or website); null when not on the ladder. */
  rank: number | null;
  key: PlanOfferKey | null;
}

const RANK_BY_PLAN: Record<string, { rank: number; key: StorePlanKey | null; label: string }> = {
  launch: { rank: 0, key: null, label: "Launch Store" },
  starter: { rank: 1, key: "starter", label: "Entry Online Store" },
  "growth-store": { rank: 2, key: "growth", label: "Growth Store" },
  premium: { rank: 3, key: "premium", label: "Premium Store" },
  pro: { rank: 4, key: "pro", label: "Pro Store" },
  "website-store-blog": { rank: 5, key: "website-store-blog", label: "Website + Store + Blog" },
  custom: { rank: 6, key: "custom", label: "Custom Store" },
};

const WEBSITE_RANK_BY_PLAN: Record<string, { rank: number; key: WebsitePlanKey; label: string }> = {
  "basic-site": { rank: 1, key: "basic-site", label: "Entry Website" },
  "growth-site": { rank: 2, key: "growth-site", label: "Growth Website" },
  "premium-site": { rank: 3, key: "premium-site", label: "Premium Website" },
  "pro-site": { rank: 4, key: "pro-site", label: "Pro Website" },
  "website-blog": { rank: 5, key: "website-blog", label: "Website + Blog" },
  "website-store-blog": { rank: 7, key: "website-store-blog", label: "Website + Store + Blog" },
  "custom-site": { rank: 8, key: "custom-site", label: "Custom Site" },
};

export function resolveCurrentStorePlan(planName: string | null | undefined): CurrentStorePlan {
  if (!planName || !planName.trim()) return { label: null, rank: null, key: null };
  const plan = getPlan(planName);
  const known = RANK_BY_PLAN[plan.name];
  if (known) return { label: known.label, rank: known.rank, key: known.key };
  if (plan.name === "maintenance") return { label: "Store Maintenance", rank: null, key: null };
  return { label: plan.displayName, rank: null, key: null };
}

/** Same as resolveCurrentStorePlan, on the website ladder (Entry Website 1 to Custom Site 8). */
export function resolveCurrentWebsitePlan(planName: string | null | undefined): CurrentStorePlan {
  if (!planName || !planName.trim()) return { label: null, rank: null, key: null };
  const plan = getPlan(planName);
  const known = WEBSITE_RANK_BY_PLAN[plan.name];
  if (known) return { label: known.label, rank: known.rank, key: known.key };
  return { label: plan.displayName, rank: null, key: null };
}

export type OfferAction = "current" | "upgrade" | "switch" | "choose" | "coming-soon";

export function offerAction(current: CurrentStorePlan, offer: StorePlanOffer): OfferAction {
  if (current.key === offer.key) return "current";
  if (offer.comingSoon) return "coming-soon";
  if (current.label === null) return "choose";
  if (current.rank === null) return "switch";
  return offer.rank > current.rank ? "upgrade" : "switch";
}

/** Opens pixeocommerce.com Billing on this site. Each site has its own plan. */
export function accountBillingUrl(siteId?: string | null): string {
  return siteId ? `${PIXEO_ACCOUNT_BILLING_URL}&site=${encodeURIComponent(siteId)}` : PIXEO_ACCOUNT_BILLING_URL;
}

/** Same, with the Change plan dialog on this plan. */
export function planChangeUrl(checkoutSlug: string, siteId?: string | null): string {
  return `${accountBillingUrl(siteId)}&change=${encodeURIComponent(checkoutSlug)}`;
}

/** Plan to highlight when an owner arrives from a locked feature (?plan=premium). */
export function highlightedOfferKey(
  requested: string | null | undefined,
  offers: StorePlanOffer[] = STORE_PLAN_OFFERS
): PlanOfferKey | null {
  const value = (requested || "").toLowerCase().trim();
  if (!value) return null;
  const match = offers.find(
    (o) => !o.comingSoon && (value === o.key || value === o.checkoutSlug || value === o.name.toLowerCase())
  ) ?? offers.find((o) => o.key === `${value}-site`); // a theme lock sends "premium"; on a website that is Premium Website
  return match ? match.key : null;
}

export function formatGbp(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `£${amount.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
