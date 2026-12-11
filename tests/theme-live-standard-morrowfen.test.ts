import test from "node:test";
import assert from "node:assert/strict";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { resolveCartDrawerConfig } from "@/lib/themes/storefrontConfig";
import { morrowfenTheme } from "@/themes/morrowfen/definition";
import { MORROWFEN_SAMPLE } from "@/themes/morrowfen/sample";
import * as live from "@/themes/morrowfen/liveStandard";

/**
 * Live-store standard for morrowfen (founder rule, 11 Dec): a real store never shows the demo's
 * delivery / returns / press / social / sign-up claims or links that lead nowhere, the demo
 * keeps them, and anything the owner edited still renders.
 */

const theme = morrowfenTheme;
const sample = MORROWFEN_SAMPLE;
const name = "morrowfen";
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
    for (const type of ["announcement_bar", "service_features", "logo_cloud"]) {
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

  test(`${name}: bag and product-page promises never fall back to sample copy on live`, () => {
    // The sample threshold is zeroed so only a real free-over rate (or an owner's own
    // "theme" threshold) shows the bar; the owner can still switch it on.
    const off = live.applyLiveSettings(undefined, false) as any;
    const offCart = resolveCartDrawerConfig(theme, off, null, false);
    assert.equal(offCart.freeDeliveryThreshold, 0);
    assert.equal(off.productPage.trustRowEnabled, false);
    const shipped = live.applyLiveSettings({ cartDrawer: { freeDeliverySource: "shipping_rates" } }, false) as any;
    const shippedCart = resolveCartDrawerConfig(theme, shipped, null, false);
    assert.equal(shippedCart.freeDeliveryThreshold, 0, "sample amount never used");
    const own = live.applyLiveSettings({ cartDrawer: { freeDeliverySource: "theme", freeDeliveryThreshold: 40 }, productPage: { trustRowEnabled: true } }, false) as any;
    const ownCart = resolveCartDrawerConfig(theme, own, null, false);
    assert.equal(ownCart.freeDeliveryThreshold, 40);
    assert.equal(own.productPage.trustRowEnabled, true, "owner can turn it on");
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
    const cols = col("heading");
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

  test(`${name}: sample defaults do not carry fake review, rating or sale claims`, () => {
    const text = visibleText(freshSections());
    assert.ok(!/[★☆]|\d+\s*reviews?|\d+\s*%\s*off|rated \d/i.test(text));
  });

  test(`${name}: footer links target pages that exist`, () => {
    const check = (href: string, ctx?: live.LiveLinkContext) =>
      Boolean(live.liveFooterLink({ label: "x", href }, [], ctx));
    // Real shop routes only.
    for (const href of ["/cart", "/wishlist", "/product/tee", "/collections/all"]) assert.ok(check(href), href);
    for (const href of ["/products", "/search", "/collections", "/collections/sale", "/collections/unknown"]) {
      assert.ok(!check(href), `dead link dropped: ${href}`);
    }
    // Sale page only when a product is actually on sale; a real category slug is fine.
    assert.ok(check("/collections/sale", { hasSale: true }));
    assert.ok(check("/collections/outerwear", { categorySlugs: ["outerwear"] }));
    // A site-mode store has no shop routes.
    assert.ok(!check("/collections/all", { isSiteMode: true }));
    assert.ok(check("https://example.com/x"), "external links always stay");
    assert.ok(!live.hasSaleProduct([{ price: 10, compare_at_price: 10 }]));
    assert.ok(live.hasSaleProduct([{ price: 10, compare_at_price: 20 }]));
  });

  test(`${name}: every published footer page appears once`, () => {
    const cols = [{ heading: "Help", links: [{ label: "Contact", href: "/contact" }] }];
    const out = live.appendUnlinkedFooterPages(cols, [
      { title: "Contact", slug: "contact" },
      { title: "Privacy", slug: "privacy" },
      { title: "Privacy again", slug: "/privacy/" },
    ]) as { links: { label: string; href: string }[] }[];
    assert.equal(out.length, 2);
    assert.deepEqual(out[1].links.map((l) => l.href), ["/privacy"], "no duplicate of a linked page or of itself");
  });
}


test("morrowfen: sample banner copy naming a product the store lacks is blanked; categories borrow product photos", () => {
  const fresh = freshSections();
  const banner = live.applyLiveSections(fresh, sample, false).find((s) => s.type === "promotional_banner");
  assert.equal(banner.description, "");
  assert.ok(banner.heading, "heading stays");
  const cats = live.withCategoryImages(
    [{ id: "a", image_url: null }, { id: "b", image_url: "own.jpg" }, { id: "c" }],
    [{ image_url: "p1.jpg", category_id: "a" }, { image_url: "p2.jpg", product_categories: [{ category_id: "z" }] }]
  );
  assert.deepEqual(cats.map((c) => c.image_url), ["p1.jpg", "own.jpg", undefined]);
  const fromArray = live.withCategoryImages<{ id: string; image_url?: string | null }>([{ id: "d" }], [{ image_urls: ["p4.jpg", ""], category_id: "d" }]);
  assert.equal(fromArray[0].image_url, "p4.jpg");
});

test("morrowfen: a live store draws only categories that have a real photo", () => {
  const cats = [{ id: "a", image_url: null }, { id: "b", image_url: "own.jpg" }, { id: "c" }];
  const products = [{ image_url: "p1.jpg", category_id: "a" }];
  assert.deepEqual(live.liveReadyCategories(cats, products, false).map((c) => c.id), ["a", "b"]);
  assert.deepEqual(live.liveReadyCategories(cats, products, true).map((c) => c.id), ["a", "b", "c"]);
});

