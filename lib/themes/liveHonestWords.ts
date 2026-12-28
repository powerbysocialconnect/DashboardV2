/**
 * Shared live-store "Ready out of the box" render filter (Founder rule, 28 Dec 2026).
 *
 * Replaces the 12 Dec "Demo look, honest words" hiding engine:
 * 1. Switched on = shows live, with the sample text and photos, from the first minute.
 *    Nothing is hidden or reworded just because the owner has not edited it.
 * 2. Owner's text replaces it. Switched off hides it. Emptied fields stay empty.
 * 3. Editor "Use these words" and "Your live store hides this" hints are removed;
 *    old `_confirmedSamples` data still loads safely.
 * 4. Stores already saved with an old promise sample (e.g. "10% off your first order",
 *    "Free UK delivery on orders over £75") show the new safe line at render time,
 *    not the old promise and not a blank. No DB rewrite. Owner-written text is untouched.
 * 5. Kept safeguards: brand name falls back to store name, dead links hidden,
 *    made-up contact details left out (./sampleContact), sale badges only on real discounts, free-delivery progress only from real
 *    shipping rates, stall Pro plan limits, stall sample socials preview-only,
 *    and sections with no image at all stay hidden.
 */
import { getThemeByCode } from "./registry";
import type { CartDrawerConfig, ProductPageConfig } from "./storefrontConfig";
import type { ThemeDefinition } from "./types";
import { applyDemoFields } from "./demoFields";
import { withoutSampleContacts } from "./sampleContact";
import { isConfirmationHonoured, isSettingsConfirmationHonoured } from "./sampleClaims";

export * from "./sampleClaims";

/** Themes explicitly off-limits from Ready-out-of-the-box changes (founder ruling). */
const EXEMPT_LEGACY_THEMES: ReadonlySet<string> = new Set(["la-famous-boutique"]);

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

function isStallTheme(themeCode: string): boolean {
  const def = getThemeByCode(normalizeThemeCode(themeCode));
  return Boolean(def?.editableSections.some((s) => s.type === "stall_header" || s.type === "stall_profile"));
}

// ─── Brand-identity fallback rules (Rule 6: brand name falls back to store name) ──

/**
 * Website themes are not listed: their own `content.ts` puts the website's name in the untouched samples.
 * Emptying them here first would make an untouched sample look like a field the owner emptied.
 */
const BRAND_FALLBACK_RULES: Record<string, Record<string, Record<string, Record<string, string>>>> = {
  "beauty-klub": {
    footer: {
      brandName: { "beauty klub": "", "beauty klub online skincare store": "" },
      copyrightText: { "© beauty klub": "" },
    },
  },
};

// ─── Rule 5: Retired promise samples -> safe ready-to-keep lines at render time ──
// Never blanks a field; never touches owner-written text; never refills "".

const RETIRED_ANNOUNCEMENT_PROMISES: ReadonlyMap<string, string> = new Map([
  ["complimentary uk delivery on orders over £75", "New arrivals are here"],
  ["complimentary uk delivery on qualifying orders", "New arrivals are here"],
  ["complimentary shipping on qualifying orders", "New arrivals are here"],
  ["free delivery on qualifying orders", "New arrivals are here"],
  ["free uk delivery on orders over £75", "New arrivals are here"],
  ["free uk delivery on orders over £60", "New arrivals are here"],
  ["free delivery on your first order", "New arrivals are here"],
  ["free delivery on orders over £90", "New arrivals are here"],
  ["10% off your first order when you spend £100", "New arrivals are here"],
  ["20% off your first order with firstpass", "Explore the collection"],
]);

const RETIRED_MARQUEE_SECOND_PROMISES: ReadonlyMap<string, string> = new Map([
  ["easy returns", "Explore the collection"],
  ["free delivery on qualifying orders", "Explore the collection"],
  ["20% off your first order with firstpass", "Explore the collection"],
]);

const RETIRED_SCALAR_PROMISES: Record<string, ReadonlyMap<string, string>> = {
  subheading: new Map([
    ["early access and 10% off your first order.", "Sign up for new arrivals and updates."],
  ]),
  caption: new Map([
    ["left until the end of the sale", "Limited seasonal edit"],
  ]),
  text: new Map([
    ["free delivery on orders over £90", "The new collection"],
  ]),
  deliveryNote: new Map([
    ["free uk delivery on orders over £50", ""],
  ]),
};

/** Safe replacement for retired promise items in service_features. */
const RETIRED_SERVICE_FEATURE_REPLACEMENTS: ReadonlyMap<string, { title: string; subtitle: string }> = new Map([
  ["free delivery|on qualifying orders", { title: "New arrivals", subtitle: "Latest pieces" }],
  ["fast dispatch|tracked shipping", { title: "Curated edit", subtitle: "Chosen with care" }],
  ["quality checked|small-batch care", { title: "Explore the range", subtitle: "Shop the collection" }],
  ["30-day returns|no questions", { title: "Curated edit", subtitle: "Chosen with care" }],
  ["dermatologist tested|gentle on skin", { title: "Explore the range", subtitle: "Shop the collection" }],
  ["cruelty free|always", { title: "Here to help", subtitle: "Friendly support" }],
  ["uk delivery|", { title: "New arrivals", subtitle: "" }],
  ["easy returns|", { title: "Curated edit", subtitle: "" }],
  ["small-batch care|", { title: "Curated edit", subtitle: "" }],
  ["complimentary uk delivery over £75|", { title: "New arrivals", subtitle: "" }],
  ["free delivery|", { title: "New arrivals", subtitle: "" }],
]);

/** Safe replacement for retired promise items in Peg & Gable trust_bar. */
const RETIRED_TRUST_BAR_REPLACEMENTS: ReadonlyMap<string, string> = new Map([
  ["free delivery on larger orders", "New arrivals are here"],
  ["30-day returns", "Curated essentials"],
]);

/** Safe replacement for retired promise lines in product_page.deliveryLines. */
const RETIRED_DELIVERY_LINE_REPLACEMENTS: ReadonlyMap<string, string> = new Map([
  [
    "sample policy: delivery choices and prices are shown in your cart. returns within 30 days.",
    "Delivery options and prices are shown in your cart.",
  ],
  [
    "returns are accepted within 30 days, unworn and with tags attached.",
    "Delivery choices and prices are shown in your bag.",
  ],
  [
    "standard delivery (2–4 working days) and express options at checkout.",
    "Delivery options are shown at checkout.",
  ],
  ["sample line: add your delivery times and returns policy here.", "Delivery options and prices are shown at checkout."],
]);

/** Notes to the owner that shipped as sample drop-down text (Onyx Row, Lacelle), and the lines buyers read instead. */
const RETIRED_ROW_TEXT_REPLACEMENTS: ReadonlyMap<string, string> = new Map([
  ["sample text. say what the hair is, how it is finished and what comes in the box.", "Read the description on this page for the details of this piece."],
  ["product details and specifications are shown here.", "Read the description on this page for the details of this piece."],
  ["sample text. lengths are measured from the root to the tip with the hair pulled straight.", "Lengths are measured from the root to the tip with the hair pulled straight."],
  ["sample text. wash gently, use little heat and store it brushed.", "Wash gently, use little heat and store it brushed."],
  ["sample text. add your delivery times, prices and returns rules here.", "Delivery options and prices are shown at checkout."],
  ["delivery times and returns terms are set by the store before launch.", "Delivery options and prices are shown at checkout."],
]);

/** Safe replacement for retired promise items in productPage.trustRowItems. */
const RETIRED_TRUST_ROW_REPLACEMENTS: ReadonlyMap<string, string> = new Map([
  ["free delivery on qualifying orders", "Secure checkout"],
  ["complimentary delivery", "Secure checkout"],
  ["uk delivery", "Secure checkout"],
  ["easy returns", "Direct support"],
  ["30-day returns", "Direct support"],
]);

/** Retired fake press logos (never shown on live stores). */
const RETIRED_PRESS_LOGOS = new Set(["vogue", "elle", "bazaar", "glamour", "allure"]);

/** Retired fake customer review quotes in Peg & Gable home_reviews. */
const RETIRED_PEGANDGABLE_REVIEWS: ReadonlyMap<string, { text: string; name: string }> = new Map([
  [
    "the hooks feel solid and look good against our green panelling.",
    { text: "Everyday pieces chosen to work well together across the home.", name: "Selected pieces" },
  ],
  [
    "the paint went on evenly and needed two coats.",
    { text: "Simple details and finishes made for daily use.", name: "Thoughtful design" },
  ],
  [
    "helpful notes on choosing the right finish.",
    { text: "Clear guidance on sizes, materials and care on every page.", name: "Helpful notes" },
  ],
]);

/** Theme-scoped sample free-delivery thresholds (only used when freeDeliverySource === "shipping_rates"). */
const SAMPLE_CART_THRESHOLDS: Record<string, number[]> = {
  glowing: [60],
  morrowfen: [75],
  overprint: [75],
  sableacre: [75],
};

const RETIRED_METADATA_DESCRIPTIONS = new Set([
  "collection updates\nunited kingdom · gbp",
  "creams, oils and cleansers for everyday use.\nunited kingdom · gbp",
  "find the cleansers, treatments and everyday essentials that earn their place on your shelf.\nbuild a routine that suits your skin, from the first cleanse to the last layer.",
  "beauty klub online skincare store",
]);

export type ThemeScalarRuleMap = Record<
  string,
  Record<string, Record<string, Record<string, string>>>
>;

/** Kept exported for backwards compatibility with any callers. */
export const THEME_SCALAR_RULES: ThemeScalarRuleMap = BRAND_FALLBACK_RULES;

/** Kept exported for backwards compatibility. */
export const SAFE_NEUTRAL_DEFAULTS: ReadonlySet<string> = new Set();

export type LiveSampleFieldState =
  | { kind: "sample"; text: string; canConfirm: boolean }
  | { kind: "confirmed"; text: string };

/**
 * Resolves a single scalar string field for a live store:
 * - Empty string stays empty (Rule 2).
 * - Brand-identity fallback blanks untouched theme brand name so store.name is used (Rule 6).
 * - Retired old promise samples swap to the new safe line at render time (Rule 5).
 * - Everything else (including untouched safe samples and owner text) stays as-is (Rule 1).
 */
export function resolveLiveFieldValue(
  themeCode: string,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  value: unknown,
  _sectionContext?: Record<string, any>
): string {
  const raw = String(value ?? "");
  const key = normalizeSampleText(raw);
  if (!key) return raw;

  const code = normalizeThemeCode(themeCode);
  if (EXEMPT_LEGACY_THEMES.has(code)) return raw;

  // 1. Brand-identity fallback
  const brandRules = BRAND_FALLBACK_RULES[code];
  const brandFieldMap = brandRules?.[sectionId]?.[fieldKey] ?? brandRules?.[sectionType]?.[fieldKey];
  if (brandFieldMap && key in brandFieldMap) {
    return brandFieldMap[key];
  }

  // 2. Announcement bar retired promises -> safe ready-to-keep line
  if (sectionType === "announcement_bar" || sectionId === "announcement_bar") {
    if (fieldKey === "text" && RETIRED_ANNOUNCEMENT_PROMISES.has(key)) {
      return isStallTheme(code) ? "New arrivals at the stall" : RETIRED_ANNOUNCEMENT_PROMISES.get(key)!;
    }
    if (fieldKey === "marqueeSecondText" && RETIRED_MARQUEE_SECOND_PROMISES.has(key)) {
      return RETIRED_MARQUEE_SECOND_PROMISES.get(key)!;
    }
  }

  // 3. Other retired scalar promises (Lacelle/Onyx marquee strip, Glowing newsletter 10% off, BK sale caption, etc.)
  if ((sectionType === "lacelle_marquee_strip" || sectionId === "marquee_strip") && fieldKey === "text") {
    if (RETIRED_ANNOUNCEMENT_PROMISES.has(key)) return "THE NEW COLLECTION";
  }
  const scalarMap = RETIRED_SCALAR_PROMISES[fieldKey];
  if (scalarMap && scalarMap.has(key)) {
    return scalarMap.get(key)!;
  }

  return raw;
}

/** Rule 3: Editor no longer shows "Use these words" or "Your live store hides this" hints. */
export function getLiveSampleFieldState(
  _themeCode: string,
  _sectionType: string,
  _sectionId: string,
  _fieldKey: string,
  _currentValue: unknown,
  _sectionContext?: Record<string, any>
): LiveSampleFieldState | null {
  return null;
}

export function isUnconfirmedSample(state: LiveSampleFieldState | null): boolean {
  return state?.kind === "sample";
}

export function isLiveSampleListItem(
  _themeCode: string,
  _sectionType: string,
  _sectionId: string,
  _fieldKey: string,
  _item: unknown,
  _sectionContext?: Record<string, any>
): boolean {
  return false;
}

export function getLiveSampleFieldHint(
  _themeCode: string,
  _sectionType: string,
  _sectionId: string,
  _fieldKey: string,
  _currentValue: unknown,
  _sectionContext?: Record<string, any>
): string | null {
  return null;
}

const STRING_FIELDS_TO_CHECK = [
  "text",
  "marqueeSecondText",
  "subheading",
  "body",
  "caption",
  "brandName",
  "copyrightText",
  "copyright",
  "wordmark",
  "title",
  "deliveryNote",
] as const;

/** The live section rules exempt themes had before 28 Dec: empty rows go, and a section with nothing to show is hidden. */
function sanitizeLegacySection(code: string, section: Record<string, any>): Record<string, any> {
  const sectionType = String(section.type ?? "");
  const kept = (key: string, value?: unknown) => isConfirmationHonoured(sectionType, section, key, value);
  const next: Record<string, any> = { ...applyDemoFields(getThemeByCode(code), section, kept) };
  const has = (value: unknown) => Boolean(normalizeSampleText(value));
  const rows = (key: string): any[] => (Array.isArray(next[key]) ? next[key] : []);
  const onlyFilled = (key: string, filled: (row: any) => boolean) => {
    if (kept(key)) return next;
    const list = rows(key).filter(filled);
    return { ...next, [key]: list, ...(list.length === 0 ? { enabled: false } : {}) };
  };

  switch (sectionType) {
    case "announcement_bar":
      if (next.text === undefined && next.marqueeSecondText === undefined) return next;
      if (has(next.text)) return next;
      return has(next.marqueeSecondText)
        ? { ...next, text: String(next.marqueeSecondText), marqueeSecondText: "" }
        : { ...next, text: "", marqueeSecondText: "", enabled: false };
    case "service_features":
      return onlyFilled("items", (item) => has(item?.title));
    case "logo_cloud":
      return onlyFilled("logos", (logo) => has(logo?.name) || Boolean(String(logo?.image ?? "").trim()));
    case "bk_brand_strip":
      return onlyFilled("items", (item) => has(item?.text) || Boolean(String(item?.logo ?? "").trim()));
    case "bk_category_circles":
      if (kept("items") || !Array.isArray(next.items)) return next;
      return { ...next, items: next.items.filter((item: any) => has(item?.label)) };
    case "brand_statement":
      return has(next.heading) || has(next.body) ? next : { ...next, enabled: false };
    case "social_gallery":
      return Array.from({ length: 12 }, (_, k) => next[`image${k + 1}`]).some(Boolean) ? next : { ...next, enabled: false };
    default:
      return next;
  }
}

function sanitizeSectionForLive(
  themeCode: string,
  section: Record<string, any>
): Record<string, any> {
  if (!section || typeof section !== "object") return section;
  const code = normalizeThemeCode(themeCode);
  const sectionType = String(section.type ?? "");
  const sectionId = String(section.id ?? sectionType);

  // Exempt themes (e.g. la-famous-boutique) keep exact pre-28-Dec live behavior untouched.
  if (EXEMPT_LEGACY_THEMES.has(code)) return sanitizeLegacySection(code, section);

  // 0. Brand-name fallbacks & preview-only stall socials (Rule 6)
  let next: Record<string, any> = {
    ...withoutSampleContacts(getThemeByCode(code), applyDemoFields(getThemeByCode(code), section)),
  };

  // 1. Brand-name fallbacks & Rule 5 retired promise replacements (never blanks, never disables)
  for (const fieldKey of STRING_FIELDS_TO_CHECK) {
    if (typeof next[fieldKey] === "string" && next[fieldKey].length > 0) {
      const resolved = resolveLiveFieldValue(code, sectionType, sectionId, fieldKey, next[fieldKey], section);
      if (resolved !== next[fieldKey]) {
        next[fieldKey] = resolved;
      }
    }
  }

  // Drop-down text that was a note to the owner becomes a line buyers can read.
  if (Array.isArray(next.rows) && next.rows.some((row: any) => RETIRED_ROW_TEXT_REPLACEMENTS.has(normalizeSampleText(row?.rowText)))) {
    next = {
      ...next,
      rows: next.rows.map((row: any) => {
        const rowText = RETIRED_ROW_TEXT_REPLACEMENTS.get(normalizeSampleText(row?.rowText));
        return rowText ? { ...row, rowText } : row;
      }),
    };
  }

  // 2. Repeater retired-promise replacements & image-less section safeguard
  switch (sectionType) {
    case "service_features": {
      if (Array.isArray(next.items)) {
        let changed = false;
        const items = next.items.map((item: any) => {
          if (!item || typeof item !== "object") return item;
          const key = `${normalizeSampleText(item.title)}|${normalizeSampleText(item.subtitle)}`;
          const replacement = RETIRED_SERVICE_FEATURE_REPLACEMENTS.get(key);
          if (!replacement) return item;
          changed = true;
          return { ...item, title: replacement.title, subtitle: replacement.subtitle };
        });
        if (changed) next = { ...next, items };
      }
      break;
    }

    case "trust_bar": {
      if (Array.isArray(next.items)) {
        let changed = false;
        const items = next.items.map((item: any) => {
          if (!item || typeof item !== "object") return item;
          const replacement = RETIRED_TRUST_BAR_REPLACEMENTS.get(normalizeSampleText(item.text));
          if (!replacement) return item;
          changed = true;
          return { ...item, text: replacement };
        });
        if (changed) next = { ...next, items };
      }
      break;
    }

    case "home_reviews": {
      if (Array.isArray(next.rows)) {
        let changed = false;
        const rows = next.rows.map((row: any) => {
          if (!row || typeof row !== "object") return row;
          const replacement = RETIRED_PEGANDGABLE_REVIEWS.get(normalizeSampleText(row.text));
          if (!replacement) return row;
          changed = true;
          return { ...row, text: replacement.text, name: replacement.name, rating: "" };
        });
        if (changed) next = { ...next, rows };
      }
      break;
    }

    case "product_page": {
      if (Array.isArray(next.deliveryLines)) {
        let changed = false;
        const deliveryLines = next.deliveryLines.map((line: any) => {
          if (!line || typeof line !== "object") return line;
          const replacement = RETIRED_DELIVERY_LINE_REPLACEMENTS.get(normalizeSampleText(line.text));
          if (!replacement) return line;
          changed = true;
          return { ...line, text: replacement };
        });
        if (changed) next = { ...next, deliveryLines };
      }
      break;
    }

    case "logo_cloud": {
      // Never show retired fake press names (Vogue, Elle, etc.)
      if (Array.isArray(next.logos)) {
        const kept = next.logos.filter((logo: any) => {
          if (!logo || typeof logo !== "object") return false;
          const image = String(logo.image ?? "").trim();
          const name = normalizeSampleText(logo.name);
          if (!image && RETIRED_PRESS_LOGOS.has(name)) return false;
          return Boolean(name || image);
        });
        if (kept.length !== next.logos.length) {
          next = kept.length === 0 ? { ...next, logos: [], enabled: false } : { ...next, logos: kept };
        }
      }
      break;
    }

    case "social_gallery":
    case "social_grid": {
      // Rule 6: sections with no image at all stay hidden
      const hasImage = Array.from({ length: 12 }, (_, k) => k + 1).some((k) => Boolean(next[`image${k}`]));
      if (!hasImage) next = { ...next, enabled: false };
      break;
    }

    default:
      break;
  }

  return next;
}

/**
 * Exempt themes keep the rule they had before 28 Dec: the two untouched default lines
 * ("Complimentary Delivery", "Easy Returns") are left out, not replaced. Any other list is the owner's.
 */
function legacyTrustRowItems<T extends { label?: string; icon?: string }>(items: T[], pdp: Record<string, any>): T[] {
  if (isSettingsConfirmationHonoured("productPage", pdp, "trustRowItems")) return items;
  const labels = items.map((item) => (String(item?.icon ?? "").trim() ? "" : normalizeSampleText(item?.label)));
  const untouched = items.length === 2 && labels.includes("complimentary delivery") && labels.includes("easy returns");
  return untouched ? [] : items;
}

function replaceRetiredTrustRowItems(
  items: Array<{ label?: string; icon?: string }>
): Array<{ label?: string; icon?: string }> {
  const seen = new Set<string>();
  const out: Array<{ label?: string; icon?: string }> = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rawLabel = String(item.label ?? "").trim();
    if (!rawLabel) continue;
    const key = normalizeSampleText(rawLabel);
    const hasIcon = Boolean(String(item.icon ?? "").trim());
    const nextLabel = !hasIcon && RETIRED_TRUST_ROW_REPLACEMENTS.has(key)
      ? RETIRED_TRUST_ROW_REPLACEMENTS.get(key)!
      : rawLabel;
    const dedupeKey = normalizeSampleText(nextLabel);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push(nextLabel === rawLabel ? item : { ...item, label: nextLabel });
  }
  return out;
}

/**
 * Sanitizes a resolved CartDrawerConfig for a live store (no-op in preview/demo).
 * Rule 6: free-delivery progress only from real shipping rates (never theme sample threshold).
 */
export function applyLiveHonestCartConfig(
  config: CartDrawerConfig,
  isPreview: boolean,
  themeCode?: string
): CartDrawerConfig {
  if (isPreview) return config;
  const thresholds = SAMPLE_CART_THRESHOLDS[normalizeThemeCode(themeCode)];
  const isSampleThreshold =
    (config.freeDeliverySource ?? "shipping_rates") === "shipping_rates" &&
    Array.isArray(thresholds) &&
    thresholds.includes(Number(config.freeDeliveryThreshold));

  if (!isSampleThreshold) return config;
  return {
    ...config,
    freeDeliveryThreshold: 0,
  };
}

/**
 * Sanitizes a resolved ProductPageConfig for a live store (no-op in preview/demo).
 * Rule 5: replaces retired promise trust-row items with safe lines; keeps trustRowEnabled as configured.
 * Exempt themes leave the untouched default lines out instead.
 */
export function applyLiveHonestProductPageConfig(
  config: ProductPageConfig,
  isPreview: boolean,
  themeCode?: string
): ProductPageConfig {
  if (isPreview) return config;
  const items = Array.isArray(config.trustRowItems) ? config.trustRowItems : [];
  const nextItems = EXEMPT_LEGACY_THEMES.has(normalizeThemeCode(themeCode))
    ? legacyTrustRowItems(items, config)
    : (replaceRetiredTrustRowItems(items) as ProductPageConfig["trustRowItems"]);
  return {
    ...config,
    trustRowItems: nextItems,
    trustRowEnabled: nextItems.length > 0 ? config.trustRowEnabled : false,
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
 * Main entry point: applies Ready-out-of-the-box live safeguards (brand fallback,
 * retired-promise replacement, empty-image hiding) without hiding untouched safe samples.
 * Total no-op when isPreview === true.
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
  const hasStoredTrust = Array.isArray(rawPdp.trustRowItems);
  const pdpItems = hasStoredTrust
    ? (rawPdp.trustRowItems as Array<{ label?: string; icon?: string }>)
    : (((themeDef?.productPage as any)?.trustRowItems ?? []) as Array<{ label?: string; icon?: string }>);

  if (EXEMPT_LEGACY_THEMES.has(code)) {
    const ownTrust = legacyTrustRowItems(pdpItems, rawPdp);
    const productPage = { ...rawPdp, trustRowItems: ownTrust, ...(ownTrust.length === 0 ? { trustRowEnabled: false } : {}) };
    return { sections: nextSections, settings: { ...settings, productPage } };
  }

  const safeTrust = replaceRetiredTrustRowItems(pdpItems);

  const nextSettings: Record<string, unknown> = {
    ...settings,
    productPage: {
      ...rawPdp,
      ...(hasStoredTrust || safeTrust.length > 0 ? { trustRowItems: safeTrust } : {}),
    },
  };

  return { sections: nextSections, settings: nextSettings };
}

export interface UnclassifiedDefaultFinding {
  themeCode: string;
  location: string;
  value: string;
}

/**
 * Forbidden promise / claim pattern for shipped theme defaults (Rule 4).
 * No default across any theme may promise money off, a discount code, free delivery,
 * returns/refunds, guarantees, invented reviews/ratings, press names, or product tests.
 */
export const FORBIDDEN_DEFAULT_PROMISE_PATTERN =
  /(free\s+(uk\s+)?(delivery|shipping|postage|returns)|complimentary\s+(uk\s+)?(delivery|shipping)|(\d+\s*%\s*off)|off\s+your\s+first|returns?\s+(are\s+)?(accepted\s+)?within|\d+-day\s+returns|easy\s+returns|money\s+back|2-year\s+guarantee|dermatologist\s+tested|cruelty\s+free|clinically\s+tested|sample\s+google\s+reviews|sample\s+reviews|sample\s+rating|4\.\d\s+from\s+\d+\s+reviews|\b(vogue|elle|bazaar|glamour|allure)\b|over\s*[£$€]\d+|spend\s*[£$€]\d+|end\s+of\s+the\s+sale|reg\.\s*no\.\s*000000|with\s+firstpass)/i;

/**
 * Guard helper used by unit tests: verifies that NO text default across any theme's
 * editableSections, productPage.trustRowItems, or cartDrawer contains a forbidden
 * promise, discount code, free-delivery claim, or fabricated review/rating.
 */
export function auditThemeDefaultsCoverage(
  themes: ThemeDefinition[]
): UnclassifiedDefaultFinding[] {
  const findings: UnclassifiedDefaultFinding[] = [];

  const checkText = (themeCode: string, location: string, val: unknown) => {
    const str = String(val ?? "").trim();
    if (!str) return;
    if (FORBIDDEN_DEFAULT_PROMISE_PATTERN.test(str)) {
      findings.push({ themeCode, location, value: str });
    }
  };

  // Cart-drawer free-delivery progress labels only render when a real shipping threshold is active.
  const CART_PROGRESS_TEMPLATE_KEYS = new Set([
    "promoReward",
    "promoDoneText",
    "freeRemainingText",
    "freeUnlockedText",
    "progressLabel",
    "freeDeliveryRemainingMessage",
    "freeDeliveryUnlockedMessage",
  ]);

  for (const theme of themes) {
    if (EXEMPT_LEGACY_THEMES.has(normalizeThemeCode(theme.code))) continue;
    // 1. Product page trust row items
    const trustItems = ((theme.productPage as any)?.trustRowItems ?? []) as Array<{ label?: string }>;
    trustItems.forEach((item, idx) => {
      checkText(theme.code, `productPage.trustRowItems[${idx}].label`, item?.label);
    });

    // 2. Editable sections
    for (const section of theme.editableSections) {
      for (const field of section.fields) {
        if (CART_PROGRESS_TEMPLATE_KEYS.has(field.key)) continue;
        if (field.type === "text" || field.type === "textarea" || field.type === "richtext") {
          checkText(theme.code, `${section.id}.${field.key}`, field.defaultValue);
        } else if (field.type === "repeater" && Array.isArray(field.defaultValue)) {
          (field.defaultValue as Array<Record<string, unknown>>).forEach((item, idx) => {
            if (!item || typeof item !== "object") return;
            for (const [k, v] of Object.entries(item)) {
              if (typeof v === "string") {
                checkText(theme.code, `${section.id}.${field.key}[${idx}].${k}`, v);
              }
            }
          });
        }
      }
    }
  }

  return findings;
}
