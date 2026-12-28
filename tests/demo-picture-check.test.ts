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
import { stallInitials, untouchedStallMark } from "../lib/stalls/initialMark";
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

// ── The demo seller's own details never pass for a real seller's ───────────────────────────────

/** Names and initials of demo people and brands that must never reach a buyer on a real stall. */
const DEMO_PEOPLE = /\b(Maia|Keira)\b|>VA<|>JC</;
const LETTERED_MARKS = /seller-monogram|rose-and-ribbon-mark|maia-initial|vesper-assembly-mark/;
const stallThemes = themes.filter((t) => (t as any).stallSample);

/** A stall theme's whole page, as a buyer of "Oak Lane" (or a visitor of the public demo) gets it. */
async function stallPage(theme: any, opts: { live: boolean; item?: boolean; profile?: Record<string, unknown>; stall?: Record<string, unknown>; logo?: string }) {
  const { default: Layout } = await import(`@/themes/${theme.code}/Layout`).then((m) => ({ default: m.default ?? Object.values(m).find((v) => typeof v === "function") }));
  const { PathnameContext, SearchParamsContext } = await import("next/dist/shared/lib/hooks-client-context.shared-runtime");
  const config = buildDefaultThemeConfig(getThemeByCode(theme.code)!);
  const sections = Object.entries(config.sections).map(([id, values]) => ({ id, type: getThemeByCode(theme.code)!.editableSections.find((d) => d.id === id)?.type, ...values, ...(id === "profile" ? opts.profile : {}) }));
  const stall = {
    currency: "GBP", buyerProtection: true, acceptsOffers: true, trader: false, open: true, bio: "", subdomain: "oak", location: "",
    shipping: { services: [], freeOverMinor: null }, sales: [], maxPinned: 1, canHideBranding: true, socials: { items: [], shape: "round" }, ...opts.stall,
  };
  const store = opts.live
    ? { id: "s1", name: "Oak Lane", subdomain: "oak", currency: "GBP", logo_url: opts.logo ?? null, stall }
    : { id: "demo-stall", name: "Sample stall", subdomain: "demo", currency: "GBP", logo_url: null, stallDemoBase: `/stalls/${theme.code}` };
  const products = opts.live ? [{ id: "p1", handle: "blue-cup", name: "Blue cup", price: 12, status: "active", stock: 3, images: ["/cup.webp"], is_pinned: true }] : [];
  const page = React.createElement(Layout as any, { themeCode: theme.code, settings: config.tokens, sections, store, products, categories: [], isPreview: !opts.live });
  return renderToStaticMarkup(
    React.createElement(PathnameContext.Provider, { value: opts.item ? "/product/blue-cup" : "/" },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams() as never }, page)));
}

test("no real stall shows a demo person's name, initials or town, on its home or item page", async () => {
  assert.ok(stallThemes.length >= 14, `only ${stallThemes.length} stalls checked`);
  for (const theme of stallThemes as any[]) {
    for (const item of [false, true]) {
      const html = await stallPage(theme, { live: true, item });
      const where = `${theme.code} ${item ? "item" : "home"}`;
      assert.ok(html.includes("Oak Lane"), `${where} rendered`);
      if (item) assert.ok(html.includes("Blue cup"), `${where} shows the item`);
      assert.doesNotMatch(html, DEMO_PEOPLE, where);
      assert.doesNotMatch(html, LETTERED_MARKS, where);
      assert.ok(!html.includes(theme.stallSample.location), `${where} shows the demo town`);
      assert.ok(!namesDemoBrand(html.replace(/<[^>]*>/g, " "), theme.stallSample.stallName), `${where} names the demo stall`);
    }
  }
});

test("the public demos keep their own seller, mark and town", async () => {
  for (const theme of stallThemes as any[]) {
    const html = await stallPage(theme, { live: false });
    assert.ok(html.includes(theme.stallSample.location), `${theme.code} town`);
    assert.ok(html.includes(theme.stallSample.avatarImage), `${theme.code} mark`);
  }
  const page = (code: string) => stallPage(getThemeByCode(code), { live: false });
  assert.match(await page("rose-reverie"), /Maia/);
  assert.match(await page("noir-editorial"), /styled by Keira/);
  assert.match(await page("noir-editorial"), />VA</);
});

test("lettered marks take the stall's own initials in the same look", async () => {
  const mark = async (code: string) => decodeURIComponent((await stallPage(getThemeByCode(code), { live: true })).match(/data:image\/svg\+xml,[^"]+/)?.[0] ?? "");
  assert.match(await mark("bubblegum-pop"), />OL<\/text>/);
  assert.match(await mark("noir-editorial"), />OL<\/text>/);
  assert.match(await mark("velvet-blush"), />O<\/text>/);
  assert.match(await mark("rose-reverie"), />O<\/text>/);
  assert.match(await stallPage(getThemeByCode("noir-editorial"), { live: true }), /ne-hero-watermark"[^>]*>OL</);
  assert.deepEqual(["The Oak Lane", "Rose & Ribbon", "Élan", "&"].map((n) => stallInitials(n)), ["OL", "RR", "É", ""]);
});

test("a stall theme's sample marks with letters all have an own-initials version", async () => {
  const fs = await import("node:fs");
  for (const theme of stallThemes as any[]) {
    const src: string = theme.stallSample.avatarImage;
    if (!src.endsWith(".svg") || !/<text/.test(fs.readFileSync(`public${src}`, "utf8"))) continue;
    assert.match(untouchedStallMark({ sampleAvatar: src, name: "Oak Lane", isSample: false }), /^data:image/, theme.code);
  }
});

test("a demo seller's photo gives way to the stall's initials, then to the owner's own photo", async () => {
  // Any photo (not a drawn mark) used as a demo seller's picture must have an own-initials version.
  const photos = (stallThemes as any[]).filter((t) => !t.stallSample.avatarImage.endsWith(".svg"));
  assert.deepEqual(photos.map((t) => t.code).sort(), ["replay-rack", "static-fm"]);
  const pictures = (html: string) =>
    [...html.matchAll(/<div class="pc-stall-avatar"><img[^>]*src="([^"]+)"|<img(?=[^>]*pc-stall-seller-avatar)[^>]*src="([^"]+)"/g)].map((m) => decodeURIComponent(m[1] ?? m[2]));
  for (const theme of photos) {
    const portrait: string = theme.stallSample.avatarImage;
    for (const item of [false, true]) {
      const where = `${theme.code} ${item ? "item" : "home"}`;
      // A new stall, with the picture field untouched, saved empty, or saved with the sample in it.
      for (const profile of [{}, { avatarImage: "" }, { avatarImage: portrait }]) {
        const html = await stallPage(theme, { live: true, item, profile });
        assert.ok(!html.includes(portrait), `${where} shows the demo person`);
        if (profile.avatarImage === "") continue; // An emptied picture keeps the theme's plain letter.
        assert.ok(pictures(html).length > 0, `${where} has a seller picture`);
        for (const src of pictures(html)) assert.match(src, /^data:image\/svg\+xml,.*>OL<\/text>/, where);
      }
      for (const own of [{ profile: { avatarImage: "/mine.webp" } }, { logo: "/mine.webp" }]) {
        const html = await stallPage(theme, { live: true, item, ...own });
        assert.ok(pictures(html).length > 0 && pictures(html).every((src) => src === "/mine.webp"), `${where} own photo`);
      }
    }
    const demo = await stallPage(theme, { live: false });
    assert.deepEqual([...new Set(pictures(demo))], [portrait], `${theme.code} demo`);
    const field = theme.editableSections.find((s: any) => s.id === "profile").fields.find((f: any) => f.key === "avatarImage");
    assert.deepEqual([field.type, field.defaultValue], ["image", portrait], `${theme.code} field stays editable`);
  }
});

test("what the owner types about themselves always wins, and an emptied line stays empty", async () => {
  for (const theme of stallThemes as any[]) {
    const typed = await stallPage(theme, { live: true, profile: { location: "Hull", bio: "Made by me.", avatarImage: "/mine.webp" } });
    for (const own of ["Hull", "Made by me.", "/mine.webp"]) assert.ok(typed.includes(own), `${theme.code} ${own}`);
    const fromSettings = await stallPage(theme, { live: true, stall: { location: "Leith", bio: "From my settings." }, logo: "/logo.webp" });
    for (const own of ["Leith", "From my settings.", "/logo.webp"]) assert.ok(fromSettings.includes(own), `${theme.code} ${own}`);
    const emptied = await stallPage(theme, { live: true, profile: { location: "", bio: "" } });
    assert.ok(!emptied.includes(theme.stallSample.location) && !emptied.includes(theme.stallSample.bio), `${theme.code} emptied`);
  }
  const rose = await stallPage(getThemeByCode("rose-reverie"), { live: true, item: true, profile: { sellerName: "Bea" } });
  assert.match(rose, /Sold by Bea/);
  const noir = (profile: Record<string, unknown>) => stallPage(getThemeByCode("noir-editorial"), { live: true, profile });
  assert.match(await noir({ heroWatermark: "ZZ" }), /ne-hero-watermark"[^>]*>ZZ</);
  assert.doesNotMatch(await noir({ heroWatermark: "" }), /ne-hero-watermark/);
  assert.match(await noir({}), /Going-out fashion\.</);
});
