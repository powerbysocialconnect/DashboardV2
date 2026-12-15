import {
  BUNDLE_NUMBERS,
  PREMIUM_WEBSITE_NUMBERS,
  PRICES_NEW,
  WEBSITE_PLANS_LIVE,
  proWebsiteNumbers,
  switchedPrice,
} from "./websitePlans";

/** Price of a plan on the switched price list (lib/billing/websitePlans.ts). */
function listPrice(slug: string): { priceMonthly: number; priceYearly: number } {
  const price = switchedPrice(slug, WEBSITE_PLANS_LIVE);
  if (!price) throw new Error(`No list price for ${slug}`);
  return { priceMonthly: price.monthly, priceYearly: price.yearly };
}

function bundlePrice(slug: string): { priceMonthly: number; priceYearly: number } {
  return { priceMonthly: PRICES_NEW[slug].monthly, priceYearly: PRICES_NEW[slug].yearly };
}

export interface PlanDefinition {
  name: string;
  displayName: string;
  maxProducts: number | null;
  maxPages: number | null;
  maxOrdersPerMonth: number | null;
  maxStorageMb: number;
  maxBandwidthGbMonthly: number | null;
  allowedThemes?: string[] | null;
  customDomain: boolean;
  includesDomainOnAnnual: boolean;
  sellable: boolean;
  /** Shown to owners as "Coming soon": never sold, previewed or changed to. */
  comingSoon?: boolean;
  features: {
    customDomain: boolean;
    themeCustomization: boolean;
    premiumThemes: boolean;
    prioritySupport: boolean;
    analytics: boolean;
    discountCodes: boolean;
    multipleImages: boolean;
    sectionEditing: boolean;
    removeBranding: boolean;
    /** Owner may switch on the PixeoCommerce checkout page before Stripe (Pro and Custom only). */
    checkoutPage: boolean;
    contactEmailNotify: boolean;
    blogSupport?: boolean;
    customDesign?: boolean;
    /** Quote requests, booking calendar and deposits. Not built yet, so never true. */
    bookings?: boolean;
  };
  priceMonthly: number;
  priceYearly: number;
  trialDays: number;
  /** Percentage fee taken from each sale (0 = no fee) */
  transactionFeePercent: number;
  isOneTime?: boolean;
  projectMessagesPerMonth: number | null;
  projectAttachmentsPerMonth: number | null;
  replyTimePromise: string;
}

const planDefinitions = {
  launch: {
    name: "launch",
    displayName: "Launch Store",
    maxProducts: null,
    maxPages: 5,
    maxOrdersPerMonth: null,
    maxStorageMb: 1024,
    maxBandwidthGbMonthly: 15,
    allowedThemes: ["core", "motion", "velune"],
    customDomain: false,
    includesDomainOnAnnual: false,
    sellable: true,
    features: {
      customDomain: false,
      themeCustomization: false,
      premiumThemes: false,
      prioritySupport: false,
      analytics: false,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: false,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    priceMonthly: 1, // One-time £1 represented here
    priceYearly: 1,
    trialDays: 90,
    transactionFeePercent: 0,
    isOneTime: true,
    projectMessagesPerMonth: 10,
    projectAttachmentsPerMonth: 3,
    replyTimePromise: "2 business days",
  },
  starter: {
    name: "starter",
    displayName: "Entry Online Store",
    maxProducts: 50,
    maxPages: 5,
    maxOrdersPerMonth: null,
    maxStorageMb: 1024,
    maxBandwidthGbMonthly: 15,
    allowedThemes: ["core", "motion", "velune"],
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: false,
      prioritySupport: false,
      analytics: false,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    priceMonthly: 10,
    priceYearly: 100,
    trialDays: 14,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 30,
    projectAttachmentsPerMonth: 10,
    replyTimePromise: "1–2 business days",
  },
  "growth-store": {
    name: "growth-store",
    displayName: "Growth Store",
    maxProducts: null,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 2048,
    maxBandwidthGbMonthly: 25,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: false,
      analytics: true,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    ...listPrice("growth-store"),
    trialDays: 14,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 50,
    projectAttachmentsPerMonth: 20,
    replyTimePromise: "1–2 business days",
  },
  premium: {
    name: "premium",
    displayName: "Premium Store",
    maxProducts: null,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 10240,
    maxBandwidthGbMonthly: 100,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: false,
      analytics: true,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    ...listPrice("premium-store"),
    trialDays: 14,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 100,
    projectAttachmentsPerMonth: 30,
    replyTimePromise: "1 business day",
  },
  maintenance: {
    name: "maintenance",
    displayName: "🔧 Store Maintenance",
    maxProducts: null,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 2048,
    maxBandwidthGbMonthly: 25,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: false,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    priceMonthly: 35,
    priceYearly: 350,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  pro: {
    name: "pro",
    displayName: "Pro Store",
    maxProducts: null,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 51200,
    maxBandwidthGbMonthly: 250,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: true,
      contactEmailNotify: true,
      blogSupport: true,
    },
    ...listPrice("pro-store"),
    trialDays: 14,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  custom: {
    name: "custom",
    displayName: "Custom Store",
    maxProducts: null,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 102400,
    maxBandwidthGbMonthly: null,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: true,
      contactEmailNotify: true,
      blogSupport: true,
      customDesign: true,
    },
    priceMonthly: 200,
    priceYearly: 2000,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  "starter-site": {
    name: "starter-site",
    displayName: "Starter Site",
    maxProducts: null,
    maxPages: 5,
    maxOrdersPerMonth: null,
    maxStorageMb: 1024,
    maxBandwidthGbMonthly: 15,
    allowedThemes: ["core", "motion", "velune"],
    customDomain: false,
    includesDomainOnAnnual: false,
    sellable: false,
    features: {
      customDomain: false,
      themeCustomization: false,
      premiumThemes: false,
      prioritySupport: false,
      analytics: false,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: false,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    priceMonthly: 1,
    priceYearly: 1,
    trialDays: 90,
    transactionFeePercent: 0,
    isOneTime: true,
    projectMessagesPerMonth: 10,
    projectAttachmentsPerMonth: 3,
    replyTimePromise: "2 business days",
  },
  "basic-site": {
    name: "basic-site",
    displayName: "Entry Website",
    maxProducts: 0,
    maxPages: 3,
    maxOrdersPerMonth: null,
    maxStorageMb: 1024,
    maxBandwidthGbMonthly: 15,
    allowedThemes: ["core", "motion", "velune"],
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: false,
      prioritySupport: false,
      analytics: false,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    priceMonthly: 10,
    priceYearly: 100,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 20,
    projectAttachmentsPerMonth: 5,
    replyTimePromise: "1–2 business days",
  },
  "growth-site": {
    name: "growth-site",
    displayName: "Growth Website",
    maxProducts: 0,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 2048,
    maxBandwidthGbMonthly: 25,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: false,
      analytics: true,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    ...listPrice("growth-site"),
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 50,
    projectAttachmentsPerMonth: 15,
    replyTimePromise: "1–2 business days",
  },
  "maintenance-site": {
    name: "maintenance-site",
    displayName: "Maintenance Site",
    maxProducts: 0,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 2048,
    maxBandwidthGbMonthly: 25,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: false,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    priceMonthly: 20,
    priceYearly: 200,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  "premium-site": {
    name: "premium-site",
    displayName: "Premium Website",
    maxProducts: 0,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: PREMIUM_WEBSITE_NUMBERS.storageGb * 1024,
    maxBandwidthGbMonthly: PREMIUM_WEBSITE_NUMBERS.bandwidthGbMonthly,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: WEBSITE_PLANS_LIVE,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: false,
      analytics: true,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
    },
    ...listPrice("premium-site"),
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 50,
    projectAttachmentsPerMonth: 15,
    replyTimePromise: "1–2 business days",
  },
  "pro-site": {
    name: "pro-site",
    displayName: "Pro Site",
    maxProducts: 0,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: proWebsiteNumbers(WEBSITE_PLANS_LIVE).storageGb * 1024,
    maxBandwidthGbMonthly: proWebsiteNumbers(WEBSITE_PLANS_LIVE).bandwidthGbMonthly,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: WEBSITE_PLANS_LIVE,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
      blogSupport: true,
    },
    ...listPrice("pro-site"),
    trialDays: 14,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  "website-blog": {
    name: "website-blog",
    displayName: "Website + Blog",
    maxProducts: 0,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: BUNDLE_NUMBERS.storageGb * 1024,
    maxBandwidthGbMonthly: BUNDLE_NUMBERS.bandwidthGbMonthly,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: WEBSITE_PLANS_LIVE,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
      blogSupport: true,
      bookings: false,
    },
    ...bundlePrice("website-blog"),
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  "website-bookings-blog": {
    name: "website-bookings-blog",
    displayName: "Website + Bookings + Blog",
    maxProducts: 0,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: BUNDLE_NUMBERS.storageGb * 1024,
    maxBandwidthGbMonthly: BUNDLE_NUMBERS.bandwidthGbMonthly,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    // Coming soon: quote requests, booking calendar and deposits are not built. Never sold, with the switch on or off.
    sellable: false,
    comingSoon: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
      blogSupport: true,
      bookings: false,
    },
    ...bundlePrice("website-bookings-blog"),
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  "website-store-blog": {
    name: "website-store-blog",
    displayName: "Website + Store + Blog",
    maxProducts: null,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: BUNDLE_NUMBERS.storageGb * 1024,
    maxBandwidthGbMonthly: BUNDLE_NUMBERS.bandwidthGbMonthly,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: WEBSITE_PLANS_LIVE,
    // Store features match Pro Store. No bookings.
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: true,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: true,
      contactEmailNotify: true,
      blogSupport: true,
      bookings: false,
    },
    ...bundlePrice("website-store-blog"),
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
  "custom-site": {
    name: "custom-site",
    displayName: "Custom Site",
    maxProducts: 0,
    maxPages: null,
    maxOrdersPerMonth: null,
    maxStorageMb: 102400,
    maxBandwidthGbMonthly: null,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: true,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: false,
      multipleImages: false,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
      blogSupport: true,
      customDesign: true,
    },
    priceMonthly: 179,
    priceYearly: 1718,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: null,
    projectAttachmentsPerMonth: null,
    replyTimePromise: "Priority, same day",
  },
} satisfies Record<string, PlanDefinition>;

export const UNIQUE_PLANS: PlanDefinition[] = Array.from(
  new Map(Object.values(planDefinitions).map((p) => [p.name, p])).values()
);

export type PlanSlug = keyof typeof planDefinitions;
export const PLANS: Record<string, PlanDefinition> = {
  ...planDefinitions,
  "launch-store": planDefinitions.launch,
  "starter-store": planDefinitions.starter,
  "premium-store": planDefinitions.premium,
  "maintain-store": planDefinitions.maintenance,
  "pro-store": planDefinitions.pro,
  "custom-store": planDefinitions.custom,
  "maintain-site": planDefinitions["maintenance-site"],
};

export function isRecognizedPlanName(planName: string | null | undefined): boolean {
  if (!planName) return false;
  const normalized = planName.toLowerCase().replace(/premuim/g, "premium").trim();
  if (!normalized) return false;
  if (normalized in PLANS) return true;
  if (bundleSlug(normalized)) return true;
  return (
    normalized.includes("launch") ||
    normalized.includes("starter") ||
    normalized.includes("basic") ||
    normalized.includes("entry") ||
    normalized.includes("growth") ||
    normalized.includes("premium") ||
    normalized.includes("maintain") ||
    normalized.includes("maintenance") ||
    normalized.includes("pro") ||
    normalized.includes("custom")
  );
}

/**
 * Website bundle for a plan name ("Website + Blog", "website-store-blog"), or null. Checked before the other
 * words because the bundle names also contain "website" and "store".
 */
function bundleSlug(normalized: string): "website-blog" | "website-bookings-blog" | "website-store-blog" | null {
  if (!/\bblog\b/.test(normalized.replace(/[^a-z]+/g, " "))) return null;
  if (!normalized.includes("website")) return null;
  if (normalized.includes("booking")) return "website-bookings-blog";
  if (normalized.includes("store")) return "website-store-blog";
  return "website-blog";
}

export function getPlan(planName: string | null | undefined): PlanDefinition {
  if (!planName) return PLANS.starter;

  const normalized = planName.toLowerCase().replace(/premuim/g, "premium").trim();

  const bundle = bundleSlug(normalized);
  if (bundle) return PLANS[bundle];

  if (normalized.includes("site") || normalized.includes("website")) {
    if (normalized.includes("basic") || normalized.includes("entry")) return PLANS["basic-site"];
    if (normalized.includes("growth")) return PLANS["growth-site"];
    if (normalized.includes("maintain") || normalized.includes("maintenance")) {
      return PLANS["maintenance-site"];
    }
    if (normalized.includes("premium")) return PLANS["premium-site"];
    if (normalized.includes("pro")) return PLANS["pro-site"];
    if (normalized.includes("custom")) return PLANS["custom-site"];
    if (normalized.includes("starter")) return PLANS["starter-site"];
  }

  if (normalized.includes("growth")) return PLANS["growth-store"];
  if (normalized.includes("launch")) return PLANS.launch;
  if (normalized.includes("starter") || normalized.includes("entry")) return PLANS.starter;
  if (normalized.includes("premium")) return PLANS.premium;
  if (normalized === "maintain-store" || normalized.includes("maintain") || normalized.includes("maintenance")) {
    return PLANS.maintenance;
  }
  if (normalized.includes("pro")) return PLANS.pro;
  if (normalized.includes("custom")) return PLANS.custom;

  return PLANS[normalized] || PLANS.starter;
}

export function getTrialDaysRemaining(
  trialEndsAt: string | null | undefined
): number | null {
  if (!trialEndsAt) return null;
  const end = new Date(trialEndsAt);
  const now = new Date();
  const diff = end.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function isTrialActive(trialEndsAt: string | null | undefined): boolean {
  if (!trialEndsAt) return false;
  return new Date(trialEndsAt) > new Date();
}

/**
 * Fallback minimum plan per theme, used only when the `templates` table has no
 * matching row (or a row with no plan we recognise) or the read fails.
 * 0 = every plan, 1 = Growth and above, 2 = Premium and above.
 * The source of truth is `templates.required_subscription_plans`, set by the founder
 * on pixeocommerce.com. Every folder in themes/ needs an entry here.
 */
export const THEME_REQUIRED_TIER: Record<string, 0 | 1 | 2> = {
  core: 0,
  motion: 0,
  velune: 0,
  morrowfen: 1,
  glowing: 1,
  northform: 1,
  rosethimble: 2,
  sableacre: 2,
  "beauty-klub": 2,
  groundwork: 0,
  portfolio: 0,
};

/**
 * Plan order for theme access, by price: Launch / Entry < Growth < Premium < Pro < Website + Blog
 * < Website + Store + Blog < Custom (founder, 15 Dec 2026). Website + Store + Blog therefore also gets every
 * store theme up to Pro Store.
 * Maintenance plans keep the Growth level they always had.
 */
const PLAN_THEME_RANK: Record<string, number> = {
  launch: 0,
  starter: 0,
  "starter-site": 0,
  "basic-site": 0,
  "growth-store": 1,
  "growth-site": 1,
  maintenance: 1,
  "maintenance-site": 1,
  premium: 2,
  pro: 3,
  "premium-site": 2,
  "pro-site": 3,
  "website-blog": 4,
  "website-bookings-blog": 4,
  "website-store-blog": 5,
  custom: 6,
  "custom-site": 6,
};

const THEME_RANK_PLAN_NAME = [
  "Launch Store",
  "Growth Store",
  "Premium Store",
  "Pro Store",
  "Website + Blog",
  "Website + Store + Blog",
  "Custom Store",
];

const KNOWN_PLAN_WORD = /(launch|starter|entry|basic|growth|premium|premuim|maintain|maintenance|pro|custom|blog)/;

/** What the templates table says about one theme. */
export type ThemePlanRequirement =
  /** a templates row matched; plans null or empty = open to every plan */
  | { source: "template"; plans: string[] | null }
  /** no templates row for this theme */
  | { source: "none" }
  /** the templates read failed */
  | { source: "error" };

export interface ThemeAccess {
  allowed: boolean;
  /** plan name to show ("Premium Store"), or null when every plan can use the theme */
  requiredPlan: string | null;
}

function planThemeRank(planNameOrSlug: string | null | undefined): number {
  return PLAN_THEME_RANK[getPlan(planNameOrSlug).name] ?? 0;
}

/** Rank of a plan slug written in templates.required_subscription_plans, or undefined if unknown. */
export function templatePlanRank(slug: string): number | undefined {
  const normalized = String(slug || "").toLowerCase().trim();
  if (!normalized || !KNOWN_PLAN_WORD.test(normalized)) return undefined;
  return PLAN_THEME_RANK[getPlan(normalized).name];
}

/**
 * The one theme access rule, used by the dashboard picker, the save route and the admin badges.
 * The lowest plan listed in the templates row is the minimum; higher plans also get the theme.
 */
export function getThemeAccess(
  planNameOrSlug: string | null | undefined,
  themeCode: string | null | undefined,
  requirement?: ThemePlanRequirement
): ThemeAccess {
  const code = (themeCode || "core").toLowerCase().trim();
  const rank = planThemeRank(planNameOrSlug);

  if (requirement?.source === "template") {
    const plans = (requirement.plans || []).filter((p) => typeof p === "string" && p.trim());
    if (plans.length === 0) return { allowed: true, requiredPlan: null };
    const ranks = plans.map(templatePlanRank).filter((r): r is number => r !== undefined);
    if (ranks.length > 0) {
      const floor = Math.min(...ranks);
      return { allowed: rank >= floor, requiredPlan: floor === 0 ? null : THEME_RANK_PLAN_NAME[floor] };
    }
    // only unknown plan names: use the fallback below
  }

  const requiredTier = THEME_REQUIRED_TIER[code];
  if (requiredTier !== undefined) {
    return { allowed: rank >= requiredTier, requiredPlan: requiredTier === 0 ? null : THEME_RANK_PLAN_NAME[requiredTier] };
  }
  if (code === "core") return { allowed: true, requiredPlan: null };
  if (requirement?.source === "error") return { allowed: false, requiredPlan: null };

  const plan = getPlan(planNameOrSlug);
  if (plan.features.premiumThemes) return { allowed: true, requiredPlan: null };
  if (Array.isArray(plan.allowedThemes)) {
    return { allowed: plan.allowedThemes.includes(code), requiredPlan: null };
  }
  return { allowed: false, requiredPlan: null };
}

export function canUseTheme(
  planNameOrSlug: string | null | undefined,
  themeCode: string | null | undefined,
  requirement?: ThemePlanRequirement
): boolean {
  return getThemeAccess(planNameOrSlug, themeCode, requirement).allowed;
}

export function isTrialExpiringSoon(
  trialEndsAt: string | null | undefined,
  daysThreshold = 3
): boolean {
  const remaining = getTrialDaysRemaining(trialEndsAt);
  if (remaining === null) return false;
  return remaining > 0 && remaining <= daysThreshold;
}
