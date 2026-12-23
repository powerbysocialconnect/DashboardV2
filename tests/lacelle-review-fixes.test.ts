import test from "node:test";
import assert from "node:assert/strict";
import { lacelleTheme } from "../themes/lacelle/definition";
import { showcase } from "../themes/lacelle/showcase";
import { applyLiveHonestWords, SAFE_NEUTRAL_DEFAULTS } from "../lib/themes/liveHonestWords";
import { resolveNewsletterFormConfig } from "../lib/themes/newsletterTarget";

test("Lacelle live store product accordion rows contain no owner notes", () => {
  const defaultSections = lacelleTheme.editableSections.map((sec) => ({
    id: sec.id,
    type: sec.type,
    ...Object.fromEntries(sec.fields.map((f) => [f.key, f.defaultValue])),
  }));
  const live = applyLiveHonestWords({
    themeCode: "lacelle",
    sections: defaultSections,
    settings: {},
  });
  const pdp = live.sections.find((s) => s.id === "product_page");
  assert.ok(pdp, "product_page section exists");
  const rows = Array.isArray(pdp.rows) ? (pdp.rows as Array<{ rowText?: string }>) : [];
  assert.equal(rows.length, 0, "live store starts with empty product rows (no owner notes)");
  const joined = JSON.stringify(pdp);
  assert.ok(!/list the fibre/i.test(joined), "no fibre owner prompt");
  assert.ok(!/add your store delivery/i.test(joined), "no delivery owner prompt");
  assert.ok(!/sample copy/i.test(joined), "no sample copy on live store");
});

test("Lacelle newsletter uses real action config and removes fake thank-you", () => {
  const nl = lacelleTheme.editableSections.find((s) => s.id === "newsletter");
  assert.ok(nl, "newsletter section exists");
  const keys = nl.fields.map((f) => f.key);
  assert.ok(keys.includes("newsletterAction"));
  assert.ok(!keys.includes("successText"));
  assert.ok(!keys.includes("errorText"));
  assert.equal(SAFE_NEUTRAL_DEFAULTS.has("thank you for signing up."), false);

  const liveNoUrl = resolveNewsletterFormConfig({}, false);
  assert.equal(liveNoUrl.closed, true);
  assert.equal(liveNoUrl.action, undefined);

  const liveWithUrl = resolveNewsletterFormConfig({ newsletterAction: "https://example.com/subscribe" }, false);
  assert.equal(liveWithUrl.closed, false);
  assert.equal(liveWithUrl.action, "https://example.com/subscribe");
});

test("Lacelle showcase matches demo Silk Straight and includes journal posts", () => {
  const silk = showcase.products.find((p) => p.extra?.handle === "silk-straight");
  assert.ok(silk, "Silk Straight exists");
  assert.equal(silk.price, 68);
  assert.equal(silk.description, "A sleek, natural-black finish with movement from root to tip.");
  const defaults = silk.extra?.defaultOptions as Record<string, string>;
  assert.equal(defaults.Texture, "Straight");
  assert.equal(defaults.Length, "24 in");
  assert.equal(defaults["Number of bundles"], "1");
  const variants = silk.extra?.variants as Array<{ stock: number; options: Record<string, string> }>;
  assert.ok(variants.some((v) => v.options.Length === "30 in" && v.stock === 0), "30 in length is sold out");
  assert.ok(variants.some((v) => v.options.Length === "24 in" && v.stock > 0), "24 in length is in stock");
  assert.ok(Array.isArray(showcase.posts) && showcase.posts.length >= 1, "showcase includes sample blog posts");
});

test("Lacelle definition matches demo structure and owner settings", () => {
  const studio = lacelleTheme.editableSections.find((s) => s.id === "studio_social");
  assert.ok(studio);
  assert.ok(!studio.fields.some((f) => f.key === "image3"), "studio phone has two photos only");

  const tokenKeys = (lacelleTheme.editableTokens ?? []).map((t) => t.key);
  assert.ok(tokenKeys.includes("lacelle_accentSoft"), "soft pink token exists");

  const hero = lacelleTheme.editableSections.find((s) => s.id === "hero");
  assert.ok(hero?.fields.some((f) => f.key === "imageMobile"));
  assert.ok(hero?.fields.some((f) => f.key === "imagePosition"));

  const strip = lacelleTheme.editableSections.find((s) => s.id === "marquee_strip");
  assert.ok(strip?.fields.some((f) => f.key === "animate"));

  const shop = lacelleTheme.editableSections.find((s) => s.id === "shop_page");
  assert.ok(shop?.fields.some((f) => f.key === "showSort"));
  assert.ok(shop?.fields.some((f) => f.key === "perPage"));
  assert.ok(shop?.fields.some((f) => f.key === "columnsMobile"));

  const footer = lacelleTheme.editableSections.find((s) => s.id === "footer");
  assert.ok(footer?.fields.some((f) => f.key === "paymentLogos"));
  assert.ok(footer?.fields.some((f) => f.key === "paymentLabel"));
  assert.equal(footer?.fields.find((f) => f.key === "copyrightText")?.defaultValue, "© {year} {store name}");

  const card = lacelleTheme.editableSections.find((s) => s.id === "product_card");
  assert.ok(card, "product_card section exists");
  assert.ok(card.fields.some((f) => f.key === "showSecondPhoto"));
  assert.ok(card.fields.some((f) => f.key === "imageShape"));
});
