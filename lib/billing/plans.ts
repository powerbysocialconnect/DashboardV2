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
    reviewsSupport?: boolean;
    customDesign?: boolean;
    /** Stall Pro only: digital downloads (beats, tracks, art files). */
    digitalDownloads?: boolean;
    /** Stall Plus/Pro: choose any stall icon set (Stamp, Signal, Gel). */
    stallIconSetChoice?: boolean;
    /** Stall Plus/Pro: customise social icon background and logo colours. */
    stallSocialIconColours?: boolean;
    /** Stall Plus/Pro: custom page background (photo+scrim, gradient, pattern, grain). */
    stallCustomBackground?: boolean;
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
      reviewsSupport: true,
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
    displayName: "Store Maintenance",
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
      reviewsSupport: true,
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
      reviewsSupport: true,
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
    displayName: "Pro Website",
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
    // Never sold. Bookings is a paid add-on (lib/bookings/addon.ts), and no plan includes it.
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
    // Store features match Pro Store.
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
      reviewsSupport: true,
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
      reviewsSupport: true,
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
  "stall-basic": {
    name: "stall-basic",
    displayName: "Stall Basic",
    maxProducts: 10,
    maxPages: 1,
    maxOrdersPerMonth: null,
    maxStorageMb: 512,
    maxBandwidthGbMonthly: 10,
    allowedThemes: ["replay-rack", "static-fm", "poppy-pink", "kicks-vault", "half-frame"],
    customDomain: false,
    includesDomainOnAnnual: false,
    sellable: true,
    features: {
      customDomain: false,
      themeCustomization: true,
      premiumThemes: false,
      prioritySupport: false,
      analytics: true,
      discountCodes: false,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: false,
      checkoutPage: false,
      contactEmailNotify: true,
      reviewsSupport: true,
      digitalDownloads: false,
      stallIconSetChoice: false,
      stallSocialIconColours: false,
      stallCustomBackground: false,
    },
    priceMonthly: 0,
    priceYearly: 0,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 20,
    projectAttachmentsPerMonth: 5,
    replyTimePromise: "2 business days",
  },
  "stall-plus": {
    name: "stall-plus",
    displayName: "Stall Plus",
    maxProducts: 40,
    maxPages: 1,
    maxOrdersPerMonth: null,
    maxStorageMb: 2048,
    maxBandwidthGbMonthly: 25,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: false,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: false,
      analytics: true,
      discountCodes: false,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
      reviewsSupport: true,
      digitalDownloads: false,
      stallIconSetChoice: true,
      stallSocialIconColours: true,
      stallCustomBackground: true,
    },
    priceMonthly: 3.99,
    priceYearly: 39.9,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 50,
    projectAttachmentsPerMonth: 15,
    replyTimePromise: "1–2 business days",
  },
  "stall-pro": {
    name: "stall-pro",
    displayName: "Stall Pro",
    maxProducts: 75,
    maxPages: 1,
    maxOrdersPerMonth: null,
    maxStorageMb: 5120,
    maxBandwidthGbMonthly: 50,
    allowedThemes: null,
    customDomain: true,
    includesDomainOnAnnual: false,
    sellable: true,
    features: {
      customDomain: true,
      themeCustomization: true,
      premiumThemes: true,
      prioritySupport: true,
      analytics: true,
      discountCodes: false,
      multipleImages: true,
      sectionEditing: true,
      removeBranding: true,
      checkoutPage: false,
      contactEmailNotify: true,
      reviewsSupport: true,
      digitalDownloads: true,
      stallIconSetChoice: true,
      stallSocialIconColours: true,
      stallCustomBackground: true,
    },
    priceMonthly: 7.5,
    priceYearly: 75,
    trialDays: 0,
    transactionFeePercent: 0,
    projectMessagesPerMonth: 100,
    projectAttachmentsPerMonth: 30,
    replyTimePromise: "1 business day",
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
    normalized.includes("stall") ||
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

  if (normalized.includes("stall")) {
    if (normalized.includes("pro")) return PLANS["stall-pro"];
    if (normalized.includes("plus")) return PLANS["stall-plus"];
    return PLANS["stall-basic"];
  }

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
  "fold": 0,
  "painter": 0,
  "plumber": 0,
  portfolio: 0,
  // Draft base for the new shop themes: preview only, never offered to owners.
  "shop-base": 2,
  repvale: 2,
  pegandgable: 2,
  lucintric: 2,
  // She Like: Pro store theme.
  "she-like": 2,
  // Free streetwear themes (founder, 17 Dec 2026).
  stillblock: 0,
  kerbline: 0,
  // Free black-and-white screen-print streetwear theme (founder, 27 Dec 2026).
  overprint: 0,
  // Free black-and-white fashion storefront theme (founder, 29 Dec 2026).
  zurea: 0,
  // Free blush-pink Polaroid boutique theme (founder, 20 Dec 2026).
  "it-girl": 0,
  // Hair themes: one free, one paid (founder, "1 free 1 paid"). Swap these together with each templates-row.sql.
  // Onyx Row: paid, Premium Store and up.
  "onyx-row": 2,
  // Lacelle: free.
  lacelle: 0,
  "fresh-and-fit": 0,
  // Starter stall themes (founder, 19 Dec 2026).
  "replay-rack": 0,
  "static-fm": 0,
  "poppy-pink": 0,
  "kicks-vault": 0,
  "half-frame": 0,
  // Paid on Basic (£2.99 one-off), free on Plus and Pro (founder-confirmed, 20 Dec 2026).
  "mochi-cat": 1,
  "bubblegum-pop": 1,
  "sneaker-flare": 1,
  "velvet-blush": 1,
  // Pro only, no one-off purchase.
  "editorial-lookbook": 2,
  "still-kiln": 2,
  "rose-reverie": 2,
  "noir-editorial": 2,
  "foil-pop": 2,
  // DEWÉ SKIN: free on every store plan (founder, 29 Dec 2026).
  "dewe-skin": 0,
  // Crown & Satin (hair and wigs): Growth Store and above.
  "crown-and-satin": 1,
  // Custom stall theme: locked to store 9b5469b4-ddaf-4f41-b3de-b7ace2b74e54 in themeShop.ts.
  "la-famous-boutique": 2,
};

/**
 * Theme access has two lanes (founder, 15 Dec 2026): a STORE lane and a WEBSITE lane.
 * - Store plans open store themes only, website plans open website themes only.
 * - website-store-blog, custom and custom-site open both lanes, every theme.
 * - starter-site (the 90-day trial: keep it as a website or start selling) opens the basic level of BOTH lanes:
 *   core, motion and velune, and Groundwork, and nothing higher in either lane.
 * Inside a lane the ladder is by price: Launch / Entry < Growth < Premium < Pro < Website + Blog
 * < Website + Store + Blog < Custom. Maintenance plans keep the Growth level they always had.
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
  "stall-basic": 0,
  "stall-plus": 1,
  "stall-pro": 2,
};

export type ThemeLane = "store" | "website" | "stall";
export type PlanThemeLane = ThemeLane | "both";

/** Plans that open stall themes ONLY. Store/Website/Both plans never open stall themes. */
const STALL_LANE_PLANS = new Set(["stall-basic", "stall-plus", "stall-pro"]);

/** Plans that open website themes only. Every other plan is a store plan, except the "both" plans below. */
const WEBSITE_LANE_PLANS = new Set([
  "basic-site",
  "growth-site",
  "maintenance-site",
  "premium-site",
  "pro-site",
  "website-blog",
  "website-bookings-blog",
]);
const BOTH_LANE_PLANS = new Set(["website-store-blog", "custom", "custom-site"]);
/** Open to both lanes, but only at the basic level (rank 0) in each. */
const BASIC_BOTH_LANE_PLANS = new Set(["starter-site"]);

/**
 * Codes of the website themes (`websiteOnly: true` in themes/<code>/definition.ts, plus the old
 * "portfolio" alias). Callers that hold the theme definition pass its websiteOnly flag; this set is the
 * default so a caller that only has a code can never skip the lane check. A test keeps it in step with the definitions.
 */
export const WEBSITE_THEME_CODES: ReadonlySet<string> = new Set(["groundwork", "fold", "painter", "plumber", "portfolio"]);

/** Codes of the shop themes. Every folder in themes/ is listed here or above (a test fails otherwise). */
export const STORE_THEME_CODES: ReadonlySet<string> = new Set([
  "core",
  "motion",
  "velune",
  "morrowfen",
  "glowing",
  "northform",
  "rosethimble",
  "sableacre",
  "beauty-klub",
  "shop-base",
  "repvale",
  "pegandgable",
  "lucintric",
  "she-like",
  "stillblock",
  "kerbline",
  "overprint",
  "zurea",
  "it-girl",
  "onyx-row",
  "lacelle",
  "fresh-and-fit",
  "dewe-skin",
  "crown-and-satin",
]);

/** Codes of the stall themes (third lane: Stall owners and admins only). */
export const STALL_THEME_CODES: ReadonlySet<string> = new Set(["replay-rack", "static-fm", "poppy-pink", "kicks-vault", "half-frame", "mochi-cat", "bubblegum-pop", "sneaker-flare", "velvet-blush", "editorial-lookbook", "still-kiln", "rose-reverie", "noir-editorial", "foil-pop", "la-famous-boutique"]);

/** The lane a theme belongs to. */
export function getThemeLane(
  themeCode: string | null | undefined,
  websiteOnly?: boolean,
  stallOnly?: boolean
): ThemeLane {
  if (stallOnly === true) return "stall";
  const normalized = (themeCode || "").toLowerCase().trim();
  if (STALL_THEME_CODES.has(normalized)) return "stall";
  if (typeof websiteOnly === "boolean") return websiteOnly ? "website" : "store";
  return WEBSITE_THEME_CODES.has(normalized) ? "website" : "store";
}

/** The lane(s) a plan opens, by its canonical name ("growth-site") or any name getPlan understands. */
export function getPlanLane(planNameOrSlug: string | null | undefined): PlanThemeLane {
  const name = getPlan(planNameOrSlug).name;
  if (STALL_LANE_PLANS.has(name)) return "stall";
  if (BOTH_LANE_PLANS.has(name) || BASIC_BOTH_LANE_PLANS.has(name)) return "both";
  return WEBSITE_LANE_PLANS.has(name) ? "website" : "store";
}

/**
 * The theme a site shows before it has a saved theme row. Stall plans start on Replay Rack,
 * Website plans start on Groundwork, every other plan on Core, so a first save never trips the lane rule.
 */
export function defaultThemeCodeForPlan(planNameOrSlug: string | null | undefined): string {
  const name = getPlan(planNameOrSlug).name;
  if (STALL_LANE_PLANS.has(name)) return "replay-rack";
  return WEBSITE_LANE_PLANS.has(name) || BASIC_BOTH_LANE_PLANS.has(name) ? "groundwork" : "core";
}

/** Plan name shown when a theme needs a higher plan, by rank, in each lane. */
const THEME_RANK_PLAN_NAME: Record<ThemeLane, string[]> = {
  store: [
    "Launch Store",
    "Growth Store",
    "Premium Store",
    "Pro Store",
    "Website + Blog",
    "Website + Store + Blog",
    "Custom Store",
  ],
  website: [
    "Entry Website",
    "Growth Website",
    "Premium Website",
    "Pro Website",
    "Website + Blog",
    "Website + Store + Blog",
    "Custom Site",
  ],
  stall: ["Stall Basic", "Stall Plus", "Stall Pro"],
};

const KNOWN_PLAN_WORD = /(stall|launch|starter|entry|basic|plus|growth|premium|premuim|maintain|maintenance|pro|custom|blog)/;

/** What the templates table says about one theme. */
export type ThemePlanRequirement =
  /** a templates row matched; plans null or empty = open to every plan of the theme's lane */
  | { source: "template"; plans: string[] | null }
  /** no templates row for this theme */
  | { source: "none" }
  /** the templates read failed */
  | { source: "error" };

export interface ThemeAccess {
  allowed: boolean;
  /** plan name to show ("Premium Store", "Growth Website"), or null when every plan of the lane can use the theme */
  requiredPlan: string | null;
  /** true when the theme is in the other lane but is the theme the site already uses, so it stays editable */
  grandfathered?: boolean;
}

function planThemeRank(planNameOrSlug: string | null | undefined): number {
  const name = getPlan(planNameOrSlug).name;
  // The full "both" plans open every theme of either lane; starter-site keeps its rank 0 in each.
  if (BOTH_LANE_PLANS.has(name)) return Number.MAX_SAFE_INTEGER;
  return PLAN_THEME_RANK[name] ?? 0;
}

/**
 * Rank of a plan slug written in templates.required_subscription_plans, or undefined if unknown.
 * With `lane`, a plan of the other lane also gives undefined: a plan id only counts for its own lane.
 */
export function templatePlanRank(slug: string, lane?: ThemeLane): number | undefined {
  const normalized = String(slug || "").toLowerCase().trim();
  if (!normalized || !KNOWN_PLAN_WORD.test(normalized)) return undefined;
  const name = getPlan(normalized).name;
  if (lane) {
    const planLane = getPlanLane(name);
    if (lane === "stall" || planLane === "stall") {
      if (planLane !== lane) return undefined;
    } else if (planLane !== "both" && planLane !== lane) {
      return undefined;
    }
  }
  return PLAN_THEME_RANK[name];
}

/**
 * The one theme access rule, used by the dashboard picker, the save routes and the admin badges.
 * The theme's lane decides which plans can ever open it; inside the lane the lowest plan listed in the
 * templates row is the minimum and higher plans also get the theme. `websiteOnly` is the theme
 * definition's flag; leave it out to look the lane up by code.
 * currentThemeCode is the theme the site has saved: a site keeps editing, saving and publishing it even when it is
 * in the other lane (grandfathered), but can not switch to any other other-lane theme.
 */
export function getThemeAccess(
  planNameOrSlug: string | null | undefined,
  themeCode: string | null | undefined,
  requirement?: ThemePlanRequirement,
  websiteOnly?: boolean,
  currentThemeCode?: string | null,
  headless?: boolean
): ThemeAccess {
  const access = laneThemeAccess(planNameOrSlug, themeCode, requirement, websiteOnly, headless);
  if (access.allowed || !currentThemeCode) return access;
  const code = (themeCode || "core").toLowerCase().trim();
  const wrongLane = !planOpensLane(planNameOrSlug, getThemeLane(code, websiteOnly));
  if (wrongLane && canonicalThemeCode(currentThemeCode) === canonicalThemeCode(code)) {
    return { allowed: true, requiredPlan: null, grandfathered: true };
  }
  return access;
}

/** A store with an external storefront URL runs headless: it does not render a PixeoCommerce theme. */
export function isHeadlessStore(store: { custom_storefront_url?: string | null } | null | undefined): boolean {
  return Boolean(store?.custom_storefront_url && String(store.custom_storefront_url).trim());
}

/** Old theme codes that mean the same theme. */
function canonicalThemeCode(code: string | null | undefined): string {
  const c = (code || "").toLowerCase().trim();
  return c === "portfolio" ? "groundwork" : c;
}

function planOpensLane(planNameOrSlug: string | null | undefined, lane: ThemeLane): boolean {
  const planLane = getPlanLane(planNameOrSlug);
  // Stall themes are strictly isolated: only Stall plans open stall themes, and Stall plans never open Store/Website themes.
  if (lane === "stall" || planLane === "stall") {
    return planLane === lane;
  }
  return planLane === "both" || planLane === lane;
}

/**
 * Whether the theme picker shows a theme: only themes of a lane the plan opens, plus the site's current theme
 * (grandfathered, marked as current). Locks with upgrade chips stay inside the same lane.
 */
export function isThemeShownForPlan(
  planNameOrSlug: string | null | undefined,
  themeCode: string | null | undefined,
  websiteOnly?: boolean,
  currentThemeCode?: string | null,
  headless?: boolean
): boolean {
  const code = (themeCode || "core").toLowerCase().trim();
  if (headless) return true;
  if (planOpensLane(planNameOrSlug, getThemeLane(code, websiteOnly))) return true;
  return Boolean(currentThemeCode) && canonicalThemeCode(currentThemeCode) === canonicalThemeCode(code);
}

function laneThemeAccess(
  planNameOrSlug: string | null | undefined,
  themeCode: string | null | undefined,
  requirement?: ThemePlanRequirement,
  websiteOnly?: boolean,
  headless?: boolean
): ThemeAccess {
  const code = (themeCode || "core").toLowerCase().trim();
  const lane = getThemeLane(code, websiteOnly);
  // A headless store renders no PixeoCommerce theme, so the lane split never applies to it.
  const laneOk = headless || planOpensLane(planNameOrSlug, lane);
  const rank = laneOk ? planThemeRank(planNameOrSlug) : -1;
  const names = THEME_RANK_PLAN_NAME[lane];

  // The minimum tier inside the lane: from the templates row, else the built-in fallback.
  let tier: number | null = null;
  // Stall tiers are fixed in code: an empty or wrong templates row must not open a paid stall theme.
  if (requirement?.source === "template" && lane !== "stall") {
    const plans = (requirement.plans || []).filter((p) => typeof p === "string" && p.trim());
    if (plans.length === 0) {
      tier = 0;
    } else {
      const ranks = plans.map((p) => templatePlanRank(p, lane)).filter((r): r is number => r !== undefined);
      // Only unknown or other-lane plan names: use the fallback below
      if (ranks.length > 0) tier = Math.min(...ranks);
    }
  }
  if (tier === null && THEME_REQUIRED_TIER[code] !== undefined) tier = THEME_REQUIRED_TIER[code];
  if (tier === null && code === "core") tier = 0;

  if (tier !== null) {
    if (laneOk) return { allowed: rank >= tier, requiredPlan: tier === 0 ? null : names[tier] };
    return { allowed: false, requiredPlan: names[tier] };
  }

  if (!laneOk) return { allowed: false, requiredPlan: names[0] };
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
  requirement?: ThemePlanRequirement,
  websiteOnly?: boolean,
  currentThemeCode?: string | null,
  headless?: boolean
): boolean {
  return getThemeAccess(planNameOrSlug, themeCode, requirement, websiteOnly, currentThemeCode, headless).allowed;
}

export function isTrialExpiringSoon(
  trialEndsAt: string | null | undefined,
  daysThreshold = 3
): boolean {
  const remaining = getTrialDaysRemaining(trialEndsAt);
  if (remaining === null) return false;
  return remaining > 0 && remaining <= daysThreshold;
}

/**
 * True when the plan includes customer product reviews at no extra charge:
 * Premium Store, Pro Store, Website + Store + Blog, Custom Store, Custom Site.
 */
export function planIncludesReviews(planNameOrSlug: string | null | undefined): boolean {
  if (!planNameOrSlug || !isRecognizedPlanName(planNameOrSlug)) return false;
  return getPlan(planNameOrSlug).features.reviewsSupport === true;
}
