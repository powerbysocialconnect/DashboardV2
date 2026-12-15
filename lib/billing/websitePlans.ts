/**
 * Website plan switch (Premium Website and the larger Pro Website).
 *
 * One off switch: NEXT_PUBLIC_WEBSITE_PLANS_LIVE. It is on only when the
 * value is exactly "true". It must be flipped together with the same switch
 * on the main site (lib/website-plans.ts in pixeocommerce).
 *
 * Off (default): Premium Website is not sellable and Pro Website keeps its
 * old caps (2 GB storage, 25 GB bandwidth).
 * On: Premium Website is sellable and Pro Website gets 50 GB / 250 GB.
 *
 * The bandwidth numbers (100 GB Premium, 250 GB Pro) are a proposal that the
 * founder has NOT approved. Change them here, in this one place.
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
