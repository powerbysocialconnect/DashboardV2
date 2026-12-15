/**
 * Website plan switch: Premium Website, the larger Pro Website, the website
 * bundles and the price list of 15 Dec 2026.
 *
 * One off switch: NEXT_PUBLIC_WEBSITE_PLANS_LIVE. It is on only when the
 * value is exactly "true". It must be flipped together with the same switch
 * on the main site (lib/website-plans.ts in pixeocommerce).
 *
 * Off (default): Premium Website, Website + Blog and Website + Store + Blog
 * are not sellable, Pro Website keeps its old caps (2 GB storage, 25 GB
 * bandwidth) and every plan keeps today's price.
 * On: those plans are sellable, Pro Website gets 50 GB / 250 GB and the new
 * price list applies. Website + Bookings + Blog is "Coming soon" either way.
 *
 * The bandwidth numbers (100 GB Premium, 250 GB Pro) are approved by the
 * founder. Change them here, in this one place.
 */
export function isWebsitePlansLive(value: string | undefined): boolean {
  return value === "true";
}

// Direct reference so Next.js inlines it into the client bundle.
export const WEBSITE_PLANS_LIVE = isWebsitePlansLive(
  process.env.NEXT_PUBLIC_WEBSITE_PLANS_LIVE
);

export const PREMIUM_WEBSITE_NUMBERS = { storageGb: 10, bandwidthGbMonthly: 100 } as const;
export const PRO_WEBSITE_NUMBERS = { storageGb: 50, bandwidthGbMonthly: 250 } as const;
export const PRO_WEBSITE_BEFORE = { storageGb: 2, bandwidthGbMonthly: 25 } as const;

export function proWebsiteNumbers(live: boolean) {
  return live ? PRO_WEBSITE_NUMBERS : PRO_WEBSITE_BEFORE;
}

export interface PlanListPrice {
  monthly: number;
  yearly: number;
}

/** Today's prices, used while the switch is off. Plans not listed keep one price. */
export const PRICES_BEFORE: Readonly<Record<string, PlanListPrice>> = {
  "growth-site": { monthly: 15, yearly: 150 },
  "growth-store": { monthly: 15, yearly: 150 },
  "premium-site": { monthly: 20, yearly: 200 },
  "premium-store": { monthly: 20, yearly: 200 },
  "pro-site": { monthly: 30, yearly: 300 },
  "pro-store": { monthly: 40, yearly: 400 },
};

/** The founder's price list of 15 Dec 2026 (yearly = 10x monthly), used once the switch is on. */
export const PRICES_NEW: Readonly<Record<string, PlanListPrice>> = {
  "growth-site": { monthly: 25, yearly: 250 },
  "growth-store": { monthly: 25, yearly: 250 },
  "premium-site": { monthly: 40, yearly: 400 },
  "premium-store": { monthly: 40, yearly: 400 },
  "pro-site": { monthly: 50, yearly: 500 },
  "pro-store": { monthly: 50, yearly: 500 },
  "website-blog": { monthly: 60, yearly: 600 },
  "website-bookings-blog": { monthly: 70, yearly: 700 },
  "website-store-blog": { monthly: 89, yearly: 890 },
};

export function switchedPrice(slug: string, live: boolean): PlanListPrice | undefined {
  return live ? PRICES_NEW[slug] : PRICES_BEFORE[slug];
}

/** Website + Blog and Website + Store + Blog. Sold only while the switch is on. */
export const BUNDLE_PLAN_SLUGS = ["website-blog", "website-store-blog"] as const;

/** Shown as "Coming soon" only: quote requests, booking calendar and deposits are not built. Never sold. */
export const COMING_SOON_PLAN_SLUGS = ["website-bookings-blog"] as const;

/** All three bundles match Pro Website: 50 GB storage, 250 GB bandwidth a month. */
export const BUNDLE_NUMBERS = PRO_WEBSITE_NUMBERS;
