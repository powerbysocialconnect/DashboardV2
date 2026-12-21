import test from "node:test";
import assert from "node:assert/strict";
import { getThemeByCode, THEME_REGISTRY } from "../lib/themes/registry";
import {
  buildDefaultThemeConfig,
  mergeThemeConfigWithDefaults,
} from "../lib/themes/resolveThemeConfig";
import {
  sanitizeStoredConfig,
  validateThemeConfig,
} from "../lib/themes/validateThemeConfig";
import {
  resolveCartDrawerConfig,
  resolveProductPageConfig,
} from "../lib/themes/storefrontConfig";
import {
  applyLiveHonestCartConfig,
  applyLiveHonestProductPageConfig,
  applyLiveHonestWords,
  auditThemeDefaultsCoverage,
  CLAIM_HINT,
  CONFIRMED_SAMPLES_KEY,
  getLiveSampleFieldHint,
  resolveLiveFieldValue,
  sanitizeLiveMetadataDescription,
  THEME_PROMO_TILE_RULES,
  THEME_SCALAR_RULES,
} from "../lib/themes/liveHonestWords";
import type { ThemeDefinition } from "../lib/themes/types";

/** Every theme, preview-only drafts included: they must be honest before they go live. */
const everyTheme = (): ThemeDefinition[] => Array.from(new Set(Object.values(THEME_REGISTRY)));

const FORBIDDEN_LIVE_STRINGS = [
  "New arrivals are in",
  "Made to be used",
  "Put a picture and a few words",
  "If you are between sizes",
  "Add the measurements",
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
      if (
        k === "id" ||
        k === "type" ||
        k === "enabled" ||
        k === "image" ||
        k === "desktopImage" ||
        k === "mobileImage" ||
        k === CONFIRMED_SAMPLES_KEY
      ) {
        continue;
      }
      if (typeof v === "string") parts.push(v);
      else if (Array.isArray(v)) parts.push(JSON.stringify(v));
    }
  }
  return parts.join("\n");
}

test("Default-coverage guard: every non-empty text default across all themes has an explicit honest live rule", () => {
  const themes = everyTheme();
  assert.equal(themes.length, 36, "Expected all 36 themes in registry, drafts included");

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
          {
            key: "overlayHeading",
            label: "Heading",
            type: "text",
            defaultValue: "Secret VIP Capsule Club",
          },
        ],
      },
    ],
  } as unknown as ThemeDefinition;

  const syntheticFindings = auditThemeDefaultsCoverage([fakeTheme]);
  assert.equal(syntheticFindings.length, 1);
  assert.equal(syntheticFindings[0].location, "hero.overlayHeading");
});

test("All 9 themes: fresh store, baked defaults, reset-then-publish, preview unchanged, and cart/PDP configs", () => {
  const themes = everyTheme();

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

    // 3. Reset part then publish: resetting a section restores theme defaults, live still neutralizes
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

    // 4. Demo and editor preview (isPreview: true) stay completely unchanged
    const previewRes = applyLiveHonestWords({
      themeCode: theme.code,
      sections: bakedSections,
      settings: {},
      isPreview: true,
    });
    assert.deepEqual(previewRes.sections, bakedSections, `[${theme.code}] preview sections must stay unchanged`);

    // 5. Resolved cartDrawer & productPage configs via ThemeFrame helpers
    const rawCart = resolveCartDrawerConfig(theme, {}, null, false);
    const liveCart = applyLiveHonestCartConfig(rawCart, false, theme.code);
    assert.equal(liveCart.upsellHeading.toLowerCase().includes("ritual"), false);
    assert.equal(liveCart.freeDeliveryUnlockedMessage.toLowerCase().includes("uk"), false);

    const previewCart = applyLiveHonestCartConfig(rawCart, true, theme.code);
    assert.deepEqual(previewCart, rawCart);

    const rawPdp = resolveProductPageConfig(theme, {});
    const livePdp = applyLiveHonestProductPageConfig(rawPdp, false, theme.code);
    assert.equal(livePdp.trustRowItems.length, 0);
    assert.equal(livePdp.trustRowEnabled, false);
  }
});

test("Retired samples from git history (e.g. 6103863) are neutralized on their own themes", () => {
  // Sable Acre retired samples (6103863 + older defaults)
  const sableRetired = applyLiveHonestWords({
    themeCode: "sableacre",
    sections: [
      { id: "announcement_bar", type: "announcement_bar", enabled: true, text: "Complimentary UK delivery on orders over £75" },
      {
        id: "hero",
        type: "hero",
        enabled: true,
        eyebrow: "The Bathing Cabinet",
        overlayHeading: "A quieter kind of care.",
        overlaySubheading: "Daily care for face and hands.",
        ctaLabel: "Explore skincare →",
        desktopImage: "/themes/sableacre/hero.jpg",
      },
      {
        id: "service_features",
        type: "service_features",
        enabled: true,
        items: [
          { title: "UK DELIVERY", subtitle: "", icon: "" },
          { title: "EASY RETURNS", subtitle: "", icon: "" },
          { title: "SMALL-BATCH CARE", subtitle: "", icon: "" },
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
        id: "footer",
        type: "footer",
        enabled: true,
        brandDescription: "Collection updates\nUnited Kingdom · GBP",
      },
    ],
    settings: {
      productPage: {
        trustRowEnabled: true,
        trustRowItems: [{ label: "UK delivery" }, { label: "Easy returns" }],
      },
      cartDrawer: {
        upsellHeading: "Complete the edit",
        freeDeliveryUnlockedMessage: "Complimentary UK delivery unlocked",
      },
    },
    isPreview: false,
  });

  assert.equal(sableRetired.sections[0].enabled, false);
  assert.equal(sableRetired.sections[1].eyebrow, "");
  assert.equal(sableRetired.sections[1].overlayHeading, "The new collection");
  assert.equal(sableRetired.sections[1].overlaySubheading, "");
  assert.equal(sableRetired.sections[1].ctaLabel, "Shop all →");
  assert.equal(sableRetired.sections[1].desktopImage, "/themes/sableacre/hero.jpg");
  assert.equal(sableRetired.sections[2].enabled, false);
  assert.equal(sableRetired.sections[3].heading, "Explore the collection");
  assert.equal(sableRetired.sections[3].description, "");
  assert.equal(sableRetired.sections[3].buttonLabel, "Shop all →");
  assert.equal(sableRetired.sections[4].brandDescription, "");
  assert.equal((sableRetired.settings.productPage as any).trustRowEnabled, false);
  assert.deepEqual((sableRetired.settings.productPage as any).trustRowItems, []);
  assert.equal((sableRetired.settings.cartDrawer as any).upsellHeading, "You may also like");
  assert.equal((sableRetired.settings.cartDrawer as any).freeDeliveryUnlockedMessage, "Free delivery unlocked");

  // Glowing retired 6103863 press logos + trust pair + service features
  const glowingRetired = applyLiveHonestWords({
    themeCode: "glowing",
    sections: [
      { id: "announcement_bar", type: "announcement_bar", enabled: true, text: "Free UK delivery on orders over £60" },
      {
        id: "service_features",
        type: "service_features",
        enabled: true,
        items: [
          { title: "30-day returns", subtitle: "No questions", icon: "" },
          { title: "Dermatologist tested", subtitle: "Gentle on skin", icon: "" },
          { title: "Cruelty free", subtitle: "Always", icon: "" },
        ],
      },
      {
        id: "logo_cloud",
        type: "logo_cloud",
        enabled: true,
        logos: [{ name: "VOGUE", image: "" }, { name: "ELLE", image: "" }],
      },
    ],
    settings: {
      productPage: {
        trustRowEnabled: true,
        trustRowItems: [
          { label: "Free delivery on qualifying orders" },
          { label: "30-day returns" },
        ],
      },
    },
    isPreview: false,
  });
  assert.equal(glowingRetired.sections[0].enabled, false);
  assert.equal(glowingRetired.sections[1].enabled, false);
  assert.equal(glowingRetired.sections[2].enabled, false);
  assert.deepEqual((glowingRetired.settings.productPage as any).trustRowItems, []);
});

test("Owner-style content is NEVER stripped across ALL 9 themes (Diuse's 6 probes)", () => {
  for (const theme of everyTheme()) {
    const res = applyLiveHonestWords({
      themeCode: theme.code,
      sections: [
        // 1. Service items with owner subtitles
        {
          id: "service_features",
          type: "service_features",
          enabled: true,
          items: [
            { title: "Easy returns", subtitle: "Send it back within 14 days", icon: "" },
            { title: "Cruelty free", subtitle: "Leaping Bunny certified", icon: "" },
          ],
        },
        // 2. Announcement "Welcome to our store"
        {
          id: "announcement_bar",
          type: "announcement_bar",
          enabled: true,
          text: "Welcome to our store",
        },
        // 3. Headings "Skincare" and "Body care"
        {
          id: "hero",
          type: "hero",
          enabled: true,
          overlayHeading: "Skincare",
        },
        {
          id: "featured_products",
          type: "featured_products",
          enabled: true,
          heading: "Body care",
        },
        // 4. Brand statement "Our story" with owner's own body
        {
          id: "brand_statement",
          type: "brand_statement",
          enabled: true,
          heading: "Our story",
          body: "Founded in our kitchen in Leeds in 2019.",
        },
        // 5. Category circle "Serums" with owner's own link and photo
        {
          id: "category_circles",
          type: "bk_category_circles",
          enabled: true,
          items: [
            {
              label: "Serums",
              image: "/uploads/my-serums.jpg",
              url: "/collections/serums",
            },
          ],
        },
      ],
      settings: {
        // 6. Product page "30-day returns"
        productPage: {
          trustRowEnabled: true,
          trustRowItems: [{ label: "30-day returns" }],
        },
      },
      isPreview: false,
    });

    assert.equal(res.sections[0].enabled, true, `[${theme.code}] edited service items must stay enabled`);
    assert.equal(res.sections[0].items.length, 2, `[${theme.code}] both edited service items must remain`);
    assert.equal(res.sections[1].enabled, true, `[${theme.code}] "Welcome to our store" bar must stay enabled`);
    assert.equal(res.sections[1].text, "Welcome to our store", `[${theme.code}] announcement text must stay`);
    assert.equal(res.sections[2].overlayHeading, "Skincare", `[${theme.code}] "Skincare" heading must stay`);
    assert.equal(res.sections[3].heading, "Body care", `[${theme.code}] "Body care" heading must stay`);
    assert.equal(res.sections[4].enabled, true, `[${theme.code}] brand_statement with owner body must stay`);
    assert.equal(res.sections[4].heading, "Our story", `[${theme.code}] "Our story" with owner body must stay`);
    assert.equal(res.sections[5].items.length, 1, `[${theme.code}] owner "Serums" circle must stay`);
    assert.equal(res.sections[5].items[0].label, "Serums");
    assert.equal((res.settings.productPage as any).trustRowEnabled, true, `[${theme.code}] "30-day returns" trust row must stay`);
    assert.deepEqual((res.settings.productPage as any).trustRowItems, [{ label: "30-day returns" }]);
  }
});

test('"Use these words" (_confirmedSamples) survives validate, sanitize, reload/merge, and publish', () => {
  const sable = getThemeByCode("sableacre")!;
  const defaults = buildDefaultThemeConfig(sable);

  // Owner clicks "Use these words" on hero.overlayHeading and service_features.items
  const draftSections: Record<string, Record<string, unknown>> = {
    ...defaults.sections,
    hero: {
      ...defaults.sections.hero,
      [CONFIRMED_SAMPLES_KEY]: ["overlayHeading"],
    },
    service_features: {
      ...defaults.sections.service_features,
      enabled: true,
      [CONFIRMED_SAMPLES_KEY]: ["items"],
    },
  };

  // 1. Validate on save
  const validation = validateThemeConfig(sable, {
    tokens: defaults.tokens,
    sections: draftSections,
  });
  assert.equal(validation.valid, true, JSON.stringify(validation.errors));
  assert.deepEqual(validation.sanitized.sections.hero[CONFIRMED_SAMPLES_KEY], ["overlayHeading"]);
  // service_features.items is a claim field: the saved confirmation is dropped.
  assert.equal(validation.sanitized.sections.service_features[CONFIRMED_SAMPLES_KEY], undefined);

  // 2. Sanitize stored config
  const cleaned = sanitizeStoredConfig(sable, validation.sanitized);
  assert.deepEqual(cleaned.sections.hero[CONFIRMED_SAMPLES_KEY], ["overlayHeading"]);
  assert.equal(cleaned.sections.service_features[CONFIRMED_SAMPLES_KEY], undefined);

  // 3. Reload & merge with defaults
  const reloaded = mergeThemeConfigWithDefaults(sable, cleaned);
  assert.deepEqual(reloaded.sections.hero[CONFIRMED_SAMPLES_KEY], ["overlayHeading"]);
  assert.equal(reloaded.sections.service_features[CONFIRMED_SAMPLES_KEY], undefined);

  // 4. Live render keeps confirmed fields, while still neutralizing unconfirmed fields
  const live = applyLiveHonestWords({
    themeCode: "sableacre",
    sections: sectionsFromMap(reloaded.sections, sable),
    settings: {},
    isPreview: false,
  });
  const hero = live.sections.find((s) => s.type === "hero");
  const features = live.sections.find((s) => s.type === "service_features");
  assert.equal(hero.overlayHeading, "A quieter kind of care.");
  assert.equal(hero.eyebrow, ""); // unconfirmed -> still hidden!
  assert.equal(features.enabled, false); // claim strip stays hidden
  assert.equal(features.items.length, 0);

  // 5. Editor hint disappears for confirmed fields
  assert.equal(
    getLiveSampleFieldHint("sableacre", "hero", "hero", "overlayHeading", hero.overlayHeading, hero),
    null
  );
  const rawFeatures = sectionsFromMap(reloaded.sections, sable).find((x) => x.type === "service_features")!;
  assert.equal(
    getLiveSampleFieldHint("sableacre", "service_features", "service_features", "items", rawFeatures.items, rawFeatures),
    CLAIM_HINT
  );
});

test("Editor sample-words hints cover scalar AND repeater list fields, and match live output", () => {
  assert.equal(
    getLiveSampleFieldHint("sableacre", "hero", "hero", "overlayHeading", "A quieter kind of care."),
    'Sample words. Until you write your own, your live store shows "The new collection".'
  );
  assert.equal(
    getLiveSampleFieldHint("sableacre", "hero", "hero", "eyebrow", "The Bathing Cabinet"),
    "Sample words. Until you write your own, your live store hides this line."
  );
  assert.equal(
    getLiveSampleFieldHint("sableacre", "hero", "hero", "overlayHeading", "Handcrafted Oak Furniture"),
    null
  );
  // Word from another theme produces NO hint
  assert.equal(
    getLiveSampleFieldHint("sableacre", "hero", "hero", "overlayHeading", "Glow, gently."),
    null
  );
  // Repeater list hints
  const sable = getThemeByCode("sableacre")!;
  const sableFeatures = buildDefaultThemeConfig(sable).sections.service_features;
  assert.ok(
    getLiveSampleFieldHint("sableacre", "service_features", "service_features", "items", sableFeatures.items) === CLAIM_HINT
  );
  // Edited list item clears the hint
  assert.equal(
    getLiveSampleFieldHint("sableacre", "service_features", "service_features", "items", [
      { title: "Easy returns", subtitle: "Send it back within 14 days", icon: "" },
    ]),
    null
  );
  // Collection promo tiles hint
  const glowing = getThemeByCode("glowing")!;
  const glowingPromo = buildDefaultThemeConfig(glowing).sections.collection_promo;
  assert.ok(
    getLiveSampleFieldHint("glowing", "collection_promo", "collection_promo", "tiles", glowingPromo.tiles)?.includes("neutral labels")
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

test("Idempotency: applying the live filter twice equals once for every theme rule and every theme", () => {
  for (const [themeCode, sectionMap] of Object.entries(THEME_SCALAR_RULES)) {
    for (const [sectionIdOrType, fieldMap] of Object.entries(sectionMap)) {
      for (const [fieldKey, valueMap] of Object.entries(fieldMap)) {
        for (const sampleKey of Object.keys(valueMap)) {
          const first = resolveLiveFieldValue(themeCode, sectionIdOrType, sectionIdOrType, fieldKey, sampleKey);
          const second = resolveLiveFieldValue(themeCode, sectionIdOrType, sectionIdOrType, fieldKey, first);
          assert.equal(
            second,
            first,
            `Non-idempotent rule [${themeCode}.${sectionIdOrType}.${fieldKey}] "${sampleKey}" -> "${first}" -> "${second}"`
          );
        }
      }
    }
  }

  for (const [themeCode, rules] of Object.entries(THEME_PROMO_TILE_RULES)) {
    for (const rule of rules) {
      assert.notEqual(
        rule.replace.title.toLowerCase(),
        rule.match.title,
        `Promo tile rule [${themeCode}] must not replace with same sample title`
      );
    }
  }

  for (const theme of everyTheme()) {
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

test("Motion promo: untouched demo tiles stay on live with neutral titles and photos", () => {
  const sections = [{
    id: "collection_promo", type: "collection_promo", enabled: true,
    tiles: [
      { image: "/themes/motion/card-1.webp", title: "New arrivals", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
      { image: "/themes/motion/card-2.webp", title: "Shop all", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
    ],
  }];
  const live = applyLiveHonestWords({ themeCode: "motion", sections }).sections[0];
  assert.equal(live.enabled, true);
  assert.equal(live.tiles.length, 2);
  assert.equal(live.tiles[0].image, "/themes/motion/card-1.webp");
  assert.equal(live.tiles[0].title, "New arrivals");
  assert.equal(live.tiles[1].image, "/themes/motion/card-2.webp");
  assert.equal(live.tiles[1].title, "Shop all");
});

test("Motion promo: an edited tile stays as the merchant wrote it", () => {
  const sections = [{
    id: "collection_promo", type: "collection_promo", enabled: true,
    tiles: [
      { image: "/shop/my-own-photo.jpg", title: "Summer edit", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
      { image: "/themes/motion/card-2.webp", title: "Shop all", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
    ],
  }];
  const live = applyLiveHonestWords({ themeCode: "motion", sections }).sections[0];
  assert.equal(live.tiles[0].title, "Summer edit");
  assert.equal(live.tiles[0].image, "/shop/my-own-photo.jpg");
  assert.equal(live.tiles[1].title, "Shop all");
});

test("Gallery: untouched Motion demo photos and the Follow us heading stay on live; a gallery with no photos is hidden", () => {
  const demo = applyLiveHonestWords({
    themeCode: "motion",
    sections: [{ id: "social_gallery", type: "social_gallery", enabled: true, heading: "Follow us", image1: "/themes/motion/product-1.webp", image3: "/themes/motion/hero.webp" }],
  }).sections[0];
  assert.equal(demo.enabled, true);
  assert.equal(demo.image1, "/themes/motion/product-1.webp");
  assert.equal(demo.image3, "/themes/motion/hero.webp");
  assert.equal(demo.heading, "Follow us");
  const empty = applyLiveHonestWords({
    themeCode: "motion",
    sections: [{ id: "social_gallery", type: "social_gallery", enabled: true, heading: "Follow us" }],
  }).sections[0];
  assert.equal(empty.enabled, false);
});

test("Announcement bar: Lucintric's own message fields stay on a live shop", () => {
  const bar = (extra: Record<string, unknown>) => ({ id: "announcement_bar", type: "announcement_bar", enabled: true, ...extra });
  const live = (extra: Record<string, unknown>) => applyLiveHonestWords({ themeCode: "lucintric", sections: [bar(extra)] }).sections[0];

  const own = live({ message: "Our studio is open late on Thursdays", secondMessage: "New colours this week" });
  assert.equal(own.enabled, true);
  assert.equal(own.message, "Our studio is open late on Thursdays");
  assert.equal(own.secondMessage, "New colours this week");

  // Untouched sample lines still give way to the plain live ones.
  const sample = live({ message: "International shipping available", secondMessage: "Delivery options at checkout" });
  assert.equal(sample.enabled, true);
  assert.equal(sample.message, "Explore the collection");
  assert.equal(sample.secondMessage, "");

  // Themes that use text / marqueeSecondText still hide an empty bar.
  const empty = applyLiveHonestWords({ themeCode: "sableacre", sections: [bar({ text: "" })] }).sections[0];
  assert.equal(empty.enabled, false);
});

test("She Like: a fresh live store keeps the styling words and photos, and drops the facts", () => {
  const theme = getThemeByCode("she-like");
  assert.ok(theme);
  const fresh = mergeThemeConfigWithDefaults(theme, { tokens: {}, sections: {} });
  const live = applyLiveHonestWords({
    themeCode: "she-like",
    sections: sectionsFromMap(fresh.sections, theme),
    settings: {},
    isPreview: false,
  });
  const text = collectEnabledText(live.sections);
  // styling copy stays visible
  for (const kept of ["DOUBLE", "MATCHING FITS. BIG ENERGY.", "DRESS UP.", "SHOP BY CATEGORY"]) {
    assert.ok(text.includes(kept), `kept on a live store: ${kept}`);
  }
  // facts and made-up numbers stay out
  for (const gone of ["DEMO5", "Demo code applied", "£3.95", "2 sample reviews", "United Kingdom · GBP", "© 2026 She Like"]) {
    assert.equal(text.includes(gone), false, `hidden on a live store: ${gone}`);
  }
});

test("Founder ruling (15 Dec 2026): it-girl keeps editable sample styling copy live while blocking real claims", () => {
  const itGirl = getThemeByCode("it-girl");
  assert.ok(itGirl, "it-girl theme must exist");
  const baked = buildDefaultThemeConfig(itGirl);
  const live = applyLiveHonestWords({
    themeCode: "it-girl",
    sections: sectionsFromMap(baked.sections, itGirl),
    settings: {},
    isPreview: false,
  });

  const byType = (type: string) => live.sections.find((s) => s.type === type);
  const announce = byType("announcement_bar");
  const hero = byType("it_girl_hero");
  const categories = byType("it_girl_categories");
  const banner = byType("it_girl_feature_banner");
  const look = byType("it_girl_shop_the_look");
  const story = byType("it_girl_story");

  // Sample styling copy & Polaroids stay visible on a fresh live store
  assert.equal(announce?.enabled, true);
  assert.equal(announce?.text, "Explore the occasion edit");
  assert.equal(hero?.script, "the");
  assert.equal(hero?.headline, "BLUSH EDIT");
  assert.equal(hero?.ctaLabel, "SHOP NEW ARRIVALS");
  assert.equal(hero?.ctaHref, "/collections/all");
  assert.equal(Array.isArray(hero?.prints) && hero.prints.length, 4);
  assert.equal(categories?.headline, "OUR CATEGORIES");
  assert.equal(Array.isArray(categories?.items) && categories.items.length, 4);
  assert.equal(banner?.headline, "AFTER FIVE");
  assert.equal(Array.isArray(look?.items) && look.items.length, 5);
  assert.equal(story?.headline, "OUR STORY");

  // No real claims (sale/discount/%, reviews/ratings, scarcity counts, unconfigured delivery/returns promises) in default copy
  const combined = collectEnabledText(live.sections);
  const realClaimPattern = /\b\d+\s*%|\bsale\b|\bdiscount\b|\b5\/5\b|\bstars?\b|\breviews?\b|\bonly \d+ left\b|\bfree (uk )?(delivery|shipping)\b|\b\d+-day returns\b|\bdelivery & returns\b/i;
  assert.equal(realClaimPattern.test(combined), false, "it-girl defaults must not contain invented claims");

  // All default links point to real store routes (no dead /pages/*, unseeded /collections/*, or misleading legal/policy links)
  for (const item of categories?.items ?? []) {
    assert.equal(item.href, "/collections/all");
  }
  for (const item of look?.items ?? []) {
    assert.equal(item.href, "/collections/all");
  }
  assert.equal(banner?.ctaHref, "/collections/all");
  assert.equal(story?.ctaHref, "/");
  const footer = byType("footer");
  const footerText = JSON.stringify(footer?.linkColumns ?? []);
  assert.equal(/privacy policy|terms|delivery & returns/i.test(footerText), false, "it-girl footer defaults must not link missing legal/policy pages");
});
