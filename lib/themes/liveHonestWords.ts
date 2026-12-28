/**
 * Shared live-store "Demo look, honest words" engine (Founder rule, 12 Dec).
 *
 * Pure, zero-DB-mutation render-time filter used by all 9 themes:
 * - Demo (/theme-preview/*) and Theme Editor preview (isPreview === true):
 *   returns sections, settings, cart, and product-page configs unchanged.
 * - Live store (isPreview === false):
 *   matches ONLY untouched sample strings/items that belong to that exact
 *   (themeCode, section, field) — current or retired defaults — never words
 *   from another theme or field. List items must match as a whole item (title,
 *   subtitle/text, link, image/icon); if the owner edited any part, the item is
 *   kept. Paired headings (e.g. brand_statement.heading) are kept when the
 *   owner wrote their own body. A field confirmed via "Use these words"
 *   (`section._confirmedSamples`) is kept untouched, unless it is a claim field
 *   (see ./sampleClaims): claims are never kept from a saved confirmation.
 */
import { liveSiteWords } from "./liveSiteWord";
import { getThemeByCode } from "./registry";
import type { CartDrawerConfig, ProductPageConfig } from "./storefrontConfig";
import type { ThemeDefinition } from "./types";
import {
  CLAIM_HINT,
  CONFIRMED_HINT,
  CONFIRMED_SAMPLES_KEY,
  isClaimSampleField,
  isConfirmationHonoured,
  isFieldConfirmed,
  isSettingsConfirmationHonoured,
} from "./sampleClaims";

import { PORTFOLIO_LIVE_RULES } from "@/themes/groundwork/liveRules";
import { FOLD_LIVE_RULES } from "@/themes/fold/liveRules";
import { applyDemoFields, auditDemoFields, demoReplacement, holdsDemoWords, usesDemoFields } from "./demoFields";
import { PLUMBER_LIVE_RULES } from "@/themes/plumber/liveRules";
import { PAINTER_LIVE_RULES } from "@/themes/painter/liveRules";

export * from "./sampleClaims";

export function normalizeSampleText(value: unknown): string {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n /g, "\n")
    .trim()
    .toLowerCase();
}

export function normalizeThemeCode(themeCode?: string | null): string {
  return String(themeCode ?? "").trim().toLowerCase();
}

// ─── Strictly theme -> section -> field scalar rules ─────────────────────────
// Keyed as: THEME_SCALAR_RULES[themeCode][sectionIdOrType][fieldKey][normalizedSample] = replacement
// Empty string "" means hide/omit the line on a live store.

export type ThemeScalarRuleMap = Record<
  string,
  Record<string, Record<string, Record<string, string>>>
>;

export const THEME_SCALAR_RULES: ThemeScalarRuleMap = {
  core: {},

  groundwork: PORTFOLIO_LIVE_RULES,
  "fold": FOLD_LIVE_RULES,
  "painter": PAINTER_LIVE_RULES,
  "plumber": PLUMBER_LIVE_RULES,
  portfolio: PORTFOLIO_LIVE_RULES,

  northform: {
    announcement_bar: {
      text: {
        "complimentary uk delivery on orders over £75": "",
        "free delivery on qualifying orders": "",
        "10% off your first order when you spend £100": "",
      },
    },
    hero: {
      eyebrow: { "the new collection": "" },
      overlayHeading: { "the legacy capsule": "The new collection" },
      ctaLabel: { "shop the edit": "Shop all" },
    },
    campaign_banner_2: {
      eyebrow: { "the lookbook": "" },
      overlayHeading: { "field notes": "Explore the collection" },
      ctaLabel: { "explore the edit": "Shop all" },
    },
    campaign_banner_3: {
      eyebrow: { "independent spirit, always": "" },
      overlayHeading: { "creator's club vol. 3": "New season" },
      ctaLabel: { "discover the collection": "Shop all" },
    },
  },

  sableacre: {
    announcement_bar: {
      text: {
        "new seasonal edit available now": "",
        "complimentary uk delivery on orders over £75": "",
        "free delivery on qualifying orders": "",
        "complimentary uk delivery on qualifying orders": "",
        "complimentary shipping on qualifying orders": "",
      },
      marqueeSecondText: {
        "easy returns": "",
        "free delivery on qualifying orders": "",
      },
    },
    hero: {
      eyebrow: { "the bathing cabinet": "" },
      overlayHeading: { "a quieter kind of care.": "The new collection" },
      overlaySubheading: { "daily care for face and hands.": "" },
      ctaLabel: { "explore skincare →": "Shop all →" },
    },
    category_grid: {
      heading: { "shop by ritual": "Shop by category" },
    },
    promotional_banner: {
      heading: {
        "featured ritual": "Explore the collection",
        "the dune ritual": "Explore the collection",
      },
      description: {
        "daily essentials chosen for calm, considered routines.": "",
        "massage dune barrier cream onto freshly cleansed skin.": "",
      },
      buttonLabel: {
        "shop collection →": "Shop all →",
        "shop dune →": "Shop all →",
      },
    },
    featured_products: {
      heading: { "cabinet essentials": "Featured products" },
    },
    newsletter: {
      heading: { "good emails": "Join our newsletter" },
      quote: { "creams, oils and cleansers for everyday use.": "" },
    },
    social_gallery: {
      instagramHandle: { "@sableacre": "" },
    },
    footer: {
      brandDescription: {
        "creams, oils and cleansers for everyday use.\nunited kingdom · gbp": "",
        "collection updates\nunited kingdom · gbp": "",
      },
    },
  },

  morrowfen: {
    announcement_bar: {
      text: {
        "free delivery on qualifying orders": "",
        "complimentary uk delivery on orders over £75": "",
      },
    },
    hero: {
      eyebrow: { "the slow wardrobe": "" },
      overlayHeading: { "ease into the everyday.": "The new collection" },
      overlaySubheading: { "linen layers in clay, sage and stone.": "" },
    },
    featured_products: {
      heading: { "pieces to live in": "Featured products" },
    },
    promotional_banner: {
      heading: { "light layers for cooler mornings": "Explore the collection" },
      description: { "start with the field day jacket.": "" },
      buttonLabel: { "shop layers →": "Shop all →" },
    },
    newsletter: {
      quote: { "natural textures, relaxed cuts and earthy tones.": "" },
    },
    footer: {
      brandDescription: { "collection updates\nunited kingdom · gbp": "" },
    },
  },

  glowing: {
    announcement_bar: {
      text: {
        "free delivery on qualifying orders": "",
        "free uk delivery on orders over £60": "",
      },
    },
    hero: {
      overlayHeading: { "glow, gently.": "The new collection" },
      overlaySubheading: { "golden skincare for a luminous, lasting finish.": "" },
      ctaLabel: { "shop the ritual": "Shop all" },
    },
    brand_statement: {
      heading: { "skin that looks lit from within.": "" },
      body: {
        "small-batch formulas, honest ingredients, and a routine that takes minutes.": "",
      },
    },
    featured_products: {
      heading: { "the edit": "Featured products" },
    },
    social_gallery: {
      heading: { "glow with us": "Follow us" },
    },
    newsletter: {
      heading: { "join the glow list": "Join our newsletter" },
      subheading: {
        "early access and 10% off your first order.":
          "Sign up for new arrivals and store updates.",
      },
    },
  },

  motion: {
    contact_words: {
      // The description fits the sample photo only, so it never stays on an owner's own photo.
      imageAlt: { "two women in training sets against a sunlit wall": "" },
    },
    announcement_bar: {
      text: {
        "welcome to the studio": "",
        "complimentary uk delivery on orders over £75": "",
        "free delivery on qualifying orders": "",
      },
    },
    hero: {
      eyebrow: { "the studio rotation": "" },
      overlayHeading: { "find your own pace.": "The new collection" },
      overlaySubheading: { "a high-rise training layer with a soft matte finish.": "" },
      ctaLabel: { "shop the edit": "Shop all" },
    },
    featured_products: {
      heading: { "the studio rotation": "Featured products" },
    },
    brand_statement: {
      heading: { "made to move with you": "" },
      body: {
        "training layers designed for studio sessions and everything after.": "",
      },
    },
    newsletter: {
      heading: { "join the studio list": "Join our newsletter" },
      subheading: {
        "new drops and studio notes, straight to your inbox.":
          "Sign up for new arrivals and store updates.",
      },
    },
    social_gallery: {
      heading: { "in the studio": "Follow us" },
    },
  },

  rosethimble: {
    announcement_bar: {
      text: {
        "welcome to the ritual": "",
        "complimentary uk delivery on orders over £75": "",
        "free delivery on qualifying orders": "",
      },
    },
    hero: {
      eyebrow: { "the daily ritual": "" },
      overlayHeading: { "a softer start.": "The new collection" },
      overlaySubheading: { "a milky serum for a dewy finish.": "" },
      ctaLabel: { "shop skincare →": "Shop all →" },
    },
    collection_promo: {
      heading: { "shop by step": "Explore the collection" },
    },
    featured_products: {
      heading: { "the daily ritual": "Featured products" },
    },
    image_text: {
      imageAlt: { "smoothing serum onto cheek": "" },
      heading: { "the evening routine": "Explore the collection" },
      body: { "cleanse, then smooth on a pump of petal milk.": "" },
      ctaLabel: { "shop the ritual →": "Shop all →" },
    },
    newsletter: {
      quote: { "a simple routine for mornings and evenings.": "" },
    },
    footer: {
      brandDescription: { "collection updates\nunited kingdom · gbp": "" },
    },
  },

  velune: {
    announcement_bar: {
      text: {
        "new seasonal edit available now": "",
        "complimentary uk delivery on orders over £75": "",
        "free delivery on qualifying orders": "",
      },
    },
    hero: {
      eyebrow: { "the texture edit": "" },
      overlayHeading: {
        "new season collection.": "The new collection",
        "hair with presence.": "The new collection",
      },
      overlaySubheading: {
        "explore our latest arrivals and signature pieces.": "",
        "a glossy s-wave with movement from root to tip.": "",
      },
      ctaLabel: { "shop the edit": "Shop all" },
    },
    featured_products: {
      heading: { "the texture edit": "Featured products" },
    },
    brand_statement: {
      heading: {
        "our story": "",
        "texture, your way": "",
      },
      body: {
        "thoughtfully chosen essentials designed for everyday use.": "",
        "human hair bundles and edits chosen for movement, shine and wear.": "",
      },
    },
    newsletter: {
      heading: { "join the velune list": "Join our newsletter" },
      subheading: {
        "new textures and care notes, straight to your inbox.":
          "Sign up for new arrivals and store updates.",
      },
    },
    social_gallery: {
      heading: { "worn by you": "Follow us" },
    },
  },

  "beauty-klub": {
    announcement_bar: {
      text: { "free delivery on your first order": "" },
    },
    hero_wordmark: {
      imageAlt: { "open frosted skincare cream jar with a champagne-gold lid": "" },
    },
    category_circles: {
      ariaLabel: { "skincare categories": "Categories" },
    },
    shelf_new: {
      viewAllLabel: { "explore new": "View all" },
    },
    shelf_serums: {
      title: { "serums & treatments": "Featured" },
      viewAllLabel: { "explore serums & treatments": "View all" },
    },
    countdown_banners: {
      caption: { "left until the end of the sale": "" },
    },
    shelf_hair: {
      title: { "hair & scalp": "More to explore" },
      viewAllLabel: { "explore hair & scalp": "View all" },
    },
    shelf_body: {
      title: { "body care": "Collection" },
      viewAllLabel: { "explore body care": "View all" },
    },
    product_card: {
      swatchesLabel: { "{count} formulas": "{count} options" },
    },
    product_main: {
      formulaAriaLabel: { "formula and stock": "Options and stock" },
      swatchesAriaLabel: { "available formulas": "Available options" },
      swatchLabel: { formula: "Option" },
    },
    pairings: {
      title: { "explore the perfect pairings": "You may also like" },
      viewAllLabel: { "explore explore the perfect pairings": "View all" },
    },
    cart_drawer: {
      pairingsTitle: { "perfect pairings": "You may also like" },
    },
    footer: {
      brandDescription: {
        "find the cleansers, treatments and everyday essentials that earn their place on your shelf.\nbuild a routine that suits your skin, from the first cleanse to the last layer.":
          "",
      },
      appText: { "download our app to keep up with the latest news": "" },
      cityOptions: { "london, manchester, edinburgh": "" },
      brandName: { "beauty klub": "" },
      copyrightText: { "© beauty klub": "" },
    },
  },
};

// ─── Whole-item list sample rules (scoped per theme) ─────────────────────────

interface SampleServiceFeatureItem {
  title: string;
  subtitle: string;
  icon: string;
}

export const THEME_SERVICE_FEATURE_SAMPLES: Record<string, SampleServiceFeatureItem[]> = {
  glowing: [
    // Current defaults
    { title: "free delivery", subtitle: "on qualifying orders", icon: "" },
    { title: "fast dispatch", subtitle: "tracked shipping", icon: "" },
    { title: "quality checked", subtitle: "small-batch care", icon: "" },
    { title: "dedicated support", subtitle: "here to help", icon: "" },
    // Retired defaults (6103863)
    { title: "30-day returns", subtitle: "no questions", icon: "" },
    { title: "dermatologist tested", subtitle: "gentle on skin", icon: "" },
    { title: "cruelty free", subtitle: "always", icon: "" },
  ],
  morrowfen: [
    { title: "uk delivery", subtitle: "", icon: "" },
    { title: "easy returns", subtitle: "", icon: "" },
    { title: "shop the collection", subtitle: "", icon: "" },
  ],
  motion: [
    { title: "studio sessions", subtitle: "", icon: "" },
    { title: "everyday layers", subtitle: "", icon: "" },
    { title: "shop the collection", subtitle: "", icon: "" },
  ],
  northform: [
    { title: "new arrivals", subtitle: "", icon: "" },
    { title: "shop the collection", subtitle: "", icon: "" },
  ],
  rosethimble: [
    { title: "cleanse", subtitle: "", icon: "" },
    { title: "hydrate", subtitle: "", icon: "" },
    { title: "gentle", subtitle: "", icon: "" },
    { title: "moisturise", subtitle: "", icon: "" },
    // Retired defaults (6103863)
    { title: "complimentary uk delivery over £75", subtitle: "", icon: "" },
    { title: "free delivery", subtitle: "", icon: "" },
  ],
  sableacre: [
    // Current defaults
    { title: "the collection", subtitle: "", icon: "" },
    { title: "curated edit", subtitle: "", icon: "" },
    { title: "shop the collection", subtitle: "", icon: "" },
    // Retired defaults
    { title: "uk delivery", subtitle: "", icon: "" },
    { title: "easy returns", subtitle: "", icon: "" },
    { title: "small-batch care", subtitle: "", icon: "" },
  ],
  velune: [
    { title: "curated edit", subtitle: "", icon: "" },
    { title: "new arrivals", subtitle: "", icon: "" },
    { title: "shop the collection", subtitle: "", icon: "" },
  ],
};

interface SamplePromoTileRule {
  match: {
    title: string;
    eyebrow?: string;
    buttonLabel?: string;
    buttonLink?: string;
    image?: string;
  };
  replace: {
    title: string;
    eyebrow?: string;
  };
}

export const THEME_PROMO_TILE_RULES: Record<string, SamplePromoTileRule[]> = {
  glowing: [
    {
      match: {
        title: "brighten",
        eyebrow: "the morning ritual",
        buttonLabel: "",
        buttonLink: "/collections/all",
        image: "/themes/glowing/lifestyle.jpg",
      },
      replace: { title: "New arrivals", eyebrow: "" },
    },
    {
      match: {
        title: "restore",
        eyebrow: "the evening ritual",
        buttonLabel: "",
        buttonLink: "/collections/all",
        image: "/themes/glowing/social-3.jpg",
      },
      replace: { title: "Shop now", eyebrow: "" },
    },
    {
      match: {
        title: "the ritual set",
        eyebrow: "gifting",
        buttonLabel: "",
        buttonLink: "/collections/all",
        image: "/themes/glowing/product-4.jpg",
      },
      replace: { title: "Shop all", eyebrow: "" },
    },
  ],
  motion: [
    {
      match: { title: "collection 1", buttonLabel: "shop now", buttonLink: "/collections/all", image: "" },
      replace: { title: "New arrivals" },
    },
    {
      match: { title: "collection 2", buttonLabel: "shop now", buttonLink: "/collections/all", image: "" },
      replace: { title: "Shop all" },
    },
  ],
  velune: [
    {
      match: { title: "collection 1", buttonLabel: "shop now", buttonLink: "/collections/all", image: "" },
      replace: { title: "New arrivals" },
    },
    {
      match: { title: "collection 2", buttonLabel: "shop now", buttonLink: "/collections/all", image: "" },
      replace: { title: "Shop all" },
    },
  ],
  rosethimble: [
    {
      match: { title: "cleanse →", buttonLabel: "", buttonLink: "/collections/all", image: "/themes/rosethimble/cat1.jpg" },
      replace: { title: "New arrivals →" },
    },
    {
      match: { title: "treat →", buttonLabel: "", buttonLink: "/collections/all", image: "/themes/rosethimble/cat2.jpg" },
      replace: { title: "Shop now →" },
    },
    {
      match: { title: "moisturise →", buttonLabel: "", buttonLink: "/collections/all", image: "/themes/rosethimble/cat3.jpg" },
      replace: { title: "Shop now →" },
    },
    {
      match: { title: "find your routine →", buttonLabel: "", buttonLink: "/collections/all", image: "/themes/rosethimble/cat4.jpg" },
      replace: { title: "Shop all →" },
    },
  ],
};

// Beauty Klub whole-item list samples
const BK_SAMPLE_CATEGORY_CIRCLES = [
  { label: "cleansers", image: "/themes/beauty-klub/category-1.webp", url: "/#new" },
  { label: "serums", image: "/themes/beauty-klub/category-2.webp", url: "/#serums" },
  { label: "moisturizers", image: "/themes/beauty-klub/category-3.webp", url: "/#new" },
  { label: "spf", image: "/themes/beauty-klub/category-4.webp", url: "/#new" },
  { label: "masks", image: "/themes/beauty-klub/category-5.webp", url: "/#new" },
  { label: "eye care", image: "/themes/beauty-klub/category-6.webp", url: "/#new" },
  { label: "body care", image: "/themes/beauty-klub/category-7.webp", url: "/#body" },
];

const BK_SAMPLE_BRANDS = [
  { text: "nacre", logo: "", url: "/#new" },
  { text: "fieldwork", logo: "", url: "/#new" },
  { text: "soft form", logo: "", url: "/#new" },
  { text: "june & coast", logo: "", url: "/#new" },
  { text: "amberlab", logo: "", url: "/#new" },
  { text: "good hour", logo: "", url: "/#new" },
];

const BK_SAMPLE_COUNTDOWN_ALTS = [
  { image: "/themes/beauty-klub/campaign-still-life.webp", imageAlt: "skincare bottles on pink plinths" },
  { image: "/themes/beauty-klub/campaign-portrait.webp", imageAlt: "close-up portrait of two skincare models" },
];

const BK_SAMPLE_ACCORDION_BODIES = new Set([
  "ceramides, squalane and oat lipids.",
  "massage a small amount into clean skin morning and evening.",
  "50 ml | 1.7 fl. oz.",
]);

// Retired fake press logos (only glowing and rosethimble have logo_cloud)
const THEME_PRESS_LOGO_THEMES = new Set(["glowing", "rosethimble"]);
const RETIRED_PRESS_LOGOS = new Set(["vogue", "elle", "bazaar", "glamour", "allure"]);

// Theme-scoped CartDrawer rules
interface ThemeCartRule {
  upsellHeading?: Record<string, string>;
  freeDeliveryUnlockedMessage?: Record<string, string>;
  freeDeliveryRemainingMessage?: Record<string, string>;
  sampleThresholds?: number[];
}

const THEME_CART_RULES: Record<string, ThemeCartRule> = {
  "onyx-row": {
    upsellHeading: { "complete your bag": "You may also like" },
    freeDeliveryUnlockedMessage: { "you\u2019ve unlocked free delivery": "Free delivery unlocked" },
    freeDeliveryRemainingMessage: { "add {amount} more for free delivery": "{amount} away from free delivery" },
  },
  "beauty-klub": {
    upsellHeading: { "perfect pairings": "You may also like" },
  },
  glowing: {
    upsellHeading: { "complete the ritual": "You may also like" },
    sampleThresholds: [60],
  },
  lacelle: {
    upsellHeading: { "complete your bag": "You may also like" },
    freeDeliveryUnlockedMessage: {
      "you\u2019ve unlocked free delivery": "Free delivery unlocked",
      "you've unlocked free delivery": "Free delivery unlocked",
    },
    freeDeliveryRemainingMessage: {
      "add {amount} more for free delivery": "{amount} away from free delivery",
    },
  },
  morrowfen: {
    upsellHeading: { "complete the edit": "You may also like" },
    freeDeliveryUnlockedMessage: { "complimentary uk delivery unlocked": "Free delivery unlocked" },
    freeDeliveryRemainingMessage: {
      "{amount} away from complimentary uk delivery": "{amount} away from free delivery",
    },
    sampleThresholds: [75],
  },
  motion: {
    upsellHeading: { "complete the edit": "You may also like" },
  },
  overprint: {
    freeDeliveryUnlockedMessage: { "free uk delivery unlocked": "Free delivery unlocked" },
    freeDeliveryRemainingMessage: { "{amount} to free uk delivery": "{amount} away from free delivery" },
    sampleThresholds: [75],
  },
  rosethimble: {
    upsellHeading: { "complete the edit": "You may also like" },
  },
  sableacre: {
    upsellHeading: { "complete the edit": "You may also like" },
    freeDeliveryUnlockedMessage: {
      "complimentary delivery unlocked": "Free delivery unlocked",
      "complimentary uk delivery unlocked": "Free delivery unlocked",
    },
    freeDeliveryRemainingMessage: {
      "{amount} away from complimentary delivery": "{amount} away from free delivery",
      "{amount} away from complimentary uk delivery": "{amount} away from free delivery",
    },
    sampleThresholds: [75],
  },
  velune: {
    upsellHeading: { "complete the edit": "You may also like" },
    freeDeliveryUnlockedMessage: { "complimentary delivery unlocked": "Free delivery unlocked" },
    freeDeliveryRemainingMessage: {
      "{amount} away from complimentary delivery": "{amount} away from free delivery",
    },
  },
};

// Theme-scoped ProductPage trustRowItems rules (whole-item: label + empty icon)
const THEME_TRUST_ROW_SAMPLES: Record<string, ReadonlySet<string>> = {
  glowing: new Set(["free delivery on qualifying orders", "easy returns"]),
  morrowfen: new Set(["uk delivery", "easy returns"]),
  sableacre: new Set(["uk delivery", "easy returns"]),
};

// Retired glowing pair from 6103863: only treated as sample when BOTH appear untouched together
const GLOWING_RETIRED_TRUST_PAIR = ["free delivery on qualifying orders", "30-day returns"];

// Untouched fallback pair from DEFAULT_PRODUCT_PAGE_CONFIG
const DEFAULT_FALLBACK_TRUST_PAIR = ["complimentary delivery", "easy returns"];

// Metadata description retired sample taglines (only stripped for metadata fallback)
const RETIRED_METADATA_DESCRIPTIONS = new Set([
  "collection updates\nunited kingdom · gbp",
  "creams, oils and cleansers for everyday use.\nunited kingdom · gbp",
  "find the cleansers, treatments and everyday essentials that earn their place on your shelf.\nbuild a routine that suits your skin, from the first cleanse to the last layer.",
  "beauty klub online skincare store",
]);

/**
 * Neutral UI chrome & already-honest defaults explicitly allowed as-is on live stores.
 * Used by the default-coverage guard test so any NEW non-neutral theme default fails CI
 * until it is either mapped above or explicitly reviewed as safe neutral UI text.
 */
export const SAFE_NEUTRAL_DEFAULTS: ReadonlySet<string> = new Set([
  "stay in touch",
  "sign up for our newsletter.",
  // Overprint: button, hint and count words.
  "delivery options",
  "choose delivery",
  "pick a delivery option to see your total.",
  "secure checkout by stripe",
  "copied",
  "save {amount}",
  "one size",
  "select a size",
  "please select a size first.",
  "selected size {size}",
  "{size} is sold out.",
  "out of stock in {size}",
  "save to wishlist",
  "saved to wishlist",
  "quick search",
  "{count} result",
  "{count} results",
  "view all products",
  "no products found for “{query}”.",
  "your wishlist",
  "{count} saved item",
  "{count} saved items",
  "nothing saved yet",
  "save a piece to find it here later.",
  // Fresh and Fit: plain interface words only
  "description",
  "all products",
  "show more",
  "loading...",
  "could not load more products. try again.",
  "was",
  "now",
  "no products match. try removing a filter.",
  "choose a {option}.",
  "{size} is out of stock.",
  "type a product name.",
  "accepted cards",
  "add a note to your order",
  // Lacelle: plain interface words and neutral UI text (no product/origin/offer claims)
  "shop the collection",
  "questions",
  "hair questions, answered",
  "read all posts",
  "buy now",
  "length guide",
  "this style is sold out.",
  "select {option}",
  "swipe",
  "pairs with",
  "no styles found",
  "check back soon or try another category.",
  "browse the collection to add styles to your bag.",
  "going to checkout...",
  "code",
  "search products",
  "type to search the collection.",
  "no matching styles found.",
  "cards accepted",
  "no products here yet.",
  "sign-ups open soon.",
  "open bag",
  "visa",
  "mastercard",
  "© {year} {store name}",
  "shop all",
  "could not load your saved items. please try again.",
  "some saved items are no longer available.",
  // She Like: plain interface words and styling copy that make no claim (live-honest rule: shown on a live store)
  "wishlist",
  "collections",
  "faq",
  "matching-sets",
  "store news",
  "dresses",
  "denim",
  "going-out-tops",
  "row-5",
  "row-6",
  "get first dibs.",
  "new drops, straight to your inbox.",
  "product photos",
  "photo",
  "previous photo",
  "next photo",
  "zoom photo",
  "shop similar",
  "uk, bust (in), waist (in), hips (in)",
  "my bag",
  "shop new in",
  "you've unlocked free standard delivery",
  "you're {amount} away from free shipping",
  "progress to free shipping",
  "move to wishlist",
  "+ add items",
  "enter a promo code first.",
  "that code isn't valid. try {code}.",
  "promo discount",
  "calculating",
  "choose a delivery option to continue.",
  "proceed to checkout",
  "by checking out, you agree to our",
  "terms",
  "and",
  "added to bag",
  "no results for that search.",
  "to wishlist",
  "from wishlist",
  "nothing here yet.",
  "nothing saved yet.",
  "social",
  // Stillblock & Kerbline catalogue, product and cart interface words
  "catalog",
  "price",
  "min",
  "max",
  "show {count} product",
  "show {count} products",
  "pages",
  "previous page",
  "next page",
  "no products match",
  "try removing a filter.",
  "size {size} is out of stock.",
  "out of stock",
  "details and care",
  "details & materials",
  "delivery and returns",
  "reviews",
  "size, chest (cm), length (cm)",
  "size, chest (cm), length (cm), sleeve (cm)",
  "your cart is empty",
  "browse the catalogue to get started.",
  "nothing added yet.",
  "promo code",
  "popular searches",
  "try a product name or a broader search.",
  "privacy policy",
  "apply filters",
  "clear all",
  "no pieces match these filters.",
  "view all posts",
  // REPVALE product page labels; its sample review stars are drawn in previews only
  "explore the studio collection.",
  "continue to checkout",
  "journal",
  "from the journal",
  "questions about an item or an order? send us a message.",
  "name",
  "your name",
  "order number (optional)",
  "order number",
  "choose one",
  "message",
  "how can we help?",
  "send message",
  // Motion contact page
  "contact us",
  "sending",
  "phone",
  "address",
  "thanks, your message has been sent.",
  "your message could not be sent. please try again.",
  "leave this field empty",
  "secure checkout",
  "search results",
  "no products match your search.",
  "clear search",
  "choose delivery to see your total.",
  "choose a delivery option",
  "complete the look",
  "choose {option}",
  "select a {option}",
  "delivery & returns",
  "customer reviews",
  "{count} review",
  "{count} reviews",
  "{count} sample reviews",
  "rated {average} out of 5",
  "size, bust, waist",
  "fabric & care",
  "5",
  "4",
  // REPVALE size table, product notes and account link
  "my account",
  "quick add",
  "choose your options",
  "view product",
  "size, chest (cm), waist (cm), hips (cm)",
  "fit",
  "fabric and care",
  // REPVALE latest posts and footer
  "latest posts",
  "about",
  "card and wallet payments",
  // REPVALE collection and search controls
  "filters",
  "category",
  "size",
  "colour",
  "sort",
  "featured",
  "newest",
  "price: low to high",
  "price: high to low",
  "{count} product",
  "{count} products",
  "no products match these filters.",
  "clear filters",
  "shop",
  // Generic shop headings & CTAs
  "welcome to our store",
  "the new collection",
  "explore the collection",
  "new season",
  "new arrivals",
  "more to explore",
  "featured products",
  "shop all",
  "shop now",
  "shop by category",
  "view all",
  "view all →",
  "view collection →",
  "explore all →",
  "quick add +",
  "kind words",
  "as seen in",
  "follow us",
  "follow along",
  "get collection updates",
  "join our newsletter",
  "join the list",
  "get news from us by email.",
  "get news and new arrivals by email.",
  "sign up for new arrivals and store updates.",
  "subscribe",
  "sign up",
  "email address",
  "about our store",
  "browse everything we have in one place.",
  "new",
  "view the entire catalog",
  // La Famous stall UI labels
  "message us",
  "make an offer",
  "explore the latest arrivals and find your next look.",
  "share this stall",
  "copy link",
  "download qr",

  // Header / search / bag / product chrome
  "search",
  "bag",
  "your bag",
  "open your bag",
  "account",
  "open menu",
  "back to shop",
  "share product",
  "search products",
  "close search",
  "{count} products",
  "{count} product",
  "no results for “{query}”",
  "try another product name or a shorter word.",
  "searching...",
  "search is not working right now.",
  "try again",
  "show more results",
  "home",
  "breadcrumb",
  "in stock",
  "only {count} left",
  "sold out",
  "add to cart",
  "unavailable",
  "adding...",
  "save",
  "size:",
  "previous image",
  "next image",
  "view image",

  // Cart drawer UI chrome
  "close bag",
  "your bag is empty.",

  // La Famous Boutique wishlist page
  "my wishlist",
  "your wishlist is empty.",
  "tap the heart on any item to save it here.",
  "free delivery",
  "add {amount} more for {reward}",
  "your bag qualifies for free delivery",
  "free delivery unlocked",
  "{amount} away from free delivery",
  "progress towards {reward}",
  "discount code",
  "enter code",
  "apply",
  "...",
  "off",
  "remove",
  "discount",
  "total",
  "order note",
  "add delivery instructions or a gift note...",
  "the store will see this with your order.",
  "{count} left",
  "add",
  "decrease quantity",
  "increase quantity",
  "subtotal",
  "delivery and discounts calculated at checkout.",
  // Drawer note defaults (cart): the current one and the retired "Shipping & taxes" wording
  "delivery calculated at checkout.",
  "new arrivals",
  "shop all",
  "follow us",
  "shipping & taxes calculated at checkout.",
  "checkout",
  "preview only",
  "view bag",
  "you may also like",

  // Footer UI chrome & newsletter form labels
  "shop",
  "for buyers",
  "about the company",
  "enter your email",
  "subscribe to our news",
  "by subscribing, you agree to our privacy policy.",
  "enter a valid email address.",
  "preview only: sign-ups are not sent.",
  "sign-ups open soon.",
  "your city",
  "days",

  // Technical identifiers / separators / ARIA labels
  "/",
  "email",
  "brands",
  "serums",
  "sale",
  "hair",
  "body",
  "pairings",
  "footer",
  "shop categories",
  "featured brands",
  // PEG & GABLE headings, bag words, label positions and the product names its sample facts point at
  "cart",
  "71.4",
  "25",
  "67.2",
  "16.4",
  "65.1",
  "40.8",
  "60.6",
  "35.8",
  "shop by room",
  "materials with a purpose",
  "notes from the shop",
  "new arrivals and practical tips, by email.",
  "join",
  "goes well with",
  "size, details",
  "good to know",
  "product details",
  "double coat hook",
  "pine no. 04 paint",
  "solid oak peg rail",
  "canvas tool tote",
  "natural bristle brush",
  "your cart",
  "your cart is empty.",
  "start with the hallway edit.",
  "get in touch",
  "explore",
  "finish",
  "all",
  // Lucintric bag, shop, product and contact labels: plain interface words
  "size, bust, waist, hips", // size table column names; the rows themselves are demo-only
  "add a little extra",
  "{tagline} in {colour}",
  "read more",
  "read less",
  "delivery",
  "add all · {total}",
  "checkout securely",
  "{count} item",
  "{count} items",
  "saved items",
  "delivery information",
  "bag items are not reserved until checkout.",
  "view full bag",
  "order summary",
  "standard delivery",
  "free",
  "estimated total",
  "calculating...",
  "sort by",
  "optional",
  "customer care",
  "returns",
]);

// ─── Core resolution helpers ─────────────────────────────────────────────────

function lookupScalarRuleMap(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string
): Record<string, string> | undefined {
  const themeRules = THEME_SCALAR_RULES[normalizeThemeCode(themeCode)];
  if (!themeRules) return undefined;
  return themeRules[sectionId]?.[fieldKey] ?? themeRules[sectionType]?.[fieldKey];
}

function isBrandStatementOwnerBody(
  themeCode: string,
  section: Record<string, any> | undefined
): boolean {
  if (!section || section.type !== "brand_statement") return false;
  const bodyNorm = normalizeSampleText(section.body);
  if (!bodyNorm) return false;
  if (isConfirmationHonoured("brand_statement", section, "body")) return true;
  const bodyRules = lookupScalarRuleMap(
    themeCode,
    "brand_statement",
    String(section.id ?? "brand_statement"),
    "body"
  );
  return !(bodyRules && bodyNorm in bodyRules);
}

/**
 * Resolves a single scalar string field for a live store.
 * Matches ONLY sample strings belonging to `(themeCode, section, fieldKey)`.
 * Returns the original value untouched if not a sample, if confirmed by the owner,
 * or if paired with owner-written body text.
 */
export function resolveLiveFieldValue(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  value: unknown,
  sectionContext?: Record<string, any>
): string {
  const raw = String(value ?? "");
  const key = normalizeSampleText(raw);
  if (!key) return raw;
  if (sectionContext && isConfirmationHonoured(sectionType, sectionContext, fieldKey, raw)) return raw;

  // Paired heading/body rule: if the owner wrote their own body in brand_statement, keep their heading
  if (sectionType === "brand_statement" && fieldKey === "heading" && isBrandStatementOwnerBody(themeCode, sectionContext)) {
    return raw;
  }

  const ruleMap = lookupScalarRuleMap(themeCode, sectionType, sectionId, fieldKey);
  if (ruleMap && key in ruleMap) {
    return ruleMap[key];
  }

  return raw;
}

function isSampleServiceFeatureItem(themeCode: string, item: any): boolean {
  const samples = THEME_SERVICE_FEATURE_SAMPLES[normalizeThemeCode(themeCode)];
  if (!samples || !item || typeof item !== "object") return false;
  const title = normalizeSampleText(item.title);
  const subtitle = normalizeSampleText(item.subtitle);
  const icon = normalizeSampleText(item.icon);
  return samples.some((s) => s.title === title && s.subtitle === subtitle && s.icon === icon);
}

function matchSamplePromoTile(themeCode: string, tile: any): SamplePromoTileRule | null {
  const rules = THEME_PROMO_TILE_RULES[normalizeThemeCode(themeCode)];
  if (!rules || !tile || typeof tile !== "object") return null;
  const title = normalizeSampleText(tile.title);
  const eyebrow = normalizeSampleText(tile.eyebrow);
  const buttonLabel = normalizeSampleText(tile.buttonLabel);
  const buttonLink = normalizeSampleText(tile.buttonLink);
  const image = normalizeSampleText(tile.image);
  for (const rule of rules) {
    const m = rule.match;
    if (m.title !== title) continue;
    if (m.eyebrow !== undefined && m.eyebrow !== eyebrow) continue;
    if (m.buttonLabel !== undefined && m.buttonLabel !== buttonLabel) continue;
    if (m.buttonLink !== undefined && m.buttonLink !== buttonLink) continue;
    if (m.image !== undefined && m.image !== image) continue;
    return rule;
  }
  return null;
}

function isSampleBkCategoryCircle(themeCode: string, item: any): boolean {
  if (normalizeThemeCode(themeCode) !== "beauty-klub" || !item || typeof item !== "object") return false;
  const label = normalizeSampleText(item.label);
  const image = normalizeSampleText(item.image);
  const url = normalizeSampleText(item.url);
  return BK_SAMPLE_CATEGORY_CIRCLES.some(
    (s) => s.label === label && s.image === image && s.url === url
  );
}

function isSampleBkBrand(themeCode: string, item: any): boolean {
  if (normalizeThemeCode(themeCode) !== "beauty-klub" || !item || typeof item !== "object") return false;
  const text = normalizeSampleText(item.text);
  const logo = normalizeSampleText(item.logo);
  const url = normalizeSampleText(item.url);
  return BK_SAMPLE_BRANDS.some((s) => s.text === text && s.logo === logo && s.url === url);
}

function isSamplePressLogo(themeCode: string, logo: any): boolean {
  if (!THEME_PRESS_LOGO_THEMES.has(normalizeThemeCode(themeCode)) || !logo || typeof logo !== "object") {
    return false;
  }
  const name = normalizeSampleText(logo.name);
  const image = String(logo.image ?? "").trim();
  return !image && RETIRED_PRESS_LOGOS.has(name);
}

export type LiveSampleFieldState =
  | { kind: "sample"; text: string; canConfirm: boolean }
  | { kind: "confirmed"; text: string };

function withoutConfirmations(ctx?: Record<string, any>): Record<string, any> | undefined {
  if (!ctx || !(CONFIRMED_SAMPLES_KEY in ctx)) return ctx;
  const { [CONFIRMED_SAMPLES_KEY]: _omit, ...rest } = ctx;
  return rest;
}

/**
 * Editor state for one field:
 * - `sample`: untouched sample words that the live store replaces or hides.
 *   `canConfirm` is false for claim fields (the owner must type their own).
 * - `confirmed`: the owner chose "Use these words" (non-claim field only); show Undo.
 * - null: owner text, or already neutral.
 */
function getLiveSampleFieldStateRaw(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  currentValue: unknown,
  sectionContext?: Record<string, any>
): LiveSampleFieldState | null {
  const base = computeSampleHint(
    themeCode,
    sectionType,
    sectionId,
    fieldKey,
    currentValue,
    withoutConfirmations(sectionContext)
  );
  if (!base) return null;
  const isClaim = isClaimSampleField(sectionType, fieldKey, currentValue);
  if (!isClaim && sectionContext && isFieldConfirmed(sectionContext, fieldKey)) {
    return { kind: "confirmed", text: CONFIRMED_HINT };
  }
  // A claim line with plain words to fall back on is not hidden: say what shows instead.
  const plain = demoReplacement(getThemeByCode(normalizeThemeCode(themeCode)), sectionType, sectionId, fieldKey, currentValue);
  return isClaim
    ? { kind: "sample", text: plain ? `Sample words. Until you write your own, your live store shows "${plain}".` : CLAIM_HINT, canConfirm: false }
    : { kind: "sample", text: base, canConfirm: true };
}

/** True when the field still holds sample words the owner has not confirmed (claims are never confirmed). */
export function getLiveSampleFieldState(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  currentValue: unknown,
  sectionContext?: Record<string, any>
): LiveSampleFieldState | null {
  const state = getLiveSampleFieldStateRaw(themeCode, sectionType, sectionId, fieldKey, currentValue, sectionContext);
  return state ? { ...state, text: liveSiteWords(state.text, themeCode) } : null;
}

export function isUnconfirmedSample(state: LiveSampleFieldState | null): boolean {
  return state?.kind === "sample";
}

/**
 * One list item on its own: true when it still matches that list's sample items.
 * The editor uses it to mark closed list rows that hold sample words.
 */
export function isLiveSampleListItem(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  item: unknown,
  sectionContext?: Record<string, any>
): boolean {
  return isUnconfirmedSample(
    getLiveSampleFieldState(themeCode, sectionType, sectionId, fieldKey, [item], sectionContext)
  );
}

/**
 * Returns a plain-language editor hint when `currentValue` (scalar text or repeater list)
 * contains untouched sample words/items that will be replaced or hidden on the live store.
 * Returns null when the owner edited it, confirmed "Use these words" (non-claim only),
 * or it is already neutral.
 */
export function getLiveSampleFieldHint(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  currentValue: unknown,
  sectionContext?: Record<string, any>
): string | null {
  const state = getLiveSampleFieldState(
    themeCode,
    sectionType,
    sectionId,
    fieldKey,
    currentValue,
    sectionContext
  );
  return state && state.kind === "sample" ? state.text : null;
}

function computeSampleHint(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  currentValue: unknown,
  sectionContext?: Record<string, any>
): string | null {
  const code = normalizeThemeCode(themeCode);

  if (holdsDemoWords(getThemeByCode(code), sectionType, sectionId, fieldKey, currentValue)) {
    return "Sample words. Your live store does not show these until you change them.";
  }

  // Repeater list hints
  if (Array.isArray(currentValue)) {
    if (currentValue.length === 0) return null;

    if (sectionType === "service_features" && fieldKey === "items") {
      const sampleCount = currentValue.filter((item) => isSampleServiceFeatureItem(code, item)).length;
      if (sampleCount === 0) return null;
      return sampleCount === currentValue.length
        ? "Sample items. Until you edit them or add your own, your live store hides this strip."
        : "Some items are still sample words and are hidden on your live store until you edit them.";
    }

    if (sectionType === "bk_category_circles" && fieldKey === "items") {
      const sampleCount = currentValue.filter((item) => isSampleBkCategoryCircle(code, item)).length;
      if (sampleCount === 0) return null;
      return sampleCount === currentValue.length
        ? "Sample circles. Until you edit them or add your own, your live store hides these circles."
        : "Some circles are still sample items and are hidden on your live store until you edit them.";
    }

    if (sectionType === "bk_brand_strip" && fieldKey === "items") {
      const sampleCount = currentValue.filter((item) => isSampleBkBrand(code, item)).length;
      if (sampleCount === 0) return null;
      return sampleCount === currentValue.length
        ? "Sample brands. Until you edit them or add your own, your live store hides this strip."
        : "Some brands are still sample items and are hidden on your live store until you edit them.";
    }

    if (sectionType === "logo_cloud" && fieldKey === "logos") {
      const sampleCount = currentValue.filter((logo) => isSamplePressLogo(code, logo)).length;
      if (sampleCount === 0) return null;
      return sampleCount === currentValue.length
        ? "Sample press names. Until you add your own, your live store hides this strip."
        : "Some press names are still samples and are hidden on your live store.";
    }

    if (sectionType === "collection_promo" && fieldKey === "tiles") {
      const sampleCount = currentValue.filter((tile) => Boolean(matchSamplePromoTile(code, tile))).length;
      if (sampleCount === 0) return null;
      return "Sample words. Until you edit these cards, your live store shows neutral labels on them.";
    }

    return null;
  }

  // Scalar text hint
  const raw = String(currentValue ?? "");
  if (!raw.trim()) return null;
  const live = resolveLiveFieldValue(code, sectionType, sectionId, fieldKey, raw, sectionContext);
  if (live === raw) return null;
  if (!live.trim()) {
    return "Sample words. Until you write your own, your live store hides this line.";
  }
  return `Sample words. Until you write your own, your live store shows "${live}".`;
}

const STRING_FIELDS_TO_SANITIZE = [
  "text",
  "marqueeSecondText",
  "eyebrow",
  "overlayHeading",
  "overlaySubheading",
  "heading",
  "subheading",
  "description",
  "body",
  "quote",
  "ctaLabel",
  "buttonLabel",
  "button_text",
  "title",
  "viewAllLabel",
  "caption",
  "brandDescription",
  "brandName",
  "copyrightText",
  "logoText",
  "appText",
  "cityOptions",
  "instagramHandle",
  "pairingsTitle",
  "ariaLabel",
  "imageAlt",
  "swatchesLabel",
  "formulaAriaLabel",
  "swatchesAriaLabel",
  "swatchLabel",
] as const;

function sanitizeSectionForLive(
  themeCode: string,
  section: Record<string, any>
): Record<string, any> {
  if (!section || typeof section !== "object") return section;
  const code = normalizeThemeCode(themeCode);
  const sectionType = String(section.type ?? "");
  const sectionId = String(section.id ?? sectionType);

  // 0. Words the theme's own schema marks as demo (isDemo).
  let next: Record<string, any> = {
    ...applyDemoFields(getThemeByCode(code), section, (key, value) => isConfirmationHonoured(sectionType, section, key, value)),
  };

  // 1. Sanitize scalar string fields field-by-field (passing original section as context for paired checks)
  for (const fieldKey of STRING_FIELDS_TO_SANITIZE) {
    if (typeof next[fieldKey] === "string" && next[fieldKey].length > 0) {
      const resolved = resolveLiveFieldValue(code, sectionType, sectionId, fieldKey, next[fieldKey], section);
      if (resolved !== next[fieldKey]) {
        next[fieldKey] = resolved;
      }
    }
  }

  // 2. Section-specific structural rules & empty bar/strip hiding
  switch (sectionType) {
    case "announcement_bar": {
      // A theme with its own message fields (Lucintric: message, secondMessage) has nothing to judge here.
      if (next.text === undefined && next.marqueeSecondText === undefined) break;
      const hasPrimary = Boolean(normalizeSampleText(next.text));
      const hasSecondary = Boolean(normalizeSampleText(next.marqueeSecondText));
      if (!hasPrimary && !hasSecondary) {
        next = { ...next, text: "", marqueeSecondText: "", enabled: false };
      } else if (!hasPrimary && hasSecondary) {
        next = { ...next, text: String(next.marqueeSecondText), marqueeSecondText: "" };
      }
      break;
    }

    case "service_features": {
      if (!isConfirmationHonoured(sectionType, section, "items")) {
        const items = Array.isArray(next.items) ? next.items : [];
        const kept = items.filter((item: any) => {
          const title = normalizeSampleText(item?.title);
          if (!title) return false;
          return !isSampleServiceFeatureItem(code, item);
        });
        next = kept.length === 0 ? { ...next, items: [], enabled: false } : { ...next, items: kept };
      }
      break;
    }

    case "brand_statement": {
      const hasHeading = Boolean(normalizeSampleText(next.heading));
      const hasBody = Boolean(normalizeSampleText(next.body));
      if (!hasHeading && !hasBody) {
        next = { ...next, enabled: false };
      }
      break;
    }

    case "collection_promo": {
      if (!isConfirmationHonoured(sectionType, section, "tiles") && Array.isArray(next.tiles)) {
        next = {
          ...next,
          tiles: next.tiles.map((tile: any) => {
            const matched = matchSamplePromoTile(code, tile);
            if (!matched) return tile;
            return {
              ...tile,
              title: matched.replace.title,
              ...(matched.replace.eyebrow !== undefined ? { eyebrow: matched.replace.eyebrow } : {}),
            };
          }),
        };
      }
      break;
    }

    case "social_gallery": {
      // A gallery with no photos is hidden so its heading never shows alone. Demo photos stay.
      const hasImage = Array.from({ length: 12 }, (_, k) => k + 1).some((k) => Boolean(next[`image${k}`]));
      if (!hasImage) next = { ...next, enabled: false };
      break;
    }

    case "logo_cloud": {
      if (!isConfirmationHonoured(sectionType, section, "logos")) {
        const logos = Array.isArray(next.logos) ? next.logos : [];
        const kept = logos.filter((logo: any) => {
          const name = normalizeSampleText(logo?.name);
          const image = String(logo?.image ?? "").trim();
          if (!name && !image) return false;
          return !isSamplePressLogo(code, logo);
        });
        next = kept.length === 0 ? { ...next, logos: [], enabled: false } : { ...next, logos: kept };
      }
      break;
    }

    case "bk_brand_strip": {
      if (!isConfirmationHonoured(sectionType, section, "items")) {
        const items = Array.isArray(next.items) ? next.items : [];
        const kept = items.filter((item: any) => {
          const text = normalizeSampleText(item?.text);
          const logo = String(item?.logo ?? "").trim();
          if (!text && !logo) return false;
          return !isSampleBkBrand(code, item);
        });
        next = kept.length === 0 ? { ...next, items: [], enabled: false } : { ...next, items: kept };
      }
      break;
    }

    case "bk_category_circles": {
      if (!isConfirmationHonoured(sectionType, section, "items") && Array.isArray(next.items)) {
        const kept = next.items.filter((item: any) => {
          const label = normalizeSampleText(item?.label);
          return Boolean(label) && !isSampleBkCategoryCircle(code, item);
        });
        next = { ...next, items: kept };
      }
      break;
    }

    case "bk_breadcrumb": {
      if (code === "beauty-klub" && !isConfirmationHonoured(sectionType, section, "items") && Array.isArray(next.items)) {
        next = {
          ...next,
          items: next.items.map((item: any) => {
            if (
              normalizeSampleText(item?.label) === "skincare" &&
              normalizeSampleText(item?.url) === "/collections/all"
            ) {
              return { ...item, label: "Shop" };
            }
            return item;
          }),
        };
      }
      break;
    }

    case "bk_product_accordions": {
      if (code === "beauty-klub" && !isConfirmationHonoured(sectionType, section, "items") && Array.isArray(next.items)) {
        next = {
          ...next,
          items: next.items.map((item: any) => {
            if (!item || typeof item !== "object") return item;
            if (BK_SAMPLE_ACCORDION_BODIES.has(normalizeSampleText(item.body))) {
              return { ...item, body: "" };
            }
            return item;
          }),
        };
      }
      break;
    }

    case "bk_countdown_banners": {
      if (code === "beauty-klub" && !isConfirmationHonoured(sectionType, section, "items") && Array.isArray(next.items)) {
        next = {
          ...next,
          items: next.items.map((item: any) => {
            if (!item || typeof item !== "object") return item;
            const img = normalizeSampleText(item.image);
            const alt = normalizeSampleText(item.imageAlt);
            if (BK_SAMPLE_COUNTDOWN_ALTS.some((s) => s.image === img && s.imageAlt === alt)) {
              return { ...item, imageAlt: "" };
            }
            return item;
          }),
        };
      }
      break;
    }

    default:
      break;
  }

  return next;
}

function filterSampleTrustRowItems(
  themeCode: string,
  items: Array<{ label?: string; icon?: string }>,
  confirmed = false
): Array<{ label?: string; icon?: string }> {
  if (confirmed) return items;
  const code = normalizeThemeCode(themeCode);
  const sampleLabels = THEME_TRUST_ROW_SAMPLES[code];

  // Check if glowing has the exact retired 6103863 pair (both untouched, no icon)
  const isGlowingRetiredPair =
    code === "glowing" &&
    items.length === 2 &&
    items.every((item) => !String(item?.icon ?? "").trim()) &&
    GLOWING_RETIRED_TRUST_PAIR.every((lbl) =>
      items.some((item) => normalizeSampleText(item?.label) === lbl)
    );
  if (isGlowingRetiredPair) return [];

  // Check if items are the exact untouched DEFAULT_PRODUCT_PAGE_CONFIG fallback pair
  const isDefaultFallbackPair =
    items.length === 2 &&
    items.every((item) => !String(item?.icon ?? "").trim()) &&
    DEFAULT_FALLBACK_TRUST_PAIR.every((lbl) =>
      items.some((item) => normalizeSampleText(item?.label) === lbl)
    );
  if (isDefaultFallbackPair) return [];

  if (!sampleLabels) return items;
  return items.filter((item) => {
    const label = normalizeSampleText(item?.label);
    if (!label) return false;
    const hasIcon = Boolean(String(item?.icon ?? "").trim());
    if (hasIcon) return true;
    return !sampleLabels.has(label);
  });
}

/**
 * Sanitizes a resolved CartDrawerConfig for a live store (no-op in preview/demo).
 */
export function applyLiveHonestCartConfig(
  config: CartDrawerConfig,
  isPreview: boolean,
  themeCode?: string
): CartDrawerConfig {
  if (isPreview) return config;
  const rules = THEME_CART_RULES[normalizeThemeCode(themeCode)];
  if (!rules) return config;

  const upsellKey = normalizeSampleText(config.upsellHeading);
  const unlockedKey = normalizeSampleText(config.freeDeliveryUnlockedMessage);
  const remainingKey = normalizeSampleText(config.freeDeliveryRemainingMessage);

  const isSampleThreshold =
    (config.freeDeliverySource ?? "shipping_rates") === "shipping_rates" &&
    Array.isArray(rules.sampleThresholds) &&
    rules.sampleThresholds.includes(Number(config.freeDeliveryThreshold));

  return {
    ...config,
    upsellHeading:
      rules.upsellHeading && upsellKey in rules.upsellHeading
        ? rules.upsellHeading[upsellKey]
        : config.upsellHeading,
    freeDeliveryUnlockedMessage:
      rules.freeDeliveryUnlockedMessage && unlockedKey in rules.freeDeliveryUnlockedMessage
        ? rules.freeDeliveryUnlockedMessage[unlockedKey]
        : config.freeDeliveryUnlockedMessage,
    freeDeliveryRemainingMessage:
      rules.freeDeliveryRemainingMessage && remainingKey in rules.freeDeliveryRemainingMessage
        ? rules.freeDeliveryRemainingMessage[remainingKey]
        : config.freeDeliveryRemainingMessage,
    freeDeliveryThreshold: isSampleThreshold ? 0 : config.freeDeliveryThreshold,
  };
}

/**
 * Sanitizes a resolved ProductPageConfig for a live store (no-op in preview/demo).
 */
export function applyLiveHonestProductPageConfig(
  config: ProductPageConfig,
  isPreview: boolean,
  themeCode?: string
): ProductPageConfig {
  if (isPreview) return config;

  const items = Array.isArray(config.trustRowItems) ? config.trustRowItems : [];
  const ownTrust = filterSampleTrustRowItems(
    themeCode ?? "",
    items,
    isSettingsConfirmationHonoured("productPage", config, "trustRowItems")
  ) as ProductPageConfig["trustRowItems"];

  return {
    ...config,
    trustRowItems: ownTrust,
    trustRowEnabled: ownTrust.length > 0 ? config.trustRowEnabled : false,
  };
}

/**
 * Sanitizes store metadata description on a live store so retired sample taglines never leak into SEO tags.
 */
export function sanitizeLiveMetadataDescription(
  description: unknown,
  storeName: string
): string {
  const raw = String(description ?? "").trim();
  const fallback = `Shop at ${storeName}`;
  if (!raw) return fallback;
  if (RETIRED_METADATA_DESCRIPTIONS.has(normalizeSampleText(raw))) {
    return fallback;
  }
  return raw;
}

/**
 * Main entry point: applies "Demo look, honest words" to sections and settings
 * for any of the 9 themes. Total no-op when isPreview === true.
 */
export function applyLiveHonestWords(input: {
  themeCode?: string;
  sections?: any[];
  settings?: Record<string, unknown>;
  isPreview?: boolean;
}): { sections: any[]; settings: Record<string, unknown> } {
  const sections = Array.isArray(input.sections) ? input.sections : [];
  const settings = (input.settings ?? {}) as Record<string, unknown>;
  if (input.isPreview) {
    return { sections, settings };
  }

  const code = normalizeThemeCode(input.themeCode);
  const nextSections = sections.map((section) => sanitizeSectionForLive(code, section));

  const themeDef = code ? getThemeByCode(code) : null;
  const rawPdp = (settings.productPage ?? {}) as Record<string, unknown>;
  const pdpItems = Array.isArray(rawPdp.trustRowItems)
    ? (rawPdp.trustRowItems as Array<{ label?: string; icon?: string }>)
    : (((themeDef?.productPage as any)?.trustRowItems ?? []) as Array<{ label?: string; icon?: string }>);
  const ownTrust = filterSampleTrustRowItems(code, pdpItems, isSettingsConfirmationHonoured("productPage", rawPdp, "trustRowItems"));

  const nextSettings: Record<string, unknown> = {
    ...settings,
    productPage: {
      ...rawPdp,
      trustRowItems: ownTrust,
      ...(ownTrust.length === 0 ? { trustRowEnabled: false } : {}),
    },
  };

  const cartRules = THEME_CART_RULES[code];
  if (cartRules && settings.cartDrawer && typeof settings.cartDrawer === "object") {
    const rawCart = settings.cartDrawer as Record<string, unknown>;
    const upsellKey = normalizeSampleText(rawCart.upsellHeading);
    const unlockedKey = normalizeSampleText(rawCart.freeDeliveryUnlockedMessage);
    const remainingKey = normalizeSampleText(rawCart.freeDeliveryRemainingMessage);
    nextSettings.cartDrawer = {
      ...rawCart,
      ...(!isSettingsConfirmationHonoured("cartDrawer", rawCart, "upsellHeading") &&
      cartRules.upsellHeading &&
      upsellKey in cartRules.upsellHeading
        ? { upsellHeading: cartRules.upsellHeading[upsellKey] }
        : {}),
      ...(!isSettingsConfirmationHonoured("cartDrawer", rawCart, "freeDeliveryUnlockedMessage") &&
      cartRules.freeDeliveryUnlockedMessage &&
      unlockedKey in cartRules.freeDeliveryUnlockedMessage
        ? { freeDeliveryUnlockedMessage: cartRules.freeDeliveryUnlockedMessage[unlockedKey] }
        : {}),
      ...(!isSettingsConfirmationHonoured("cartDrawer", rawCart, "freeDeliveryRemainingMessage") &&
      cartRules.freeDeliveryRemainingMessage &&
      remainingKey in cartRules.freeDeliveryRemainingMessage
        ? { freeDeliveryRemainingMessage: cartRules.freeDeliveryRemainingMessage[remainingKey] }
        : {}),
    };
  }

  return { sections: nextSections, settings: nextSettings };
}

export interface UnclassifiedDefaultFinding {
  themeCode: string;
  location: string;
  value: string;
}

/**
 * Guard helper used by unit tests: verifies that EVERY non-empty text default across
 * every theme's editableSections, productPage.trustRowItems, and cartDrawer is
 * explicitly covered by that theme's live-store honest-words rules or marked safe neutral.
 */
export function auditThemeDefaultsCoverage(
  themes: ThemeDefinition[]
): UnclassifiedDefaultFinding[] {
  const findings: UnclassifiedDefaultFinding[] = [];

  const isCoveredScalar = (
    themeCode: string,
    sectionType: string,
    sectionId: string,
    fieldKey: string,
    val: string
  ): boolean => {
    const norm = normalizeSampleText(val);
    if (!norm) return true;
    if (SAFE_NEUTRAL_DEFAULTS.has(norm)) return true;
    const ruleMap = lookupScalarRuleMap(themeCode, sectionType, sectionId, fieldKey);
    if (ruleMap && norm in ruleMap) return true;
    return false;
  };

  for (const theme of themes) {
    const code = normalizeThemeCode(theme.code);

    // 1. Product page trust row items
    const trustItems = ((theme.productPage as any)?.trustRowItems ?? []) as Array<{ label?: string; icon?: string }>;
    for (const item of trustItems) {
      const norm = normalizeSampleText(item?.label);
      const sampleSet = THEME_TRUST_ROW_SAMPLES[code];
      if (norm && !(sampleSet && sampleSet.has(norm)) && !SAFE_NEUTRAL_DEFAULTS.has(norm)) {
        findings.push({
          themeCode: theme.code,
          location: "productPage.trustRowItems",
          value: String(item?.label ?? ""),
        });
      }
    }

    // 2. Cart drawer text defaults
    const cart = (theme.cartDrawer ?? {}) as Record<string, unknown>;
    const cartRules = THEME_CART_RULES[code];
    for (const key of [
      "title",
      "upsellHeading",
      "freeDeliveryUnlockedMessage",
      "freeDeliveryRemainingMessage",
      "emptyMessage",
    ] as const) {
      const val = String(cart[key] ?? "").trim();
      const norm = normalizeSampleText(val);
      if (!norm || SAFE_NEUTRAL_DEFAULTS.has(norm)) continue;
      const mapped =
        (key === "upsellHeading" && cartRules?.upsellHeading && norm in cartRules.upsellHeading) ||
        (key === "freeDeliveryUnlockedMessage" &&
          cartRules?.freeDeliveryUnlockedMessage &&
          norm in cartRules.freeDeliveryUnlockedMessage) ||
        (key === "freeDeliveryRemainingMessage" &&
          cartRules?.freeDeliveryRemainingMessage &&
          norm in cartRules.freeDeliveryRemainingMessage);
      if (!mapped) {
        findings.push({ themeCode: theme.code, location: `cartDrawer.${key}`, value: val });
      }
    }

    // 3. Editable sections (themes that mark demo words are checked field by field)
    if (usesDemoFields(theme)) {
      findings.push(...auditDemoFields(theme, SAFE_NEUTRAL_DEFAULTS).map((f) => ({ themeCode: theme.code, ...f })));
      continue;
    }
    for (const section of theme.editableSections) {
      for (const field of section.fields) {
        // isSample without isDemo: editable sample styling copy shown live (founder ruling, 15 Dec 2026).
        // Real claims (sale %, reviews/ratings, scarcity, unconfigured delivery/returns promises) are checked separately.
        if (field.isSample && !field.isDemo) continue;
        if (field.type === "text" || field.type === "textarea" || field.type === "richtext") {
          const val = String(field.defaultValue ?? "").trim();
          if (val && !isCoveredScalar(code, section.type, section.id, field.key, val)) {
            findings.push({
              themeCode: theme.code,
              location: `${section.id}.${field.key}`,
              value: val,
            });
          }
        } else if (field.type === "repeater" && Array.isArray(field.defaultValue)) {
          for (const item of field.defaultValue as Array<Record<string, unknown>>) {
            if (!item || typeof item !== "object") continue;
            if (section.type === "service_features") {
              const title = String(item.title ?? "").trim();
              if (title && !isSampleServiceFeatureItem(code, item) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(title))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.items.title`, value: title });
              }
            } else if (section.type === "collection_promo") {
              const title = String(item.title ?? "").trim();
              if (title && !matchSamplePromoTile(code, item) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(title))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.tiles.title`, value: title });
              }
            } else if (section.type === "bk_brand_strip") {
              const text = String(item.text ?? "").trim();
              if (text && !isSampleBkBrand(code, item) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(text))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.items.text`, value: text });
              }
            } else if (section.type === "bk_category_circles") {
              const label = String(item.label ?? "").trim();
              if (label && !isSampleBkCategoryCircle(code, item) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(label))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.items.label`, value: label });
              }
            } else if (section.type === "logo_cloud") {
              const name = String(item.name ?? "").trim();
              if (name && !isSamplePressLogo(code, item)) {
                findings.push({ themeCode: theme.code, location: `${section.id}.logos.name`, value: name });
              }
            }
          }
        }
      }
    }
  }

  return findings;
}
