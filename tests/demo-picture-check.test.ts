/** The founder's picture check of 28 Dec 2026: a new store, website or stall matches its demo; only the brand name differs. */
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getAllThemes, getThemeByCode } from "../lib/themes/registry";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import { loadThemeDemoPayload } from "../lib/themes/seedDemoContent";
import { namesDemoBrand, withoutDemoBrand } from "../lib/themes/demoBrand";
import { applyShowcase } from "../lib/themes/showcase";
import { buildThemeFixture } from "./themes/fixture";
import { sampleMoreItems, samplePinnedFacts, toStallItem } from "../lib/stalls/item";
import { ThemeFrame } from "../components/themes/shared/ThemeFrame";
import { NewsletterSection } from "../components/themes/sections/newsletter";
import { showcase as onyxRow } from "../themes/onyx-row/showcase";
import { showcase as beautyKlub } from "../themes/beauty-klub/showcase";
import { resolveContent as groundwork } from "../themes/groundwork/content";
import { resolveContent as fold } from "../themes/fold/content";
import { resolveContent as painter } from "../themes/painter/content";
import { resolveContent as plumber } from "../themes/plumber/content";

const themes = getAllThemes().filter((t) => t.code !== "la-famous-boutique" && t.code !== "shop-base");
const showcaseOf = async (code: string) => {
  try {
    return (await import(`@/themes/${code}/showcase`)).showcase;
  } catch {
    return null;
  }
};
const brandOf = async (theme: any): Promise<string> => theme.stallSample?.stallName || (await showcaseOf(theme.code))?.storeName || "";

/** Every line of words in a value, with where it sits. */
function words(value: unknown, path = ""): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) => words(v, path ? `${path}.${key}` : key));
}

// Fields whose untouched sample shows the store's own name instead (or, for contact and social samples, nothing).
const OWN_NAME = /^(header|footer|profile)\.(logoText|wordmarkText|brandName|stallName|heroTitle|heroKicker|copyright|copyrightText)$/;
const CONTACT = /(email|handle|displayUrl|shareUrl)$/i;
const WEBSITES: Record<string, (stored: undefined, ctx: any) => unknown> = { groundwork, fold, painter, plumber };

test("no theme gives a new store, website or stall content that names its demo brand", async () => {
  const leaks: string[] = [];
  let brands = 0;
  for (const theme of themes) {
    const brand = await brandOf(theme);
    if (!brand) continue;
    brands++;
    const check = (from: string, value: unknown, skip = (_path: string) => false) => {
      for (const [path, line] of words(value)) {
        if (!skip(path) && namesDemoBrand(line, brand)) leaks.push(`${theme.code} ${from} ${path}: ${line.slice(0, 80)}`);
      }
    };
    const { themeCode: _code, ...payload } = ((await loadThemeDemoPayload(theme.code)) ?? {}) as Record<string, unknown>;
    check("seeded", payload, (path) => /(^|\.)(id|slug|sku|seedKey)$/.test(path));
    const own = WEBSITES[theme.code];
    if (own) check("page", own(undefined, { isPreview: false, store: { name: "Oak Lane" } }), (path) => CONTACT.test(path));
    else check("default", buildDefaultThemeConfig(getThemeByCode(theme.code)!).sections, (path) => OWN_NAME.test(path) || CONTACT.test(path));
  }
  assert.ok(brands >= 35, `only ${brands} brands checked`);
  assert.deepEqual(leaks, []);
});

test("the brand check reads words, not file paths, and takes the initials out with the name", () => {
  assert.equal(namesDemoBrand("© 2026 beauty klub", "Beauty Klub"), true);
  assert.equal(namesDemoBrand("/themes/beauty-klub/hero.webp", "Beauty Klub"), false);
  assert.equal(namesDemoBrand("A foldable chair", "Fold"), false);
  assert.deepEqual(withoutDemoBrand({ header: { wordmarkText: "beauty klub", monogramFirst: "b", note: "Hello" } }, "Beauty Klub"), { header: { note: "Hello" } });
});

test("Beauty Klub's demo keeps its own brand and links only to pages a new store has", async () => {
  assert.match(JSON.stringify(beautyKlub.sections), /beauty klub/i);
  assert.deepEqual([beautyKlub.headerPages, beautyKlub.footerPages], [[], []]);
  const fs = await import("node:fs");
  const list = fs.readFileSync("themes/beauty-klub/shared.tsx", "utf8").match(/const STARTER_PAGES = (\[[^\]]+\])/)![1];
  const slugs = (getThemeByCode("beauty-klub") as any).starterPages.map((title: string) => title.toLowerCase().replace(/\s+/g, "-"));
  assert.deepEqual(JSON.parse(list), slugs);
});

test("Onyx Row's demo lists the pages a new store starts with, and no FAQ", () => {
  const titles = applyShowcase(buildThemeFixture(), onyxRow).footerPages.map((p: any) => p.title);
  assert.deepEqual(titles, ["Delivery", "Return Policy", "Contact", "About"]);
});

test("a new stall's pinned item has the demo's photos, details and offer rule", async () => {
  let stalls = 0;
  for (const theme of themes) {
    const sample = theme.stallSample as any;
    const pinned = sample && (await loadThemeDemoPayload(theme.code))?.pinnedProduct;
    if (!pinned) continue;
    stalls++;
    const photos = sample.pinnedGallery?.length ? sample.pinnedGallery : [sample.pinnedImage];
    assert.deepEqual([pinned.image, ...(pinned.gallery ?? [])], photos, theme.code);
    assert.deepEqual(pinned.extra?.item_facts ?? [], samplePinnedFacts(sample), theme.code);
    assert.equal(pinned.extra?.accept_offers, sample.acceptOffers !== false, theme.code);
  }
  assert.ok(stalls >= 10, `only ${stalls} stalls checked`);
});

test("a sample item's detail rows are the demo's rows, without an extra Size", () => {
  const facts = [{ label: "Format", value: "12 inch LP" }, { label: "Pressing", value: "First" }];
  const row = { id: "1", name: "LP", price: 20, size_label: "12 inch LP", condition: "First", item_facts: facts };
  assert.deepEqual(toStallItem({ ...row, is_demo: true } as any).facts, facts);
});

test("editor-only hints stay in the editor: the public demo shows none", () => {
  const html = (isShowcase: boolean) =>
    renderToStaticMarkup(
      React.createElement(ThemeFrame, { themeCode: "core", isPreview: true, store: { id: "s1", name: "Mine", isShowcase }, products: [], categories: [] } as never,
        React.createElement(NewsletterSection as any, { settings: { heading: "News", newsletterAction: "https://example.com/join" } })));
  assert.match(html(false), /Preview only/);
  assert.doesNotMatch(html(true), /Preview only/);
  assert.match(html(true), /News/);
});

test("\"More from this stall\" is the same on the demo and on a new stall", async () => {
  let stalls = 0;
  for (const theme of themes) {
    const sample = theme.stallSample as any;
    if (!sample?.items?.length || !sample.pinnedTitle || sample.pinnedDigital) continue;
    stalls++;
    const payload = await loadThemeDemoPayload(theme.code);
    const seeded = (payload?.products ?? [])
      .map((p) => ({ title: p.name, postage: p.extra?.postage_price, sold: p.extra?.stock === 0 }))
      .sort((a, b) => Number(a.sold) - Number(b.sold))
      .slice(0, 3);
    const demo = sampleMoreItems(sample, sample.items as any[]).map((m) => ({ title: m.title, postage: m.postage, sold: m.sold === true }));
    assert.deepEqual(demo, seeded, theme.code);
    assert.equal(payload?.pinnedProduct?.extra?.postage_service ?? "", sample.pinnedPostageService ?? "", theme.code);
  }
  assert.ok(stalls >= 10, `only ${stalls} stalls checked`);
});
