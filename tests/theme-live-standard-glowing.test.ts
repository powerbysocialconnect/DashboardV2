import test from "node:test";
import assert from "node:assert/strict";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { resolveCartDrawerConfig } from "@/lib/themes/storefrontConfig";
import { glowingTheme } from "@/themes/glowing/definition";
import { GLOWING_SAMPLE } from "@/themes/glowing/sample";
import * as live from "@/themes/glowing/liveStandard";

/**
 * Live-store standard for glowing (founder rule, 11 Dec): a real store never shows the demo's
 * delivery / returns / press claims or links that lead nowhere, the demo keeps them, and
 * anything the owner edited still renders. Sample social grids and the newsletter belong to
 * the shared fix (fix/live-standard-shared) and are not tested here.
 */

const theme = glowingTheme;
const sample = GLOWING_SAMPLE;
const name = "glowing";
const CLAIM = /free (delivery|shipping)|complimentary|easy returns|uk delivery|as seen in|fast dispatch|dedicated support|quality checked/i;

function freshSections() {
  const cfg = mergeThemeConfigWithDefaults(theme, null).sections as Record<string, any>;
  return theme.editableSections.map((d) => ({ id: d.id, type: d.type, ...cfg[d.id] }));
}

const visibleText = (sections: any[]) =>
  sections
    .filter((s) => s.enabled !== false)
    .map((s) => JSON.stringify(s, (k, v) => (/color|image|panel/i.test(k) ? undefined : v)))
    .join(" ");

{
  test(`${name}: a fresh live store shows no delivery, returns, press or sign-up claims`, () => {
    const fresh = freshSections();
    const out = live.applyLiveSections(fresh, sample, false);
    const text = visibleText(out);
    assert.ok(!CLAIM.test(text), `claim still visible: ${text.match(CLAIM)?.[0]}`);
    for (const type of ["announcement_bar", "service_features", "logo_cloud", "brand_statement"]) {
      const s = out.find((x) => x.type === type);
      if (s) assert.equal(s.enabled, false, `${type} hidden`);
    }
    // The hero, shelves and categories of the theme are untouched.
    for (const type of ["hero", "featured_products"]) assert.equal(out.find((x) => x.type === type)?.enabled, true, type);
  });

  test(`${name}: the demo and editor preview keep every sample`, () => {
    const fresh = freshSections();
    assert.deepEqual(live.applyLiveSections(fresh, sample, true), fresh);
    assert.equal(live.applyLiveSettings({ a: 1 }, true)?.a, 1);
    assert.equal((live.applyLiveSettings({}, true) as any).cartDrawer, undefined);
  });

  test(`${name}: owner-edited values render on a live store`, () => {
    const fresh = freshSections().map((s) => {
      if (s.type === "announcement_bar") return { ...s, text: "Spring sale ends Sunday" };
      if (s.type === "service_features") return { ...s, items: [{ title: "Made in Leeds", subtitle: "Since 2019" }, ...(s.items ?? [])] };
      return s;
    });
    const out = live.applyLiveSections(fresh, sample, false);
    assert.equal(out.find((s) => s.type === "announcement_bar").enabled, true);
    const features = out.find((s) => s.type === "service_features");
    assert.equal(features.enabled, true);
    assert.deepEqual(features.items.map((i: any) => i.title), ["Made in Leeds"]);
  });

  test(`${name}: bag bar only from a real threshold; trust row keeps only the owner's items`, () => {
    // Fresh store: no saved cart/product settings. The theme's sample 60 is never a fallback,
    // so the bar needs the store's own free-over shipping rate.
    const fresh = live.applyLiveSettings(undefined, false, sample) as any;
    const freshCart = resolveCartDrawerConfig(theme, fresh, null, false);
    assert.equal(freshCart.freeDeliveryThreshold, 0);
    assert.equal(fresh.productPage.trustRowEnabled, false);
    assert.deepEqual(fresh.productPage.trustRowItems, []);
    assert.ok(sample.trustRowItems!.some((i) => /easy returns/i.test(i.label)), "sample trust items come from the definition");
    // Unsaved threshold on live still resolves to 0 via resolveCartDrawerConfig; owner-saved threshold is preserved.
    const saved = live.applyLiveSettings(
      { cartDrawer: { freeDeliveryEnabled: true }, productPage: { trustRowEnabled: true, trustRowItems: sample.trustRowItems } },
      false,
      sample
    ) as any;
    const savedCart = resolveCartDrawerConfig(theme, saved, null, false);
    assert.equal(savedCart.freeDeliveryEnabled, true, "a real free-over rate can still drive the bar");
    assert.equal(savedCart.freeDeliveryThreshold, 0);
    assert.equal(saved.productPage.trustRowEnabled, false);
    // Owner choices render.
    const own = live.applyLiveSettings(
      {
        cartDrawer: { freeDeliveryEnabled: true, freeDeliverySource: "theme", freeDeliveryThreshold: 40 },
        productPage: { trustRowEnabled: true, trustRowItems: [{ label: "Easy returns" }, { label: "Made in Leeds" }] },
      },
      false,
      sample
    ) as any;
    const ownCart = resolveCartDrawerConfig(theme, own, null, false);
    assert.equal(ownCart.freeDeliveryThreshold, 40);
    assert.equal(own.productPage.trustRowEnabled, true);
    assert.deepEqual(own.productPage.trustRowItems.map((i: any) => i.label), ["Made in Leeds"]);
  });

  test(`${name}: footer sample links keep only what exists; empty columns go`, () => {
    const col = (def: string) => {
      const f = theme.editableSections.find((s) => s.id === "footer")!.fields.find((x) => x.key === "linkColumns")!;
      return (f.defaultValue as any[]).map((c) => ({
        heading: c[def],
        links: String(c.links)
          .split("\n")
          .map((l) => l.split("|").map((p) => p.trim()))
          .map(([label, href]) => ({ label, href })),
      }));
    };
    const cols = col(name === "glowing" ? "title" : "heading");
    const none = live.liveFooterColumns(cols, [], false);
    assert.deepEqual(
      none.map((c) => c.links.map((l) => l.href)),
      [["/collections/all", "/collections/all"]],
      "only shop links survive without store pages"
    );
    const withPages = live.liveFooterColumns(cols, [{ title: "Contact us", slug: "contact-us" }, { title: "Privacy Policy", slug: "privacy-policy" }], false);
    const hrefs = withPages.flatMap((c) => c.links.map((l) => l.href));
    assert.ok(hrefs.includes("/contact-us") && hrefs.includes("/privacy-policy"), hrefs.join());
    assert.ok(!hrefs.includes("/shipping") && !hrefs.includes("/terms"));
    assert.equal(live.liveFooterColumns(cols, [], true), cols, "demo keeps its sample links");
    // Owner links to missing pages are dropped; web links stay.
    const owner = live.liveFooterColumns([{ heading: "x", links: [{ label: "Gone", href: "/nope" }, { label: "IG", href: "https://instagram.com/x" }] }], [], false);
    assert.deepEqual(owner[0].links.map((l) => l.href), ["https://instagram.com/x"]);
  });

  test(`${name}: footer shop links only when the page exists; site mode has none`, () => {
    const links = [
      { label: "All", href: "/collections/all?sort=newest" },
      { label: "Products", href: "/products" },
      { label: "Search", href: "/search" },
      { label: "Collections", href: "/collections" },
      { label: "Sale", href: "/collections/sale" },
      { label: "Skincare", href: "/collections/skincare" },
      { label: "Bag", href: "/cart" },
    ];
    const kept = (ctx: live.LiveLinkContext) =>
      live.liveFooterColumns([{ links }], [], false, ctx).flatMap((c) => c.links.map((l) => l.label));
    assert.deepEqual(kept({}), ["All", "Bag"], "no /products, /search or bare /collections route; no sale, no category");
    assert.deepEqual(kept({ hasSale: true, categorySlugs: ["Skincare"] }), ["All", "Sale", "Skincare", "Bag"]);
    assert.deepEqual(kept({ isSiteMode: true, hasSale: true, categorySlugs: ["skincare"] }), [], "a site-mode store has no shop pages");
    assert.equal(live.hasSaleProduct([{ price: 10, compare_at_price: 12 }]), true);
    assert.equal(live.hasSaleProduct([{ price: 10, compare_at_price: 10 }, { price: 5, compare_at_price: null }]), false);
  });

  test(`${name}: every published footer page appears once, even with no matching sample label`, () => {
    const cols = [{ title: "Help", links: [{ label: "Contact", href: "/contact" }] }];
    const out = live.appendUnlinkedFooterPages(cols, [
      { title: "Contact", slug: "contact" },
      { title: "Our story", slug: "our-story" },
      { title: "Our story", slug: "/our-story/" },
    ]);
    assert.equal(out.length, 2);
    assert.deepEqual(out[1], { links: [{ label: "Our story", href: "/our-story" }] });
    assert.equal(live.appendUnlinkedFooterPages(cols, [{ title: "Contact", slug: "contact" }]), cols, "nothing new: unchanged");
    assert.equal(live.appendUnlinkedFooterPages([], [{ title: "Terms", slug: "terms" }]).length, 1, "pages show with no sample columns left");
  });

  test(`${name}: the sample brand statement is not shown as the owner's claim`, () => {
    const fresh = freshSections();
    const statement = () => fresh.find((s) => s.type === "brand_statement");
    assert.ok(statement(), "theme has a brand statement");
    assert.ok(sample.brandStatements!.some((b) => /small-batch formulas/i.test(b.body)), "sample comes from the definition");
    const pick = (sections: any[]) => live.applyLiveSections(sections, sample, false).find((s) => s.type === "brand_statement");
    assert.equal(pick(fresh).enabled, false, "untouched: hidden");
    const withHeading = fresh.map((s) => (s.type === "brand_statement" ? { ...s, heading: "Made by two sisters in Leeds" } : s));
    assert.deepEqual([pick(withHeading).enabled, pick(withHeading).body], [true, ""], "owner heading kept, sample body dropped");
    const own = fresh.map((s) => (s.type === "brand_statement" ? { ...s, body: "Vegan, cruelty-free, made to order." } : s));
    assert.equal(pick(own).body, "Vegan, cruelty-free, made to order.");
    assert.equal(pick(own).enabled, true);
    assert.equal(live.applyLiveSections(fresh, sample, true).find((s) => s.type === "brand_statement").enabled, true, "demo keeps it");
  });

  test(`${name}: sample defaults do not carry fake review, rating or sale claims`, () => {
    const text = visibleText(freshSections());
    assert.ok(!/[★☆]|\d+\s*reviews?|\d+\s*%\s*off|rated \d/i.test(text));
  });
}


