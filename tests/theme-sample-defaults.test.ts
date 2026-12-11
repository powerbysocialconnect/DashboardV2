import test from "node:test";
import assert from "node:assert/strict";
import { getAllThemes } from "@/lib/themes/registry";
import { buildDefaultThemeConfig, mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { beautyKlubTheme } from "@/themes/beauty-klub/definition";
import { showcase as beautyKlubShowcase } from "@/themes/beauty-klub/showcase";
import { findStorePageFor, resolveSampleLink } from "@/lib/themes/samplePageLinks";

/**
 * Rule (founder, 11 Dec): a fresh store renders like the theme demo, so sample content
 * lives in field defaults the owner can edit or clear. Sample content is fine; fake data
 * is not: no invented reviews, ratings, order or sales counts, discounts or running sale
 * countdowns in any theme's defaults.
 */

const FAKE_DATA: Array<[string, RegExp]> = [
  ["star rating", /[★☆]|\b[1-5](\.\d)?\s*(\/\s*5|out of 5|stars?)\b/i],
  ["review count", /\b\d[\d,.]*\s*(\+\s*)?(reviews?|ratings?)\b/i],
  ["customer quote rating", /\brated\s+\d/i],
  ["order / sales count", /\b\d[\d,.]*\s*(\+\s*)?(orders?|sold|customers|happy customers|bought)\b/i],
  ["discount claim", /\b\d{1,2}\s*%\s*off\b|\bup to\s+\d{1,2}\s*%/i],
];

function strings(value: unknown, path: string, out: Array<[string, string]>) {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) strings(v, `${path}.${k}`, out);
  return out;
}

test("theme defaults may hold sample content but never fake reviews, ratings, counts or discounts", () => {
  const themes = getAllThemes();
  assert.ok(themes.length >= 8);
  const hits: string[] = [];
  for (const def of themes) {
    const { sections } = buildDefaultThemeConfig(def);
    for (const [path, text] of strings(sections, def.code, [])) {
      for (const [kind, re] of FAKE_DATA) if (re.test(text)) hits.push(`${path}: ${kind}: "${text.slice(0, 80)}"`);
    }
    // A sale countdown must not run on a fresh store.
    for (const [path, text] of strings(sections, def.code, [])) {
      if (/\.endsAt$/.test(path) && text.trim()) hits.push(`${path}: countdown end date in defaults`);
    }
  }
  assert.deepEqual(hits, []);
});

test("beauty-klub: a fresh store's footer matches the demo footer", () => {
  const footer = mergeThemeConfigWithDefaults(beautyKlubTheme, null).sections.footer as Record<string, any>;
  const labels = (key: string) => (footer[key] as Array<{ label: string }>).map((l) => l.label);
  assert.deepEqual(labels("menu1Links"), ["Brands", "New Arrivals", "Promotions", "Customer Days"]);
  assert.deepEqual(labels("menu2Links"), ["Delivery", "Return Policy", "Gift Card", "Loyalty Program"]);
  assert.equal(footer.menu3Title, "About the company");
  assert.deepEqual(labels("menu3Links"), ["About Us", "Reviews", "Contacts", "Stores"]);
  assert.equal(footer.showNewsletter, true);
  assert.equal(footer.showApp, true);
  assert.deepEqual(labels("legalLinks"), ["Privacy Policy", "Public Offer", "User Agreement", "Site Map"]);
  assert.equal(footer.showCity, true);
  assert.equal(footer.cityOptions, "London, Manchester, Edinburgh");
  assert.deepEqual(labels("socialLinks"), ["Instagram", "Facebook", "YouTube", "TikTok"]);
  // Brand text falls back to the store name, so the demo only sets brand-specific text.
  assert.equal(footer.brandName, "");
  assert.equal(footer.copyrightText, "");
  assert.equal(footer.newsletterHeading, "");
  assert.deepEqual(Object.keys(beautyKlubShowcase.sections?.footer ?? {}).sort(), ["brandName", "copyrightText", "wordmarkText"]);
});

test("beauty-klub: the rest of a fresh store looks like the demo without fake offers or product data", () => {
  const sections = mergeThemeConfigWithDefaults(beautyKlubTheme, null).sections as Record<string, any>;
  const nav = sections.category_nav;
  assert.deepEqual(
    nav.items.map((l: { label: string }) => l.label),
    ["Brands", "New Arrivals", "Promotions", "Customer Days", "Stores", "Gift Cards", "Sale"]
  );
  assert.equal(nav.highlightLast, true);
  // The demo uses the same menu as a new store.
  assert.equal(beautyKlubShowcase.sections?.category_nav, undefined);

  const banners = sections.countdown_banners.items as Array<Record<string, string>>;
  assert.equal(banners.length, 2);
  for (const b of banners) {
    assert.ok(b.image, "banner image");
    assert.equal(b.url, "/collections/all");
    assert.equal(b.endsAt, "");
  }

  // Offers stay off until the owner turns on a real one; the field keeps neutral text.
  assert.equal(sections.announcement_bar.enabled, false);
  assert.ok(String(sections.announcement_bar.text).trim());
  assert.equal(sections.cart_drawer.promoEnabled, false);
  assert.equal(sections.cart_drawer.deliveryNote, "");

  // No sample product facts: colour dots, size and formula labels come from real options.
  assert.deepEqual(sections.product_card.swatches, []);
  assert.equal(sections.product_card.sizes, "");
  for (const key of ["sizeChip", "formulaLabel", "formulaLabelMobile", "sizeLineValue"]) {
    assert.equal(sections.product_main[key], "", key);
  }

  const acc = sections.product_accordions.items as Array<Record<string, any>>;
  assert.deepEqual(acc.map((a) => a.title), ["Specification", "Review", "Compound", "Application", "Additional information"]);
  assert.equal(acc[0].source, "description");
  for (const a of acc.slice(1)) assert.equal(a.body, "", `${a.title} body`);
  // No placeholder review text anywhere, demo included.
  const demoAcc = (beautyKlubShowcase.sections?.product_accordions?.items ?? []) as Array<Record<string, any>>;
  assert.ok(!demoAcc.some((a) => /reviews will appear/i.test(String(a.body))));
});

test("sample footer links open the store's own page of the same name when it exists", () => {
  const pages = [
    { title: "Shipping", slug: "shipping" },
    { title: "Contact us", slug: "contact" },
    { title: "Privacy", slug: "privacy-policy" },
  ];
  assert.equal(resolveSampleLink({ label: "Delivery", url: "/#footer" }, pages), "/shipping");
  assert.equal(resolveSampleLink({ label: "Contacts", url: "/#footer" }, pages), "/contact");
  assert.equal(resolveSampleLink({ label: "Privacy Policy", url: "/#footer" }, pages), "/privacy-policy");
  // No matching page: the placeholder stays.
  assert.equal(resolveSampleLink({ label: "Gift Card", url: "/#footer" }, pages), "/#footer");
  // A merchant-set link is never changed.
  assert.equal(resolveSampleLink({ label: "Delivery", url: "/pages/my-delivery" }, pages), "/pages/my-delivery");
  assert.equal(findStorePageFor("", pages), null);
});
