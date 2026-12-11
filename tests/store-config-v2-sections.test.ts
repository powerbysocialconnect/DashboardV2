import test from "node:test";
import assert from "node:assert/strict";
import { getAllThemes, getThemeByCode } from "../lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "../lib/themes/resolveThemeConfig";
import {
  resolveCartDrawerConfig,
  resolveProductPageConfig,
  resolveReviewsEnabled,
} from "../lib/themes/storefrontConfig";
import {
  buildV2EffectiveThemeSettings,
  extractV2StorefrontOverrides,
} from "../lib/stores/v2ThemeSettings";
import type { ThemeSettings } from "../types/database";

const FALLBACK_SETTINGS: ThemeSettings = {
  primaryColor: "#000000",
  accentColor: "#000000",
  backgroundColor: "#FFFFFF",
  headingFont: "Inter",
  bodyFont: "Inter",
  buttonStyle: "square",
  logoAlignment: "center",
};

test("v2 top-level productPage, cartDrawer, and reviewsEnabled reach storefront resolvers", () => {
  const glowing = getThemeByCode("glowing");
  assert.ok(glowing, "glowing theme should be registered");

  const rawThemeSettings = {
    themeCode: "glowing",
    version: glowing.version,
    tokens: { background: "#FAF7F2" },
    sections: {},
    productPage: {
      addToCartLabel: "Add to ritual",
      showBreadcrumbs: true,
      infoBlockLabels: {
        materials: "Botanical ingredients",
      },
    },
    cartDrawer: {
      title: "Boutique Bag",
      upsellHeading: "Pair it with",
      deliveryNoteText: "Tracked courier delivery.",
    },
    reviewsEnabled: true,
  };

  const resolved = mergeThemeConfigWithDefaults(glowing, {
    tokens: rawThemeSettings.tokens,
    sections: rawThemeSettings.sections,
  });

  const effectiveSettings = buildV2EffectiveThemeSettings({
    fallbackSettings: FALLBACK_SETTINGS,
    resolvedTokens: resolved.tokens,
    resolvedSections: resolved.sections as Record<string, Record<string, unknown>>,
    storedSections: {},
    rawThemeSettings,
    showPlatformBadge: true,
  });

  const productCfg = resolveProductPageConfig(glowing, effectiveSettings as unknown as Record<string, unknown>);
  assert.equal(productCfg.addToCartLabel, "Add to ritual");
  assert.equal(productCfg.showBreadcrumbs, true);
  assert.equal(productCfg.infoBlockLabels.materials, "Botanical ingredients");
  // Unsaved fields keep theme defaults
  assert.equal(productCfg.infoBlockLabels.details, glowing.productPage?.infoBlockLabels?.details);
  assert.equal(productCfg.galleryLayout, glowing.productPage?.galleryLayout);

  const cartCfg = resolveCartDrawerConfig(glowing, effectiveSettings as unknown as Record<string, unknown>);
  assert.equal(cartCfg.title, "Boutique Bag");
  assert.equal(cartCfg.upsellHeading, "Pair it with");
  assert.equal(cartCfg.deliveryNoteText, "Tracked courier delivery.");
  // Live stores hide unsaved sample thresholds; preview keeps theme defaults
  assert.equal(cartCfg.freeDeliveryThreshold, 0);
  const previewCartCfg = resolveCartDrawerConfig(glowing, effectiveSettings as unknown as Record<string, unknown>, undefined, true);
  assert.equal(previewCartCfg.freeDeliveryThreshold, glowing.cartDrawer?.freeDeliveryThreshold);

  assert.equal(
    resolveReviewsEnabled(glowing, effectiveSettings as unknown as Record<string, unknown>),
    true
  );
});

test("v2 section edits for product_page and cart_drawer reach storefront and strip section metadata", () => {
  const glowing = getThemeByCode("glowing");
  assert.ok(glowing);

  const storedSections = {
    product_page: {
      enabled: true,
      addToCartLabel: "Reserve now",
      showBuyNow: false,
    },
    cart_drawer: {
      enabled: true,
      title: "My Custom Bag",
      deliveryNoteText: "Free express on orders over £80.",
    },
  };

  const effectiveSettings = buildV2EffectiveThemeSettings({
    fallbackSettings: FALLBACK_SETTINGS,
    resolvedTokens: {},
    resolvedSections: storedSections,
    storedSections,
    rawThemeSettings: {
      themeCode: "glowing",
      version: glowing.version,
      tokens: {},
      sections: storedSections,
      cartDrawer: { title: "Older Top-Level Bag" },
    },
    showPlatformBadge: false,
  });

  assert.equal("enabled" in (effectiveSettings.productPage ?? {}), false);
  assert.equal("enabled" in (effectiveSettings.cartDrawer ?? {}), false);

  const productCfg = resolveProductPageConfig(glowing, effectiveSettings as unknown as Record<string, unknown>);
  assert.equal(productCfg.addToCartLabel, "Reserve now");
  assert.equal(productCfg.showBuyNow, false);

  const cartCfg = resolveCartDrawerConfig(glowing, effectiveSettings as unknown as Record<string, unknown>);
  // Explicit editor section save takes precedence over stale top-level cartDrawer
  assert.equal(cartCfg.title, "My Custom Bag");
  assert.equal(cartCfg.deliveryNoteText, "Free express on orders over £80.");
});

test("every registered theme falls back cleanly to theme defaults when nothing is saved", () => {
  for (const themeDef of getAllThemes()) {
    const resolved = mergeThemeConfigWithDefaults(themeDef, null);
    const effectiveSettings = buildV2EffectiveThemeSettings({
      fallbackSettings: FALLBACK_SETTINGS,
      resolvedTokens: resolved.tokens,
      resolvedSections: resolved.sections as Record<string, Record<string, unknown>>,
      storedSections: {},
      rawThemeSettings: {
        themeCode: themeDef.code,
        version: themeDef.version,
        tokens: {},
        sections: {},
      },
      showPlatformBadge: true,
    });

    const productCfg = resolveProductPageConfig(themeDef, effectiveSettings as unknown as Record<string, unknown>);
    const defaultProductCfg = resolveProductPageConfig(themeDef, null);
    assert.deepEqual(productCfg, defaultProductCfg, `${themeDef.code} productPage defaults mismatch`);

    const cartCfg = resolveCartDrawerConfig(themeDef, effectiveSettings as unknown as Record<string, unknown>);
    const defaultCartCfg = resolveCartDrawerConfig(themeDef, null);
    assert.equal(cartCfg.cartType, defaultCartCfg.cartType, `${themeDef.code} cartType mismatch`);
    assert.equal(cartCfg.title, defaultCartCfg.title, `${themeDef.code} cart title mismatch`);
    assert.equal(
      cartCfg.freeDeliveryEnabled,
      defaultCartCfg.freeDeliveryEnabled,
      `${themeDef.code} freeDeliveryEnabled mismatch`
    );
  }
});

test("extractV2StorefrontOverrides supports legacy cart alias and omits empty objects", () => {
  const empty = extractV2StorefrontOverrides({
    rawThemeSettings: { themeCode: "core", version: 1, tokens: {}, sections: {} },
    resolvedSections: {},
    storedSections: {},
  });
  assert.deepEqual(empty, {});

  const withLegacyCart = extractV2StorefrontOverrides({
    rawThemeSettings: {
      themeCode: "core",
      version: 1,
      tokens: {},
      sections: {},
      cart: { title: "Legacy Bag", deliveryNoteText: "Ships next day." },
    },
    resolvedSections: {},
    storedSections: {},
  });
  assert.deepEqual(withLegacyCart.cartDrawer, {
    title: "Legacy Bag",
    deliveryNoteText: "Ships next day.",
  });
});
