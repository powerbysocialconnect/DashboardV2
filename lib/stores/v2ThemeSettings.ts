import type { ThemeSettings } from "@/types/database";
import { mapTokensToLegacyThemeSettings } from "@/components/themes/shared/tokens";

const SECTION_META_KEYS = new Set(["enabled", "id", "type", "variant"]);
const PRODUCT_PAGE_SECTION_KEYS = ["product_page", "productPage"] as const;
const CART_DRAWER_SECTION_KEYS = ["cart_drawer", "cartDrawer"] as const;

function asPlainRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function stripSectionMeta(
  section: Record<string, unknown> | null
): Record<string, unknown> {
  if (!section) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(section)) {
    if (SECTION_META_KEYS.has(key) || value === undefined) continue;
    out[key] = value;
  }
  return out;
}

function pickSection(
  sections: Record<string, Record<string, unknown>> | null | undefined,
  keys: readonly string[]
): Record<string, unknown> | null {
  if (!sections) return null;
  for (const key of keys) {
    const rec = asPlainRecord(sections[key]);
    if (rec) return rec;
  }
  return null;
}

function mergeProductPageLayers(
  ...layers: Array<Record<string, unknown> | null | undefined>
): Record<string, unknown> | undefined {
  const merged: Record<string, unknown> = {};
  const mergedLabels: Record<string, unknown> = {};

  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined) continue;
      if (key === "infoBlockLabels") {
        const labels = asPlainRecord(value);
        if (labels) {
          for (const [lk, lv] of Object.entries(labels)) {
            if (lv !== undefined) mergedLabels[lk] = lv;
          }
        }
        continue;
      }
      merged[key] = value;
    }
  }

  if (Object.keys(mergedLabels).length > 0) {
    merged.infoBlockLabels = mergedLabels;
  }

  return Object.keys(merged).length > 0 ? merged : undefined;
}

function mergeRecordLayers(
  ...layers: Array<Record<string, unknown> | null | undefined>
): Record<string, unknown> | undefined {
  const merged: Record<string, unknown> = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined) continue;
      merged[key] = value;
    }
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

export interface V2StorefrontOverrides {
  productPage?: Record<string, unknown>;
  cartDrawer?: Record<string, unknown>;
  reviewsEnabled?: boolean;
}

/**
 * Extracts storefront-level settings (productPage, cartDrawer, reviewsEnabled)
 * from v2 theme_settings so they reach ThemeFrame, CartDrawer, and ProductDetailView.
 *
 * Precedence (later wins):
 *  1. Resolved schema section defaults (if the theme declares a product_page / cart_drawer section)
 *  2. Top-level theme_settings.productPage / theme_settings.cartDrawer (and legacy .cart)
 *  3. Explicitly stored section overrides from theme_settings.sections[product_page|cart_drawer]
 */
export function extractV2StorefrontOverrides(opts: {
  rawThemeSettings?: Record<string, unknown> | null;
  resolvedSections?: Record<string, Record<string, unknown>> | null;
  storedSections?: Record<string, Record<string, unknown>> | null;
}): V2StorefrontOverrides {
  const raw = asPlainRecord(opts.rawThemeSettings) ?? {};
  const rawSections =
    opts.storedSections ??
    (asPlainRecord(raw.sections) as Record<string, Record<string, unknown>> | null);

  const productPage = mergeProductPageLayers(
    stripSectionMeta(pickSection(opts.resolvedSections, PRODUCT_PAGE_SECTION_KEYS)),
    asPlainRecord(raw.productPage),
    stripSectionMeta(pickSection(rawSections, PRODUCT_PAGE_SECTION_KEYS))
  );

  const cartDrawer = mergeRecordLayers(
    stripSectionMeta(pickSection(opts.resolvedSections, CART_DRAWER_SECTION_KEYS)),
    asPlainRecord(raw.cart),
    asPlainRecord(raw.cartDrawer),
    stripSectionMeta(pickSection(rawSections, CART_DRAWER_SECTION_KEYS))
  );

  const out: V2StorefrontOverrides = {};
  if (productPage) out.productPage = productPage;
  if (cartDrawer) out.cartDrawer = cartDrawer;
  if (typeof raw.reviewsEnabled === "boolean") {
    out.reviewsEnabled = raw.reviewsEnabled;
  }
  return out;
}

export function buildV2EffectiveThemeSettings(opts: {
  fallbackSettings: ThemeSettings;
  resolvedTokens: Record<string, unknown>;
  resolvedSections?: Record<string, Record<string, unknown>> | null;
  storedSections?: Record<string, Record<string, unknown>> | null;
  rawThemeSettings?: Record<string, unknown> | null;
  showPlatformBadge: boolean;
  checkoutPageActive?: boolean;
}): ThemeSettings & V2StorefrontOverrides & { showPlatformBadge?: boolean; checkoutPageActive?: boolean } {
  const overrides = extractV2StorefrontOverrides({
    rawThemeSettings: opts.rawThemeSettings,
    resolvedSections: opts.resolvedSections,
    storedSections: opts.storedSections,
  });

  return {
    ...opts.fallbackSettings,
    ...mapTokensToLegacyThemeSettings(opts.resolvedTokens),
    ...overrides,
    showPlatformBadge: opts.showPlatformBadge,
    checkoutPageActive: opts.checkoutPageActive === true,
  };
}
