/**
 * Shared live-store "Demo look, honest words" engine (Founder rule, 12 Dec).
 *
 * Pure, zero-DB-mutation render-time filter used by all 9 themes:
 * - Demo (/theme-preview/*) and Theme Editor preview (isPreview === true):
 *   returns sections, settings, cart, and product-page configs unchanged.
 * - Live store (isPreview === false):
 *   replaces untouched sample strings field-by-field with neutral honest copy
 *   (or "" for claims / invented products / taglines), hides any bar or strip
 *   that ends up empty, and keeps demo photos and layout intact.
 *   Owner-written text is never altered.
 */
import { getThemeByCode } from "./registry";
import type { CartDrawerConfig, ProductPageConfig } from "./storefrontConfig";
import type { ThemeDefinition } from "./types";

export function normalizeSampleText(value: unknown): string {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n /g, "\n")
    .trim()
    .toLowerCase();
}

/**
 * Known sample strings (current defaults + retired git-history defaults + showcase copy)
 * mapped to their honest live-store replacement ("" means hide/omit the line).
 */
export const SAMPLE_WORD_REPLACEMENTS: Record<string, string> = {
  // --- Hero eyebrows (invented collections / capsules / lookbooks) ---
  "the bathing cabinet": "",
  "the slow wardrobe": "",
  "the studio rotation": "",
  "the daily ritual": "",
  "the texture edit": "",
  "the lookbook": "",
  "independent spirit, always": "",

  // --- Hero & campaign banner headlines (demo / retired) ---
  "a quieter kind of care.": "The new collection",
  "ease into the everyday.": "The new collection",
  "find your own pace.": "The new collection",
  "a softer start.": "The new collection",
  "glow, gently.": "The new collection",
  "new season collection.": "The new collection",
  "hair with presence.": "The new collection",
  "the legacy capsule": "The new collection",
  "field notes": "Explore the collection",
  "creator's club vol. 3": "New season",

  // --- Hero subheadings (invented product/category descriptions) ---
  "daily care for face and hands.": "",
  "linen layers in clay, sage and stone.": "",
  "a high-rise training layer with a soft matte finish.": "",
  "a milky serum for a dewy finish.": "",
  "golden skincare for a luminous, lasting finish.": "",
  "explore our latest arrivals and signature pieces.": "",
  "a glossy s-wave with movement from root to tip.": "",
  "thoughtfully crafted pieces designed to elevate your everyday ritual.": "",

  // --- Hero & banner CTAs ---
  "explore skincare →": "Shop all →",
  "shop the edit": "Shop all",
  "shop skincare →": "Shop all →",
  "shop the ritual": "Shop all",
  "shop the ritual →": "Shop all →",
  "shop layers →": "Shop all →",
  "shop collection →": "Shop all →",
  "shop dune →": "Shop all →",
  "explore the edit": "Shop all",
  "discover the collection": "Shop all",

  // --- Featured products headings ---
  "cabinet essentials": "Featured products",
  "pieces to live in": "Featured products",

  // --- Category grid / collection promo headings ---
  "shop by ritual": "Shop by category",
  "shop by step": "Explore the collection",

  // --- Promotional banner / image_text (current + retired) ---
  "featured ritual": "Explore the collection",
  "the dune ritual": "Explore the collection",
  "daily essentials chosen for calm, considered routines.": "",
  "massage dune barrier cream onto freshly cleansed skin.": "",
  "light layers for cooler mornings": "Explore the collection",
  "start with the field day jacket.": "",
  "the evening routine": "Explore the collection",
  "cleanse, then smooth on a pump of petal milk.": "",

  // --- Brand statements (claims / invented story) ---
  "skin that looks lit from within.": "",
  "small-batch formulas, honest ingredients, and a routine that takes minutes.": "",
  "training layers designed for studio sessions and everything after.": "",
  "thoughtfully chosen essentials designed for everyday use.": "",
  "texture, your way": "",
  "human hair bundles and edits chosen for movement, shine and wear.": "",
  '"elevated quality, crafted for daily life"': "",

  // --- Newsletter headings, subheadings, quotes ---
  "join the glow list": "Join our newsletter",
  "join the studio list": "Join our newsletter",
  "join the velune list": "Join our newsletter",
  "early access and 10% off your first order.": "Sign up for new arrivals and store updates.",
  "sign up for our newsletter for early access to new arrivals.": "Sign up for new arrivals and store updates.",
  "new drops and studio notes, straight to your inbox.": "Sign up for new arrivals and store updates.",
  "new textures and care notes, straight to your inbox.": "Sign up for new arrivals and store updates.",
  "natural textures, relaxed cuts and earthy tones.": "",
  "a simple routine for mornings and evenings.": "",
  "creams, oils and cleansers for everyday use.": "",

  // --- Social gallery headings & retired handles ---
  "glow with us": "Follow us",
  "in the studio": "Follow us",
  "worn by you": "Follow us",
  "@sableacre": "",
  "sample handle for the demo.": "",

  // --- Footer sample descriptions, brand names, app cards, copyright ---
  "collection updates\nunited kingdom · gbp": "",
  "creams, oils and cleansers for everyday use.\nunited kingdom · gbp": "",
  "find the cleansers, treatments and everyday essentials that earn their place on your shelf.\nbuild a routine that suits your skin, from the first cleanse to the last layer.": "",
  "download our app to keep up with the latest news": "",
  "beauty klub": "",
  "beauty klub online skincare store": "",
  "© beauty klub": "",
  "london, manchester, edinburgh": "",

  // --- Beauty Klub shelves, countdown, pairings, skincare-specific labels ---
  "serums & treatments": "Featured",
  "explore serums & treatments": "View all",
  "hair & scalp": "More to explore",
  "explore hair & scalp": "View all",
  "body care": "Collection",
  "explore body care": "View all",
  "explore new": "View all",
  "left until the end of the sale": "",
  "explore the perfect pairings": "You may also like",
  "explore explore the perfect pairings": "View all",
  "perfect pairings": "You may also like",
  "skincare": "Shop",
  "skincare categories": "Categories",
  "{count} formulas": "{count} options",
  "formula and stock": "Options and stock",
  "available formulas": "Available options",
  "formula": "Option",
  "open frosted skincare cream jar with a champagne-gold lid": "",
  "skincare bottles on pink plinths": "",
  "close-up portrait of two skincare models": "",
  "smoothing serum onto cheek": "",

  // --- Beauty Klub retired showcase accordion sample bodies ---
  "ceramides, squalane and oat lipids.": "",
  "massage a small amount into clean skin morning and evening.": "",
  "50 ml | 1.7 fl. oz.": "",

  // --- Cart drawer sample headings & UK/complimentary delivery wording ---
  "complete the ritual": "You may also like",
  "complete the edit": "You may also like",
  "complimentary uk delivery unlocked": "Free delivery unlocked",
  "complimentary delivery unlocked": "Free delivery unlocked",
  "{amount} away from complimentary uk delivery": "{amount} away from free delivery",
  "{amount} away from complimentary delivery": "{amount} away from free delivery",
  "easy returns": "",
};

/**
 * Section-specific overrides where the same sample string means something different
 * depending on section type/id (e.g. featured_products vs hero eyebrow).
 */
export const SECTION_FIELD_OVERRIDES: Record<string, Record<string, string>> = {
  "featured_products.heading": {
    "the studio rotation": "Featured products",
    "the daily ritual": "Featured products",
    "the texture edit": "Featured products",
    "the edit": "Featured products",
  },
  "brand_statement.heading": {
    "made to move with you": "",
    "our story": "",
  },
  "newsletter.heading": {
    "good emails": "Join our newsletter",
  },
  "hero.eyebrow": {
    "the new collection": "",
  },
  "campaign_banner_2.eyebrow": {
    "the lookbook": "",
  },
  "campaign_banner_3.eyebrow": {
    "independent spirit, always": "",
  },
};

/** Sample / retired announcement bar texts that must be cleared & hidden on live stores. */
export const SAMPLE_ANNOUNCEMENT_TEXTS: ReadonlySet<string> = new Set([
  "free delivery on qualifying orders",
  "free delivery on your first order",
  "free uk delivery on orders over £60",
  "complimentary uk delivery on orders over £75",
  "complimentary uk delivery on qualifying orders",
  "complimentary shipping on qualifying orders",
  "10% off your first order when you spend £100",
  "new seasonal edit available now",
  "welcome to the studio",
  "welcome to the ritual",
  "welcome to our store",
]);

/** Sample / retired service_features item titles dropped on live stores. */
export const SAMPLE_FEATURE_TITLES: ReadonlySet<string> = new Set([
  "free shipping",
  "free delivery",
  "easy returns",
  "100% organic",
  "secure payment",
  "30-day returns",
  "fast dispatch",
  "quality checked",
  "dedicated support",
  "dermatologist tested",
  "cruelty free",
  "uk delivery",
  "small-batch care",
  "the collection",
  "curated edit",
  "shop the collection",
  "studio sessions",
  "everyday layers",
  "cleanse",
  "hydrate",
  "gentle",
  "moisturise",
  "complimentary uk delivery over £75",
  "new arrivals",
]);

/** Sample / retired product-page trust row labels dropped on live stores. */
export const SAMPLE_TRUST_ROW_LABELS: ReadonlySet<string> = new Set([
  "free delivery on qualifying orders",
  "easy returns",
  "uk delivery",
  "30-day returns",
  "free delivery",
  "complimentary delivery",
  "complimentary uk delivery",
]);

/** Retired fake press logos dropped on live stores. */
export const SAMPLE_PRESS_LOGOS: ReadonlySet<string> = new Set([
  "vogue",
  "elle",
  "bazaar",
  "glamour",
  "allure",
]);

/** Sample fake brands in Beauty Klub's brand_strip dropped on live stores. */
export const SAMPLE_FAKE_BRANDS: ReadonlySet<string> = new Set([
  "nacre",
  "fieldwork",
  "soft form",
  "june & coast",
  "amberlab",
  "good hour",
]);

/** Sample skincare category circle labels in Beauty Klub dropped on live stores. */
export const SAMPLE_SKINCARE_CIRCLES: ReadonlySet<string> = new Set([
  "cleansers",
  "serums",
  "moisturizers",
  "spf",
  "masks",
  "eye care",
  "body care",
]);

/** Sample promo tile title replacements (keeps demo photos and layout). */
export const SAMPLE_PROMO_TILE_TITLES: Record<string, string> = {
  brighten: "New arrivals",
  restore: "Featured",
  "the ritual set": "Shop all",
  "cleanse →": "New arrivals →",
  "treat →": "Featured →",
  "moisturise →": "Essentials →",
  "find your routine →": "Shop all →",
  "collection 1": "New arrivals",
  "collection 2": "Shop all",
};

/** Sample promo tile eyebrows cleared on live stores. */
export const SAMPLE_PROMO_TILE_EYEBROWS: ReadonlySet<string> = new Set([
  "the morning ritual",
  "the evening ritual",
  "gifting",
]);

/** Sample theme free-delivery thresholds that must not act as fake live promises. */
const SAMPLE_FREE_DELIVERY_THRESHOLDS = new Set([60, 75]);

/**
 * Neutral UI chrome & already-honest defaults explicitly allowed as-is on live stores.
 * Used by the default-coverage guard test so any NEW non-neutral theme default fails CI
 * until it is either mapped above or explicitly reviewed as safe neutral UI text.
 */
export const SAFE_NEUTRAL_DEFAULTS: ReadonlySet<string> = new Set([
  // Generic shop headings & CTAs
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
  "get news from us by email.",
  "sign up for new arrivals and store updates.",
  "subscribe",
  "sign up",
  "email address",
  "about our store",
  "browse everything we have in one place.",
  "new",
  "view the entire catalog",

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
]);

/**
 * Resolves a single string field for a live store.
 * Returns the original value untouched if it is not a known sample string.
 */
export function resolveLiveFieldValue(
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  value: unknown
): string {
  const raw = String(value ?? "");
  const key = normalizeSampleText(raw);
  if (!key) return raw;

  if (sectionType === "announcement_bar" && fieldKey === "text") {
    return SAMPLE_ANNOUNCEMENT_TEXTS.has(key) ? "" : raw;
  }

  const byId = SECTION_FIELD_OVERRIDES[`${sectionId}.${fieldKey}`];
  if (byId && key in byId) return byId[key];

  const byType = SECTION_FIELD_OVERRIDES[`${sectionType}.${fieldKey}`];
  if (byType && key in byType) return byType[key];

  if (key in SAMPLE_WORD_REPLACEMENTS) {
    return SAMPLE_WORD_REPLACEMENTS[key];
  }

  return raw;
}

/**
 * Returns a plain-language editor hint when `currentValue` is a sample string
 * that will be replaced or hidden on the live store. Returns null when the owner
 * wrote their own words or the string is already neutral.
 */
export function getLiveSampleFieldHint(
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  currentValue: unknown
): string | null {
  const raw = String(currentValue ?? "");
  if (!raw.trim()) return null;
  const live = resolveLiveFieldValue(sectionType, sectionId, fieldKey, raw);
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

function sanitizeSectionForLive(section: Record<string, any>): Record<string, any> {
  if (!section || typeof section !== "object") return section;
  const sectionType = String(section.type ?? "");
  const sectionId = String(section.id ?? sectionType);

  let next: Record<string, any> = { ...section };

  // 1. Sanitize scalar string fields field-by-field
  for (const fieldKey of STRING_FIELDS_TO_SANITIZE) {
    if (typeof next[fieldKey] === "string" && next[fieldKey].length > 0) {
      const resolved = resolveLiveFieldValue(sectionType, sectionId, fieldKey, next[fieldKey]);
      if (resolved !== next[fieldKey]) {
        next[fieldKey] = resolved;
      }
    }
  }

  // 2. Section-specific structural rules & empty bar/strip hiding
  switch (sectionType) {
    case "announcement_bar": {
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
      const items = Array.isArray(next.items) ? next.items : [];
      const kept = items.filter((item: any) => {
        const title = normalizeSampleText(item?.title);
        if (!title) return false;
        return !SAMPLE_FEATURE_TITLES.has(title);
      });
      next = kept.length === 0 ? { ...next, items: [], enabled: false } : { ...next, items: kept };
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
      if (Array.isArray(next.tiles)) {
        next = {
          ...next,
          tiles: next.tiles.map((tile: any) => {
            if (!tile || typeof tile !== "object") return tile;
            const titleKey = normalizeSampleText(tile.title);
            const eyebrowKey = normalizeSampleText(tile.eyebrow);
            const nextTitle =
              titleKey in SAMPLE_PROMO_TILE_TITLES ? SAMPLE_PROMO_TILE_TITLES[titleKey] : tile.title;
            const nextEyebrow = SAMPLE_PROMO_TILE_EYEBROWS.has(eyebrowKey) ? "" : tile.eyebrow;
            return { ...tile, title: nextTitle, eyebrow: nextEyebrow };
          }),
        };
      }
      break;
    }

    case "logo_cloud": {
      const logos = Array.isArray(next.logos) ? next.logos : [];
      const kept = logos.filter((logo: any) => {
        const name = normalizeSampleText(logo?.name);
        const image = String(logo?.image ?? "").trim();
        if (!name && !image) return false;
        if (!image && SAMPLE_PRESS_LOGOS.has(name)) return false;
        return true;
      });
      next = kept.length === 0 ? { ...next, logos: [], enabled: false } : { ...next, logos: kept };
      break;
    }

    case "bk_brand_strip": {
      const items = Array.isArray(next.items) ? next.items : [];
      const kept = items.filter((item: any) => {
        const text = normalizeSampleText(item?.text);
        const logo = String(item?.logo ?? "").trim();
        if (!text && !logo) return false;
        if (!logo && SAMPLE_FAKE_BRANDS.has(text)) return false;
        return true;
      });
      next = kept.length === 0 ? { ...next, items: [], enabled: false } : { ...next, items: kept };
      break;
    }

    case "bk_category_circles": {
      if (Array.isArray(next.items)) {
        const kept = next.items.filter((item: any) => {
          const label = normalizeSampleText(item?.label);
          return label && !SAMPLE_SKINCARE_CIRCLES.has(label);
        });
        next = { ...next, items: kept };
      }
      break;
    }

    case "bk_breadcrumb": {
      if (Array.isArray(next.items)) {
        next = {
          ...next,
          items: next.items.map((item: any) => {
            const label = normalizeSampleText(item?.label);
            return label in SAMPLE_WORD_REPLACEMENTS
              ? { ...item, label: SAMPLE_WORD_REPLACEMENTS[label] || "Shop" }
              : item;
          }),
        };
      }
      break;
    }

    case "bk_product_accordions": {
      if (Array.isArray(next.items)) {
        next = {
          ...next,
          items: next.items.map((item: any) => {
            if (!item || typeof item !== "object") return item;
            const body = resolveLiveFieldValue(sectionType, sectionId, "body", item.body);
            return body !== item.body ? { ...item, body } : item;
          }),
        };
      }
      break;
    }

    case "bk_countdown_banners": {
      if (Array.isArray(next.items)) {
        next = {
          ...next,
          items: next.items.map((item: any) => {
            if (!item || typeof item !== "object") return item;
            const alt = resolveLiveFieldValue(sectionType, sectionId, "imageAlt", item.imageAlt);
            return alt !== item.imageAlt ? { ...item, imageAlt: alt } : item;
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

/**
 * Sanitizes a resolved CartDrawerConfig for a live store (no-op in preview/demo).
 */
export function applyLiveHonestCartConfig(
  config: CartDrawerConfig,
  isPreview: boolean
): CartDrawerConfig {
  if (isPreview) return config;

  const upsellKey = normalizeSampleText(config.upsellHeading);
  const unlockedKey = normalizeSampleText(config.freeDeliveryUnlockedMessage);
  const remainingKey = normalizeSampleText(config.freeDeliveryRemainingMessage);

  const isSampleThreshold =
    (config.freeDeliverySource ?? "shipping_rates") === "shipping_rates" &&
    SAMPLE_FREE_DELIVERY_THRESHOLDS.has(Number(config.freeDeliveryThreshold));

  return {
    ...config,
    upsellHeading:
      upsellKey in SAMPLE_WORD_REPLACEMENTS
        ? SAMPLE_WORD_REPLACEMENTS[upsellKey] || "You may also like"
        : config.upsellHeading,
    freeDeliveryUnlockedMessage:
      unlockedKey in SAMPLE_WORD_REPLACEMENTS
        ? SAMPLE_WORD_REPLACEMENTS[unlockedKey] || "Free delivery unlocked"
        : config.freeDeliveryUnlockedMessage,
    freeDeliveryRemainingMessage:
      remainingKey in SAMPLE_WORD_REPLACEMENTS
        ? SAMPLE_WORD_REPLACEMENTS[remainingKey] || "{amount} away from free delivery"
        : config.freeDeliveryRemainingMessage,
    freeDeliveryThreshold: isSampleThreshold ? 0 : config.freeDeliveryThreshold,
  };
}

/**
 * Sanitizes a resolved ProductPageConfig for a live store (no-op in preview/demo).
 */
export function applyLiveHonestProductPageConfig(
  config: ProductPageConfig,
  isPreview: boolean
): ProductPageConfig {
  if (isPreview) return config;

  const items = Array.isArray(config.trustRowItems) ? config.trustRowItems : [];
  const ownTrust = items.filter((item) => {
    const label = normalizeSampleText(item?.label);
    return Boolean(label) && !SAMPLE_TRUST_ROW_LABELS.has(label);
  });

  return {
    ...config,
    trustRowItems: ownTrust,
    trustRowEnabled: ownTrust.length > 0 ? config.trustRowEnabled : false,
  };
}

/**
 * Sanitizes store metadata description on a live store so sample taglines never leak into SEO tags.
 */
export function sanitizeLiveMetadataDescription(
  description: unknown,
  storeName: string
): string {
  const raw = String(description ?? "").trim();
  const fallback = `Shop at ${storeName}`;
  if (!raw) return fallback;
  const key = normalizeSampleText(raw);
  if (key in SAMPLE_WORD_REPLACEMENTS) {
    return SAMPLE_WORD_REPLACEMENTS[key] || fallback;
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

  const nextSections = sections.map((section) => sanitizeSectionForLive(section));

  // Sanitize productPage trustRowItems & cartDrawer inside settings as well
  const themeDef = input.themeCode ? getThemeByCode(String(input.themeCode).toLowerCase()) : null;
  const rawPdp = (settings.productPage ?? {}) as Record<string, unknown>;
  const pdpItems = Array.isArray(rawPdp.trustRowItems)
    ? (rawPdp.trustRowItems as Array<{ label?: string }>)
    : (((themeDef?.productPage as any)?.trustRowItems ?? []) as Array<{ label?: string }>);
  const ownTrust = pdpItems.filter((item) => {
    const label = normalizeSampleText(item?.label);
    return Boolean(label) && !SAMPLE_TRUST_ROW_LABELS.has(label);
  });

  const nextSettings: Record<string, unknown> = {
    ...settings,
    productPage: {
      ...rawPdp,
      trustRowItems: ownTrust,
      ...(ownTrust.length === 0 ? { trustRowEnabled: false } : {}),
    },
  };

  if (settings.cartDrawer && typeof settings.cartDrawer === "object") {
    const rawCart = settings.cartDrawer as Record<string, unknown>;
    const upsellKey = normalizeSampleText(rawCart.upsellHeading);
    const unlockedKey = normalizeSampleText(rawCart.freeDeliveryUnlockedMessage);
    const remainingKey = normalizeSampleText(rawCart.freeDeliveryRemainingMessage);
    nextSettings.cartDrawer = {
      ...rawCart,
      ...(upsellKey in SAMPLE_WORD_REPLACEMENTS
        ? { upsellHeading: SAMPLE_WORD_REPLACEMENTS[upsellKey] || "You may also like" }
        : {}),
      ...(unlockedKey in SAMPLE_WORD_REPLACEMENTS
        ? { freeDeliveryUnlockedMessage: SAMPLE_WORD_REPLACEMENTS[unlockedKey] || "Free delivery unlocked" }
        : {}),
      ...(remainingKey in SAMPLE_WORD_REPLACEMENTS
        ? { freeDeliveryRemainingMessage: SAMPLE_WORD_REPLACEMENTS[remainingKey] || "{amount} away from free delivery" }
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
 * explicitly covered by the live-store honest-words rules or marked safe neutral.
 */
export function auditThemeDefaultsCoverage(
  themes: ThemeDefinition[]
): UnclassifiedDefaultFinding[] {
  const findings: UnclassifiedDefaultFinding[] = [];

  const isCoveredString = (
    sectionType: string,
    sectionId: string,
    fieldKey: string,
    val: string
  ): boolean => {
    const norm = normalizeSampleText(val);
    if (!norm) return true;
    if (SAFE_NEUTRAL_DEFAULTS.has(norm)) return true;
    if (sectionType === "announcement_bar" && fieldKey === "text" && SAMPLE_ANNOUNCEMENT_TEXTS.has(norm)) {
      return true;
    }
    if (norm in SAMPLE_WORD_REPLACEMENTS) return true;
    if (SECTION_FIELD_OVERRIDES[`${sectionId}.${fieldKey}`]?.[norm] !== undefined) return true;
    if (SECTION_FIELD_OVERRIDES[`${sectionType}.${fieldKey}`]?.[norm] !== undefined) return true;
    return false;
  };

  for (const theme of themes) {
    // 1. Product page trust row items
    const trustItems = ((theme.productPage as any)?.trustRowItems ?? []) as Array<{ label?: string }>;
    for (const item of trustItems) {
      const norm = normalizeSampleText(item?.label);
      if (norm && !SAMPLE_TRUST_ROW_LABELS.has(norm) && !SAFE_NEUTRAL_DEFAULTS.has(norm)) {
        findings.push({
          themeCode: theme.code,
          location: "productPage.trustRowItems",
          value: String(item?.label ?? ""),
        });
      }
    }

    // 2. Cart drawer text defaults
    const cart = (theme.cartDrawer ?? {}) as Record<string, unknown>;
    for (const key of [
      "title",
      "upsellHeading",
      "freeDeliveryUnlockedMessage",
      "freeDeliveryRemainingMessage",
      "emptyMessage",
    ]) {
      const val = String(cart[key] ?? "").trim();
      if (val && !isCoveredString("cartDrawer", "cartDrawer", key, val)) {
        findings.push({ themeCode: theme.code, location: `cartDrawer.${key}`, value: val });
      }
    }

    // 3. Editable sections
    for (const section of theme.editableSections) {
      for (const field of section.fields) {
        if (field.type === "text" || field.type === "textarea" || field.type === "richtext") {
          const val = String(field.defaultValue ?? "").trim();
          if (val && !isCoveredString(section.type, section.id, field.key, val)) {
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
              if (title && !SAMPLE_FEATURE_TITLES.has(normalizeSampleText(title)) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(title))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.items.title`, value: title });
              }
            } else if (section.type === "collection_promo") {
              const title = String(item.title ?? "").trim();
              if (title && !(normalizeSampleText(title) in SAMPLE_PROMO_TILE_TITLES) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(title))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.tiles.title`, value: title });
              }
              const eyebrow = String(item.eyebrow ?? "").trim();
              if (eyebrow && !SAMPLE_PROMO_TILE_EYEBROWS.has(normalizeSampleText(eyebrow)) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(eyebrow))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.tiles.eyebrow`, value: eyebrow });
              }
            } else if (section.type === "bk_brand_strip") {
              const text = String(item.text ?? "").trim();
              if (text && !SAMPLE_FAKE_BRANDS.has(normalizeSampleText(text)) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(text))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.items.text`, value: text });
              }
            } else if (section.type === "bk_category_circles") {
              const label = String(item.label ?? "").trim();
              if (label && !SAMPLE_SKINCARE_CIRCLES.has(normalizeSampleText(label)) && !SAFE_NEUTRAL_DEFAULTS.has(normalizeSampleText(label))) {
                findings.push({ themeCode: theme.code, location: `${section.id}.items.label`, value: label });
              }
            } else if (section.type === "logo_cloud") {
              const name = String(item.name ?? "").trim();
              if (name && !SAMPLE_PRESS_LOGOS.has(normalizeSampleText(name))) {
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
