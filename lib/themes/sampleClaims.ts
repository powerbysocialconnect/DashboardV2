/**
 * Sample-words confirmation rules shared by the live filter, validation,
 * reload-merge and the Theme Editor. No registry import (safe to use anywhere).
 */
export const CONFIRMED_SAMPLES_KEY = "_confirmedSamples";

export function getConfirmedSamples(obj: unknown): string[] {
  if (!obj || typeof obj !== "object") return [];
  const raw = (obj as Record<string, unknown>)[CONFIRMED_SAMPLES_KEY];
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

export function isFieldConfirmed(obj: unknown, fieldKey: string): boolean {
  return getConfirmedSamples(obj).includes(fieldKey);
}

// ─── Claim fields: never confirmable via "Use these words" ───────────────────
// Anything that makes a promise or names someone else must be typed by the owner:
// announcement/offer lines, delivery & returns promises, free delivery thresholds and
// messages, countdown/sale wording, selling points & service items, press logos,
// brand names, trust row items, reviews & customer quotes, product claims.
// A saved `_confirmedSamples` entry for one of these is ignored by the live filter
// and stripped by validation.

export const CLAIM_HINT = "Sample words. Your live store hides this until you write your own.";
export const CONFIRMED_HINT = "Your live store will show these words after you publish.";

export const CLAIM_FIELDS_BY_SECTION_TYPE: Readonly<Record<string, ReadonlySet<string>>> = {
  announcement_bar: new Set(["text", "marqueeSecondText", "title"]),
  service_features: new Set(["items"]),
  logo_cloud: new Set(["logos"]),
  bk_brand_strip: new Set(["items"]),
  testimonials: new Set(["items"]),
  newsletter: new Set(["quote", "quoteCaption"]),
  bk_countdown_banners: new Set(["caption", "items"]),
  bk_product_accordions: new Set(["items"]),
  bk_product_main: new Set(["brandLine", "sizeChip", "sizeLineValue"]),
  bk_cart_drawer: new Set(["promoReward", "promoTemplate", "promoDoneText", "deliveryNote", "note"]),
  bk_hero_wordmark: new Set(["text"]),
  bk_wordmark_divider: new Set(["text"]),
  header: new Set(["logoText", "wordmarkText", "monogramFirst", "monogramSecond", "tagline", "menuPanels"]),
  // Shop kit: sample offers, collections and measurements.
  split_hero: new Set(["panels"]),
  product_slider: new Set(["eyebrow"]),
  collection_grid: new Set(["tiles"]),
  size_guide: new Set(["rows", "fitNotes"]),
  product_specs: new Set(["rows"]),
  // Peg & Gable: the promise strip, its own quote block and the delivery and returns lines.
  trust_bar: new Set(["items"]),
  home_reviews: new Set(["rows"]),
  product_page: new Set(["deliveryLines"]),
  footer: new Set(["brandName", "copyrightText", "wordmarkText", "appText", "cityOptions"]),
  // Body copy that names a specific sample product ("Start with the Field Day Jacket.")
  promotional_banner: new Set(["description"]),
  image_text: new Set(["body"]),
};

/** Settings-level paths (cart drawer, product page) that are claims. */
export const CLAIM_CART_FIELDS: ReadonlySet<string> = new Set([
  "freeDeliveryUnlockedMessage",
  "freeDeliveryRemainingMessage",
  "freeDeliveryThreshold",
  "deliveryNoteText",
]);
export const CLAIM_PRODUCT_PAGE_FIELDS: ReadonlySet<string> = new Set(["trustRowItems"]);

// Wording that promises delivery, returns, money off, a sale, a test or a rating,
// wherever it appears (e.g. a newsletter subheading offering "10% off").
const CLAIM_TEXT_PATTERN =
  /(deliver|shipping|dispatch|\breturns?\b|refund|\d\s?%|\boff your\b|discount|\bsale\b|\bfree\b|complimentary|[£$€]|tested|cruelty|certified|small-batch|ingredients|guarantee|award|\breviews?\b|\brated\b|\bcapsule\b|\bclub\b|\bvol\.\s?\d|human hair|\blinen\b|\bserum\b|\bmatte\b|high-rise|\blasting\b)/i;
// capsule / club / vol. N: names a collection or programme the shop may not have.
// human hair, linen, serum, matte, high-rise, lasting: describe a product's material
// or finish that the owner has not described.

/**
 * True when (sectionType, fieldKey) is a claim field, or when its current text
 * reads as a claim. Claims can never be kept via "Use these words".
 */
export function isClaimSampleField(sectionType: string, fieldKey: string, value?: unknown): boolean {
  if (CLAIM_FIELDS_BY_SECTION_TYPE[sectionType]?.has(fieldKey)) return true;
  return typeof value === "string" && CLAIM_TEXT_PATTERN.test(value);
}

/** A saved confirmation counts only when the field is not a claim. */
export function isConfirmationHonoured(
  sectionType: string,
  section: unknown,
  fieldKey: string,
  value: unknown = section && typeof section === "object"
    ? (section as Record<string, unknown>)[fieldKey]
    : undefined
): boolean {
  if (!isFieldConfirmed(section, fieldKey)) return false;
  return !isClaimSampleField(sectionType, fieldKey, value);
}

/**
 * Keeps only confirmations that name a real field and are not claims.
 * Used by validation, stored-config sanitising and merge-on-reload.
 */
export function sanitizeConfirmedSamples(
  sectionType: string,
  raw: unknown,
  sectionValues: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>
): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter(
        (k): k is string =>
          typeof k === "string" &&
          k !== "enabled" &&
          allowedKeys.has(k) &&
          !isClaimSampleField(sectionType, k, sectionValues[k])
      )
    )
  );
}

function sameFieldValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Applies an editor edit to a section. When the owner changes the words of a field
 * they had confirmed, the saved confirmation for that field is dropped.
 */
export function applySectionFieldEdit(
  section: Record<string, unknown> | undefined,
  key: string,
  value: unknown
): Record<string, unknown> {
  const prev = section ?? {};
  const next: Record<string, unknown> = { ...prev, [key]: value };
  if (key === CONFIRMED_SAMPLES_KEY) {
    if (Array.isArray(value) && value.length === 0) delete next[CONFIRMED_SAMPLES_KEY];
    return next;
  }
  const confirmed = getConfirmedSamples(prev);
  if (confirmed.includes(key) && !sameFieldValue(prev[key], value)) {
    const rest = confirmed.filter((k) => k !== key);
    if (rest.length > 0) next[CONFIRMED_SAMPLES_KEY] = rest;
    else delete next[CONFIRMED_SAMPLES_KEY];
  }
  return next;
}

/** Adds (confirm) or removes (undo) a field from `_confirmedSamples`. */
export function toggleConfirmedSample(
  section: Record<string, unknown> | undefined,
  fieldKey: string,
  confirm: boolean
): string[] {
  const existing = getConfirmedSamples(section);
  if (confirm) return existing.includes(fieldKey) ? existing : [...existing, fieldKey];
  return existing.filter((k) => k !== fieldKey);
}

/** Cart drawer / product page confirmations: claim paths are always ignored. */
export function isSettingsConfirmationHonoured(
  scope: "cartDrawer" | "productPage",
  config: unknown,
  fieldKey: string
): boolean {
  if (!isFieldConfirmed(config, fieldKey)) return false;
  const claims = scope === "cartDrawer" ? CLAIM_CART_FIELDS : CLAIM_PRODUCT_PAGE_FIELDS;
  if (claims.has(fieldKey)) return false;
  const value =
    config && typeof config === "object" ? (config as Record<string, unknown>)[fieldKey] : undefined;
  return !(typeof value === "string" && CLAIM_TEXT_PATTERN.test(value));
}

