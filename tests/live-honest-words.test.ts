import test from "node:test";
import assert from "node:assert/strict";
import { getAllThemes, getThemeByCode, THEME_REGISTRY } from "../lib/themes/registry";
import {
  buildDefaultThemeConfig,
  mergeThemeConfigWithDefaults,
} from "../lib/themes/resolveThemeConfig";
import {
  applyLiveHonestCartConfig,
  applyLiveHonestProductPageConfig,
  applyLiveHonestWords,
  auditThemeDefaultsCoverage,
  FORBIDDEN_DEFAULT_PROMISE_PATTERN,
  getLiveSampleFieldHint,
  getLiveSampleFieldState,
  isLiveSampleListItem,
  resolveLiveFieldValue,
  sanitizeLiveMetadataDescription,
} from "../lib/themes/liveHonestWords";
import { DEFAULT_CART_DRAWER_CONFIG, DEFAULT_PRODUCT_PAGE_CONFIG } from "../lib/themes/storefrontConfig";

const allRegisteredThemes = () => Array.from(new Set(Object.values(THEME_REGISTRY)));

test("every theme: fresh live store/website/stall keeps every demo-enabled section enabled and has zero forbidden promises", () => {
  const themes = allRegisteredThemes();
  assert.ok(themes.length >= 37, `expected at least 37 themes, got ${themes.length}`);

  // 1. Audit every theme's defaults for forbidden promises, discount codes, or fabricated reviews/ratings
  const promiseFindings = auditThemeDefaultsCoverage(themes);
  assert.deepEqual(
    promiseFindings,
    [],
    `Found forbidden promise/claim defaults:\n${promiseFindings
      .map((f) => `  [${f.themeCode}] ${f.location}: ${JSON.stringify(f.value)}`)
      .join("\n")}`
  );

  // 2. Every theme (except off-limits la-famous-boutique): switched-on sections stay enabled on live
  for (const theme of themes) {
    if (theme.code === "la-famous-boutique") continue;
    const defaults = buildDefaultThemeConfig(theme);
    const rawSections = theme.editableSections.map((def) => ({
      id: def.id,
      type: def.type,
      ...(defaults.sections[def.id] ?? {}),
    }));

    const live = applyLiveHonestWords({
      themeCode: theme.code,
      sections: rawSections,
      settings: {
        cartDrawer: theme.cartDrawer ?? {},
        productPage: theme.productPage ?? {},
      },
      isPreview: false,
    });

    for (let i = 0; i < rawSections.length; i++) {
      const before = rawSections[i] as Record<string, any>;
      const after = live.sections[i] as Record<string, any>;

      // Social galleries with zero images are intentionally hidden (Rule 6)
      const isEmptySocial =
        (before.type === "social_gallery" || before.type === "social_grid") &&
        !Array.from({ length: 12 }, (_, k) => k + 1).some((k) => Boolean(before[`image${k}`]));

      if (before.enabled !== false && !isEmptySocial) {
        assert.notEqual(
          after.enabled,
          false,
          `${theme.code}/${before.id} (${before.type}) was disabled on a fresh live store`
        );
      }

      // Announcement bar with non-empty default text must keep its text live
      if (before.type === "announcement_bar" && before.enabled !== false && String(before.text ?? "").trim()) {
        assert.equal(
          after.text,
          before.text,
          `${theme.code}/announcement_bar.text changed unexpectedly on fresh live store`
        );
        assert.equal(
          FORBIDDEN_DEFAULT_PROMISE_PATTERN.test(String(after.text)),
          false,
          `${theme.code}/announcement_bar.text contains a forbidden promise: ${after.text}`
        );
      }
    }
  }
});

test("Rule 2: owner edits replace defaults, switched off stays off, and emptied fields stay empty", () => {
  const motion = getThemeByCode("motion")!;
  const merged = mergeThemeConfigWithDefaults(motion, {
    sections: {
      announcement_bar: { enabled: true, text: "Spring pop-up open this Saturday" },
      hero: { enabled: true, overlayHeading: "", overlaySubheading: "" },
      service_features: { enabled: false },
    },
  });

  const sections = motion.editableSections.map((def) => ({
    id: def.id,
    type: def.type,
    ...(merged.sections[def.id] ?? {}),
  }));
  const live = applyLiveHonestWords({ themeCode: "motion", sections, settings: {}, isPreview: false });
  const byId = Object.fromEntries(live.sections.map((s: any) => [s.id, s]));

  assert.equal(byId.announcement_bar.enabled, true);
  assert.equal(byId.announcement_bar.text, "Spring pop-up open this Saturday");
  assert.equal(byId.hero.overlayHeading, "", "emptied field must stay empty");
  assert.equal(byId.hero.overlaySubheading, "", "emptied field must stay empty");
  assert.equal(byId.service_features.enabled, false, "switched off section must stay off");
});

test("Rule 5: old saved promise samples render the new safe line at render time without blanking or touching owner text", () => {
  // Store old promises
  const storeOld = [
    "Complimentary UK delivery on orders over £75",
    "Free UK delivery on orders over £60",
    "Free delivery on qualifying orders",
    "Free delivery on your first order",
    "10% off your first order when you spend £100",
  ];
  for (const oldText of storeOld) {
    const out = applyLiveHonestWords({
      themeCode: "motion",
      sections: [{ id: "announcement_bar", type: "announcement_bar", enabled: true, text: oldText }],
      settings: {},
      isPreview: false,
    });
    assert.equal(out.sections[0].enabled, true);
    assert.equal(out.sections[0].text, "New arrivals are here");
  }

  // Stall old promise uses "stall", never store/shop (tested on noir-editorial, not off-limits la-famous-boutique)
  const stallOut = applyLiveHonestWords({
    themeCode: "noir-editorial",
    sections: [
      { id: "announcement_bar", type: "announcement_bar", enabled: true, text: "FREE UK DELIVERY ON ORDERS OVER £75" },
    ],
    settings: {},
    isPreview: false,
  });
  assert.equal(stallOut.sections[0].enabled, true);
  assert.equal(stallOut.sections[0].text, "New arrivals at the stall");

  // La Famous Boutique is explicitly exempt (founder ruling): exact pre-28-Dec live output preserved
  const lfb = getThemeByCode("la-famous-boutique")!;
  const lfbDefaults = buildDefaultThemeConfig(lfb);
  const lfbSections = lfb.editableSections.map((def) => ({
    id: def.id,
    type: def.type,
    ...(lfbDefaults.sections[def.id] ?? {}),
  }));
  const lfbLive = applyLiveHonestWords({
    themeCode: "la-famous-boutique",
    sections: lfbSections,
    settings: {},
    isPreview: false,
  });
  const lfbById = Object.fromEntries(lfbLive.sections.map((s: any) => [s.id, s]));
  assert.equal(lfbById.announcement_bar.enabled, false, "la-famous-boutique keeps exact legacy hidden announcement_bar");
  assert.equal(lfbById.announcement_bar.text, "");
  assert.equal(lfbById.header.stallName, "");
  assert.equal(lfbById.profile.heroTitle, "");
  assert.deepEqual(lfbById.profile.socials, []);

  // Owner-written offer text is NEVER touched
  const ownerOut = applyLiveHonestWords({
    themeCode: "motion",
    sections: [
      { id: "announcement_bar", type: "announcement_bar", enabled: true, text: "15% off with code SPRING15 this week" },
    ],
    settings: {},
    isPreview: false,
  });
  assert.equal(ownerOut.sections[0].enabled, true);
  assert.equal(ownerOut.sections[0].text, "15% off with code SPRING15 this week");

  // Retired service_features and trust_bar items swap to safe items rather than blanking
  const sfOut = applyLiveHonestWords({
    themeCode: "glowing",
    sections: [
      {
        id: "service_features",
        type: "service_features",
        enabled: true,
        items: [
          { title: "Free delivery", subtitle: "On qualifying orders", icon: "" },
          { title: "30-day returns", subtitle: "No questions", icon: "" },
        ],
      },
    ],
    settings: {},
    isPreview: false,
  });
  assert.equal(sfOut.sections[0].enabled, true);
  assert.equal(sfOut.sections[0].items.length, 2);
  assert.equal(sfOut.sections[0].items[0].title, "New arrivals");
  assert.equal(sfOut.sections[0].items[1].title, "Curated edit");
});

test("Rule 3: editor sample hints are removed and old _confirmedSamples loads safely", () => {
  assert.equal(getLiveSampleFieldState("motion", "announcement_bar", "announcement_bar", "text", "Welcome to the studio"), null);
  assert.equal(getLiveSampleFieldHint("glowing", "announcement_bar", "announcement_bar", "text", "New arrivals are here"), null);
  assert.equal(isLiveSampleListItem("glowing", "service_features", "service_features", "items", { title: "New arrivals" }), false);

  const motion = getThemeByCode("motion")!;
  const merged = mergeThemeConfigWithDefaults(motion, {
    sections: {
      hero: { enabled: true, overlayHeading: "Find your own pace.", _confirmedSamples: ["overlayHeading"] } as any,
    },
  });
  assert.equal(merged.sections.hero.overlayHeading, "Find your own pace.");
});

test("Rule 6: brand name fallback, stall sample socials, real shipping threshold, and image-less social gallery safeguards stay intact", () => {
  // Brand name fallback
  assert.equal(resolveLiveFieldValue("beauty-klub", "footer", "footer", "brandName", "Beauty Klub"), "");
  assert.equal(resolveLiveFieldValue("beauty-klub", "footer", "footer", "brandName", "My Real Shop"), "My Real Shop");

  // Stall sample socials stay preview-only
  const stall = getThemeByCode("bubblegum-pop")!;
  const stallDefaults = buildDefaultThemeConfig(stall);
  const stallLive = applyLiveHonestWords({
    themeCode: "bubblegum-pop",
    sections: [
      { id: "header", type: "stall_header", ...stallDefaults.sections.header },
      { id: "profile", type: "stall_profile", ...stallDefaults.sections.profile },
    ],
    settings: {},
    isPreview: false,
  });
  assert.equal(stallLive.sections[0].stallName, "", "untouched stall name blanks for store.name fallback");
  assert.deepEqual(stallLive.sections[1].socials, [], "untouched sample socials stay preview-only");
  assert.ok(String(stallLive.sections[1].heroTitle).trim().length > 0, "stall heroTitle stays visible live");

  // Cart free-delivery threshold only from real shipping rates
  const cartLive = applyLiveHonestCartConfig(
    { ...DEFAULT_CART_DRAWER_CONFIG, freeDeliveryThreshold: 60, freeDeliverySource: "shipping_rates" },
    false,
    "glowing"
  );
  assert.equal(cartLive.freeDeliveryThreshold, 0);

  // Product page retired trust row items swap to safe items
  const pdpLive = applyLiveHonestProductPageConfig(
    {
      ...DEFAULT_PRODUCT_PAGE_CONFIG,
      trustRowEnabled: true,
      trustRowItems: [{ label: "Free delivery on qualifying orders" }, { label: "Easy returns" }],
    },
    false,
    "glowing"
  );
  assert.equal(pdpLive.trustRowEnabled, true);
  assert.deepEqual(pdpLive.trustRowItems.map((i) => i.label), ["Secure checkout", "Direct support"]);

  // Image-less social gallery hides on live
  const emptyGallery = applyLiveHonestWords({
    themeCode: "velune",
    sections: [{ id: "social_gallery", type: "social_gallery", enabled: true, heading: "Worn by you" }],
    settings: {},
    isPreview: false,
  });
  assert.equal(emptyGallery.sections[0].enabled, false);

  // Metadata description fallback
  assert.equal(sanitizeLiveMetadataDescription("Beauty Klub Online Skincare Store", "My Shop"), "Shop at My Shop");
  assert.equal(sanitizeLiveMetadataDescription("Handmade candles in Bristol", "My Shop"), "Handmade candles in Bristol");
});

test("getAllThemes includes every non-draft theme", () => {
  assert.ok(getAllThemes().length >= 37);
});
