import test from "node:test";
import assert from "node:assert/strict";
import { getAllThemes, getThemeByCode } from "../lib/themes/registry";
import {
  buildDefaultThemeConfig,
  mergeThemeConfigWithDefaults,
} from "../lib/themes/resolveThemeConfig";
import {
  resolveCartDrawerConfig,
  resolveProductPageConfig,
} from "../lib/themes/storefrontConfig";
import {
  applyLiveHonestCartConfig,
  applyLiveHonestProductPageConfig,
  applyLiveHonestWords,
  auditThemeDefaultsCoverage,
  getLiveSampleFieldHint,
  normalizeSampleText,
  resolveLiveFieldValue,
  SAMPLE_PROMO_TILE_TITLES,
  SAMPLE_WORD_REPLACEMENTS,
  sanitizeLiveMetadataDescription,
  SECTION_FIELD_OVERRIDES,
} from "../lib/themes/liveHonestWords";
import type { ThemeDefinition } from "../lib/themes/types";

const FORBIDDEN_LIVE_STRINGS = [
  "Complimentary UK delivery on orders over £75",
  "Free UK delivery on orders over £60",
  "Free delivery on qualifying orders",
  "Free delivery on your first order",
  "10% off your first order when you spend £100",
  "The Bathing Cabinet",
  "A quieter kind of care.",
  "Daily care for face and hands.",
  "The Dune ritual",
  "Massage Dune Barrier Cream",
  "Shop Dune",
  "UK DELIVERY",
  "EASY RETURNS",
  "SMALL-BATCH CARE",
  "The Slow Wardrobe",
  "Field Day Jacket",
  "The Studio Rotation",
  "The Daily Ritual",
  "Petal Milk",
  "The Texture Edit",
  "Hair with presence.",
  "A glossy S-wave",
  "Human hair bundles",
  "Glow, gently.",
  "Small-batch formulas, honest ingredients",
  "The Legacy Capsule",
  "Creator's Club Vol. 3",
  "VOGUE",
  "Nacre",
  "SOFT FORM",
  "Download our app to keep up with the latest news",
  "United Kingdom · GBP",
];

function sectionsFromMap(
  sectionsMap: Record<string, Record<string, unknown>>,
  theme: ThemeDefinition
): Record<string, any>[] {
  return theme.editableSections.map((def) => ({
    id: def.id,
    type: def.type,
    ...(sectionsMap[def.id] || {}),
  }));
}

function collectEnabledText(sections: any[]): string {
  const parts: string[] = [];
  for (const s of sections) {
    if (!s || s.enabled === false) continue;
    for (const [k, v] of Object.entries(s)) {
      if (k === "id" || k === "type" || k === "enabled" || k === "image" || k === "desktopImage" || k === "mobileImage") {
        continue;
      }
      if (typeof v === "string") parts.push(v);
      else if (Array.isArray(v)) parts.push(JSON.stringify(v));
    }
  }
  return parts.join("\n");
}

test("Default-coverage guard: every non-empty text default across all 9 themes has an explicit honest live rule", () => {
  const themes = getAllThemes();
  assert.equal(themes.length, 9, "Expected all 9 themes in registry");

  const findings = auditThemeDefaultsCoverage(themes);
  assert.deepEqual(
    findings,
    [],
    `Unclassified theme defaults found (add to liveHonestWords.ts): ${JSON.stringify(findings, null, 2)}`
  );

  // Prove the guard fails if a new unmapped default is introduced
  const fakeTheme = {
    code: "synthetic",
    name: "Synthetic",
    editableSections: [
      {
        id: "hero",
        type: "hero",
        label: "Hero",
        fields: [
          { key: "overlayHeading", label: "Heading", type: "text", defaultValue: "Secret VIP Capsule Club" },
        ],
      },
    ],
  } as unknown as ThemeDefinition;

  const syntheticFindings = auditThemeDefaultsCoverage([fakeTheme]);
  assert.equal(syntheticFindings.length, 1);
  assert.equal(syntheticFindings[0].location, "hero.overlayHeading");
});

test("All 9 themes: fresh store, baked defaults, retired samples, reset-then-publish, one-field-edited, and preview unchanged", () => {
  const themes = getAllThemes();

  for (const theme of themes) {
    // 1. Fresh store (merged with empty stored config)
    const freshResolved = mergeThemeConfigWithDefaults(theme, { tokens: {}, sections: {} });
    const freshSections = sectionsFromMap(freshResolved.sections, theme);
    const freshLive = applyLiveHonestWords({
      themeCode: theme.code,
      sections: freshSections,
      settings: {},
      isPreview: false,
    });
    const freshText = collectEnabledText(freshLive.sections);
    for (const forbidden of FORBIDDEN_LIVE_STRINGS) {
      assert.equal(
        freshText.toLowerCase().includes(forbidden.toLowerCase()),
        false,
        `[${theme.code} fresh] leaked forbidden string: ${forbidden}`
      );
    }

    // 2. Saved config with all defaults baked in (applying theme or normal publish)
    const baked = buildDefaultThemeConfig(theme);
    const bakedSections = sectionsFromMap(baked.sections, theme);
    const bakedLive = applyLiveHonestWords({
      themeCode: theme.code,
      sections: bakedSections,
      settings: {},
      isPreview: false,
    });
    const bakedText = collectEnabledText(bakedLive.sections);
    for (const forbidden of FORBIDDEN_LIVE_STRINGS) {
      assert.equal(
        bakedText.toLowerCase().includes(forbidden.toLowerCase()),
        false,
        `[${theme.code} baked] leaked forbidden string: ${forbidden}`
      );
    }

    // Demo photos must still be preserved on live hero sections
    const origHero = bakedSections.find((s) => s.type === "hero");
    const liveHero = bakedLive.sections.find((s) => s.type === "hero");
    if (origHero && liveHero && origHero.desktopImage) {
      assert.equal(liveHero.desktopImage, origHero.desktopImage, `[${theme.code}] hero photo must remain`);
    }

    // 3. Saved config with retired samples from git history (e.g. 6103863 & showcase)
    const retiredSections = [
      { id: "announcement_bar", type: "announcement_bar", enabled: true, text: "Complimentary UK delivery on orders over £75" },
      {
        id: "hero",
        type: "hero",
        enabled: true,
        eyebrow: "The Bathing Cabinet",
        overlayHeading: "Hair with presence.",
        overlaySubheading: "A glossy S-wave with movement from root to tip.",
        ctaLabel: "Shop Dune →",
        desktopImage: "/themes/sableacre/hero.jpg",
      },
      {
        id: "service_features",
        type: "service_features",
        enabled: true,
        items: [
          { title: "UK DELIVERY", subtitle: "" },
          { title: "EASY RETURNS", subtitle: "" },
          { title: "SMALL-BATCH CARE", subtitle: "" },
        ],
      },
      {
        id: "promotional_banner",
        type: "promotional_banner",
        enabled: true,
        heading: "The Dune ritual",
        description: "Massage Dune Barrier Cream onto freshly cleansed skin.",
        buttonLabel: "Shop Dune →",
      },
      {
        id: "logo_cloud",
        type: "logo_cloud",
        enabled: true,
        logos: [{ name: "VOGUE", image: "" }, { name: "ELLE", image: "" }],
      },
      {
        id: "footer",
        type: "footer",
        enabled: true,
        brandDescription: "Collection updates\nUnited Kingdom · GBP",
      },
    ];
    const retiredLive = applyLiveHonestWords({
      themeCode: theme.code,
      sections: retiredSections,
      settings: {
        productPage: {
          trustRowEnabled: true,
          trustRowItems: [{ label: "UK delivery" }, { label: "Easy returns" }, { label: "30-day returns" }],
        },
        cartDrawer: {
          upsellHeading: "Complete the edit",
          freeDeliveryUnlockedMessage: "Complimentary UK delivery unlocked",
        },
      },
      isPreview: false,
    });
    assert.equal(retiredLive.sections[0].enabled, false, `[${theme.code}] retired announcement should hide`);
    assert.equal(retiredLive.sections[1].eyebrow, "", `[${theme.code}] retired eyebrow should clear`);
    assert.equal(retiredLive.sections[1].overlayHeading, "The new collection");
    assert.equal(retiredLive.sections[1].overlaySubheading, "");
    assert.equal(retiredLive.sections[1].ctaLabel, "Shop all →");
    assert.equal(retiredLive.sections[1].desktopImage, "/themes/sableacre/hero.jpg");
    assert.equal(retiredLive.sections[2].enabled, false, `[${theme.code}] retired service_features should hide`);
    assert.equal(retiredLive.sections[3].heading, "Explore the collection");
    assert.equal(retiredLive.sections[3].description, "");
    assert.equal(retiredLive.sections[3].buttonLabel, "Shop all →");
    assert.equal(retiredLive.sections[4].enabled, false, `[${theme.code}] retired press logos should hide`);
    assert.equal(retiredLive.sections[5].brandDescription, "");
    assert.equal((retiredLive.settings.productPage as any).trustRowEnabled, false);
    assert.deepEqual((retiredLive.settings.productPage as any).trustRowItems, []);
    assert.equal((retiredLive.settings.cartDrawer as any).upsellHeading, "You may also like");
    assert.equal((retiredLive.settings.cartDrawer as any).freeDeliveryUnlockedMessage, "Free delivery unlocked");

    // 4. Reset part then publish: resetting a section restores theme defaults, live still neutralizes
    const resetHero = bakedSections.find((s) => s.type === "hero");
    if (resetHero) {
      const afterReset = applyLiveHonestWords({
        themeCode: theme.code,
        sections: [{ ...resetHero }],
        settings: {},
        isPreview: false,
      });
      const resetText = collectEnabledText(afterReset.sections);
      for (const forbidden of FORBIDDEN_LIVE_STRINGS) {
        assert.equal(resetText.toLowerCase().includes(forbidden.toLowerCase()), false);
      }
    }

    // 5. One field edited: owner text stays, all other untouched sample fields still neutralized
    const oneFieldEdited = applyLiveHonestWords({
      themeCode: theme.code,
      sections: [
        {
          id: "hero",
          type: "hero",
          enabled: true,
          eyebrow: "The Bathing Cabinet",
          overlayHeading: "My Real Autumn Drop",
          overlaySubheading: "Daily care for face and hands.",
          ctaLabel: "Explore skincare →",
        },
        {
          id: "service_features",
          type: "service_features",
          enabled: true,
          items: [
            { title: "UK DELIVERY", subtitle: "" },
            { title: "Handmade in Bristol", subtitle: "" },
          ],
        },
      ],
      settings: {
        productPage: {
          trustRowEnabled: true,
          trustRowItems: [{ label: "Easy returns" }, { label: "2-year workshop warranty" }],
        },
      },
      isPreview: false,
    });
    assert.equal(oneFieldEdited.sections[0].overlayHeading, "My Real Autumn Drop");
    assert.equal(oneFieldEdited.sections[0].eyebrow, "");
    assert.equal(oneFieldEdited.sections[0].overlaySubheading, "");
    assert.equal(oneFieldEdited.sections[0].ctaLabel, "Shop all →");
    assert.equal(oneFieldEdited.sections[1].enabled, true);
    assert.deepEqual(oneFieldEdited.sections[1].items, [{ title: "Handmade in Bristol", subtitle: "" }]);
    assert.equal((oneFieldEdited.settings.productPage as any).trustRowEnabled, true);
    assert.deepEqual((oneFieldEdited.settings.productPage as any).trustRowItems, [
      { label: "2-year workshop warranty" },
    ]);

    // 6. Demo and editor preview (isPreview: true) stay completely unchanged
    const previewRes = applyLiveHonestWords({
      themeCode: theme.code,
      sections: bakedSections,
      settings: {},
      isPreview: true,
    });
    assert.deepEqual(previewRes.sections, bakedSections, `[${theme.code}] preview sections must stay unchanged`);

    // 7. Resolved cartDrawer & productPage configs via ThemeFrame helpers
    const rawCart = resolveCartDrawerConfig(theme, {}, null, false);
    const liveCart = applyLiveHonestCartConfig(rawCart, false);
    assert.equal(liveCart.upsellHeading.toLowerCase().includes("ritual"), false);
    assert.equal(liveCart.freeDeliveryUnlockedMessage.toLowerCase().includes("uk"), false);

    const previewCart = applyLiveHonestCartConfig(rawCart, true);
    assert.deepEqual(previewCart, rawCart);

    const rawPdp = resolveProductPageConfig(theme, {});
    const livePdp = applyLiveHonestProductPageConfig(rawPdp, false);
    assert.equal(livePdp.trustRowItems.length, 0);
    assert.equal(livePdp.trustRowEnabled, false);
  }
});

test("Editor sample-words hints match live-store output and disappear for owner text", () => {
  assert.equal(
    getLiveSampleFieldHint("hero", "hero", "overlayHeading", "A quieter kind of care."),
    'Sample words. Until you write your own, your live store shows "The new collection".'
  );
  assert.equal(
    getLiveSampleFieldHint("hero", "hero", "eyebrow", "The Bathing Cabinet"),
    "Sample words. Until you write your own, your live store hides this line."
  );
  assert.equal(
    getLiveSampleFieldHint("announcement_bar", "announcement_bar", "text", "Complimentary UK delivery on orders over £75"),
    "Sample words. Until you write your own, your live store hides this line."
  );
  assert.equal(
    getLiveSampleFieldHint("hero", "hero", "overlayHeading", "Handcrafted Oak Furniture"),
    null
  );
});

test("Page metadata description strips retired sample taglines but preserves owner descriptions", () => {
  assert.equal(
    sanitizeLiveMetadataDescription("Collection updates\nUnited Kingdom · GBP", "My Shop"),
    "Shop at My Shop"
  );
  assert.equal(
    sanitizeLiveMetadataDescription("Hand-thrown ceramics made in Wales.", "My Shop"),
    "Hand-thrown ceramics made in Wales."
  );
  assert.equal(sanitizeLiveMetadataDescription("", "My Shop"), "Shop at My Shop");
});

test("Sable Acre live store matches exact founder rule for Test store leaked items", () => {
  const sable = getThemeByCode("sableacre")!;
  const baked = buildDefaultThemeConfig(sable);
  const sections = sectionsFromMap(baked.sections, sable);
  const live = applyLiveHonestWords({ themeCode: "sableacre", sections, settings: {}, isPreview: false });

  const bar = live.sections.find((s) => s.type === "announcement_bar");
  const hero = live.sections.find((s) => s.type === "hero");
  const features = live.sections.find((s) => s.type === "service_features");
  const promo = live.sections.find((s) => s.type === "promotional_banner");
  const featured = live.sections.find((s) => s.type === "featured_products");

  assert.equal(bar.enabled, false);
  assert.equal(hero.eyebrow, "");
  assert.equal(hero.overlayHeading, "The new collection");
  assert.equal(hero.overlaySubheading, "");
  assert.equal(hero.ctaLabel, "Shop all →");
  assert.equal(features.enabled, false);
  assert.equal(promo.heading, "Explore the collection");
  assert.equal(promo.description, "");
  assert.equal(promo.buttonLabel, "Shop all →");
  assert.equal(featured.heading, "Featured products");
});

test("Idempotency: applying the live filter twice equals once for every key and every theme", () => {
  // Every global replacement must be a fixed point on a second pass
  for (const [sampleKey, replacement] of Object.entries(SAMPLE_WORD_REPLACEMENTS)) {
    const first = resolveLiveFieldValue("hero", "hero", "heading", sampleKey);
    const second = resolveLiveFieldValue("hero", "hero", "heading", first);
    assert.equal(
      second,
      first,
      `Non-idempotent SAMPLE_WORD_REPLACEMENTS entry "${sampleKey}" -> "${first}" -> "${second}"`
    );
    if (replacement) {
      assert.equal(
        normalizeSampleText(replacement) in SAMPLE_WORD_REPLACEMENTS,
        false,
        `Replacement "${replacement}" for "${sampleKey}" must not itself be a key in SAMPLE_WORD_REPLACEMENTS`
      );
    }
  }

  // Every section-field override must be a fixed point on a second pass
  for (const [scope, map] of Object.entries(SECTION_FIELD_OVERRIDES)) {
    const [sectionTypeOrId, fieldKey] = scope.split(".");
    for (const sampleKey of Object.keys(map)) {
      const first = resolveLiveFieldValue(sectionTypeOrId, sectionTypeOrId, fieldKey, sampleKey);
      const second = resolveLiveFieldValue(sectionTypeOrId, sectionTypeOrId, fieldKey, first);
      assert.equal(
        second,
        first,
        `Non-idempotent SECTION_FIELD_OVERRIDES[${scope}] entry "${sampleKey}" -> "${first}" -> "${second}"`
      );
    }
  }

  // Every promo tile replacement must be a fixed point on a second pass
  for (const [sampleKey, replacement] of Object.entries(SAMPLE_PROMO_TILE_TITLES)) {
    assert.equal(
      normalizeSampleText(replacement) in SAMPLE_PROMO_TILE_TITLES,
      false,
      `Promo tile replacement "${replacement}" for "${sampleKey}" must not itself be a key`
    );
  }

  // Applying applyLiveHonestWords twice across all 9 themes equals applying it once
  for (const theme of getAllThemes()) {
    const baked = buildDefaultThemeConfig(theme);
    const sections = sectionsFromMap(baked.sections, theme);
    const once = applyLiveHonestWords({ themeCode: theme.code, sections, settings: {}, isPreview: false });
    const twice = applyLiveHonestWords({
      themeCode: theme.code,
      sections: once.sections,
      settings: once.settings,
      isPreview: false,
    });
    assert.deepEqual(twice, once, `[${theme.code}] applyLiveHonestWords must be idempotent`);
  }
});

test("Generic sample phrases are scoped to their specific section fields so owner text elsewhere is untouched", () => {
  // Replaced/hidden in their sample section fields
  assert.equal(resolveLiveFieldValue("brand_statement", "brand_statement", "heading", "Our story"), "");
  assert.equal(resolveLiveFieldValue("brand_statement", "brand_statement", "heading", "Made to move with you"), "");
  assert.equal(resolveLiveFieldValue("featured_products", "featured_products", "heading", "The Edit"), "Featured products");
  assert.equal(resolveLiveFieldValue("newsletter", "newsletter", "heading", "Good emails"), "Join our newsletter");

  // Untouched when an owner writes them in other sections
  assert.equal(resolveLiveFieldValue("hero", "hero", "overlayHeading", "Our story"), "Our story");
  assert.equal(resolveLiveFieldValue("promotional_banner", "promotional_banner", "heading", "The Edit"), "The Edit");
  assert.equal(resolveLiveFieldValue("hero", "hero", "overlayHeading", "Made to move with you"), "Made to move with you");
  assert.equal(resolveLiveFieldValue("hero", "hero", "overlayHeading", "Good emails"), "Good emails");
});
