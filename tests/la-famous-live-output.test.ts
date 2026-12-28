import test from "node:test";
import assert from "node:assert/strict";
import {
  applyLiveHonestProductPageConfig,
  applyLiveHonestWords,
  resolveLiveFieldValue,
} from "../lib/themes/liveHonestWords";
import { DEFAULT_PRODUCT_PAGE_CONFIG, type ProductPageConfig } from "../lib/themes/storefrontConfig";

// La Famous Boutique's live output is frozen. Its expected values here are the ones f7859e1b gives.
const LFB = "la-famous-boutique";
const SAMPLES = DEFAULT_PRODUCT_PAGE_CONFIG.trustRowItems;
const OWN = [{ label: "Made in Leeds" }, { label: "Free alterations" }] as ProductPageConfig["trustRowItems"];
const MIX = [SAMPLES[0], OWN[0]] as ProductPageConfig["trustRowItems"];
const BOTH_AND_OWN = [...SAMPLES, OWN[0]] as ProductPageConfig["trustRowItems"];

const cases: Array<[string, boolean, ProductPageConfig["trustRowItems"], boolean, ProductPageConfig["trustRowItems"]]> = [
  ["row on, untouched items", true, SAMPLES, false, []],
  ["row off, untouched items", false, SAMPLES, false, []],
  ["row on, no items", true, [], false, []],
  ["row on, own items", true, OWN, true, OWN],
  ["row off, own items", false, OWN, false, OWN],
  ["row on, a sample and an own item", true, MIX, true, MIX],
  ["row on, both samples and an own item", true, BOTH_AND_OWN, true, BOTH_AND_OWN],
];

for (const [name, trustRowEnabled, trustRowItems, enabled, items] of cases) {
  test(`La Famous product page, ${name}`, () => {
    const config = { ...DEFAULT_PRODUCT_PAGE_CONFIG, trustRowEnabled, trustRowItems };
    const live = applyLiveHonestProductPageConfig(config, false, LFB);
    assert.deepEqual([live.trustRowEnabled, live.trustRowItems], [enabled, items]);
    assert.deepEqual(applyLiveHonestProductPageConfig(config, true, LFB), config);

    const words = (isPreview: boolean): any =>
      applyLiveHonestWords({
        themeCode: LFB,
        sections: [],
        settings: { productPage: { trustRowEnabled, trustRowItems } },
        isPreview,
      } as any).settings.productPage;
    assert.deepEqual(words(false), { trustRowEnabled: enabled, trustRowItems: items });
    assert.deepEqual(words(true), { trustRowEnabled, trustRowItems });
  });
}

test("La Famous sections with nothing to show are hidden on a live stall, and its own words stay", () => {
  const live = (section: Record<string, unknown>): any =>
    applyLiveHonestWords({ themeCode: LFB, sections: [{ id: "x", enabled: true, ...section }], settings: {}, isPreview: false } as any)
      .sections[0];
  assert.equal(live({ type: "service_features", items: [{ title: "" }] }).enabled, false);
  assert.equal(live({ type: "logo_cloud", logos: [{ name: "", image: "" }] }).enabled, false);
  assert.equal(live({ type: "brand_statement", heading: "", body: "" }).enabled, false);
  assert.equal(live({ type: "social_gallery" }).enabled, false);
  const own = live({ type: "service_features", items: [{ title: "" }, { title: "Pick up in Leeds" }] });
  assert.equal(own.enabled, true);
  assert.deepEqual(own.items, [{ title: "Pick up in Leeds" }]);
});

test("a field value of La Famous is returned as it is", () => {
  assert.equal(resolveLiveFieldValue(LFB, "hero", "hero", "heading", "Complimentary Delivery"), "Complimentary Delivery");
});

test("another theme still gets the honest replacement lines, with its row left on", () => {
  const live = applyLiveHonestProductPageConfig({ ...DEFAULT_PRODUCT_PAGE_CONFIG, trustRowEnabled: true }, false, "motion");
  assert.equal(live.trustRowEnabled, true);
  assert.deepEqual(live.trustRowItems.map((item) => item.label), ["Secure checkout", "Direct support"]);

  const productPage: any = applyLiveHonestWords({
    themeCode: "motion",
    sections: [],
    settings: { productPage: { trustRowEnabled: true, trustRowItems: DEFAULT_PRODUCT_PAGE_CONFIG.trustRowItems } },
    isPreview: false,
  } as any).settings.productPage;
  assert.equal(productPage.trustRowEnabled, true);
  assert.deepEqual(productPage.trustRowItems.map((item: any) => item.label), ["Secure checkout", "Direct support"]);
});
