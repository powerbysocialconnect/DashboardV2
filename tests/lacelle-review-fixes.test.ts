import test from "node:test";
import assert from "node:assert/strict";
import { lacelleTheme } from "../themes/lacelle/definition";
import { showcase } from "../themes/lacelle/showcase";
import { applyLiveHonestWords, SAFE_NEUTRAL_DEFAULTS } from "../lib/themes/liveHonestWords";
import { resolveNewsletterFormConfig } from "../lib/themes/newsletterTarget";
import { latestPostsView } from "../lib/blog/latestPosts";
import { toCheckoutItem } from "../lib/commerce/cartLine";
import { hasVariants, isSoldOut, resolvePrice } from "../lib/commerce/productUtils";
import { optionGroups, variantsWith } from "../components/themes/repvale-kit/options";
import {
  buildLacelleBagLine,
  clampProductQuantity,
  isOptionValueInStock,
  startingPickFor,
  variantForPick,
} from "../components/themes/lacelle-kit/bagLine";

function toRuntimeProduct(sp: (typeof showcase.products)[number], id = "prod-1") {
  return {
    id,
    name: sp.name,
    description: sp.description ?? "",
    price: sp.price,
    stock: 10,
    image_urls: [sp.image, ...(sp.gallery ?? [])],
    images: [sp.image, ...(sp.gallery ?? [])],
    is_active: true,
    ...sp.extra,
  };
}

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
  assert.equal(liveNoUrl.closed, false);
  assert.equal(liveNoUrl.action, undefined);

  const liveWithUrl = resolveNewsletterFormConfig({ newsletterAction: "https://example.com/subscribe" }, false);
  assert.equal(liveWithUrl.closed, false);
  assert.equal(liveWithUrl.action, "https://example.com/subscribe");
});

test("Lacelle showcase matches demo wordmark, menu, Silk Straight (30 in available) and real product_variants", () => {
  assert.equal(showcase.storeName, "lacelle");
  assert.deepEqual(
    showcase.headerPages?.map((p) => [p.title, p.href]),
    [
      ["Home", "/"],
      ["Shop", "/collections/all"],
      ["Contact", "/contact"],
    ]
  );

  const silkRaw = showcase.products.find((p) => p.extra?.handle === "silk-straight");
  assert.ok(silkRaw, "Silk Straight exists");
  const silk = toRuntimeProduct(silkRaw, "showcase-prod-1");
  assert.equal(silk.price, 68);
  assert.equal(silk.description, "A sleek, natural-black finish with movement from root to tip.");
  assert.equal(hasVariants(silk), true);

  const groups = optionGroups(silk);
  assert.deepEqual(
    groups.map((g) => g.name),
    ["Texture", "Length", "Number of bundles"]
  );

  const defaultPick = startingPickFor(silk);
  const defaultVariant = variantForPick(silk, defaultPick);
  assert.ok(defaultVariant, "default variant resolves from product_variants");
  assert.equal(resolvePrice(silk, defaultVariant), 68);
  assert.equal(isSoldOut(silk, defaultVariant), false);

  // 30 in is available in the demo
  const lengthGroup = groups.find((g) => g.name === "Length")!;
  const thirtyIn = lengthGroup.values.find((v) => v.value === "30 in")!;
  assert.equal(isOptionValueInStock(silk, defaultPick, lengthGroup, thirtyIn.id), true);

  // Changing length and bundle count updates price
  const bundleGroup = groups.find((g) => g.name === "Number of bundles")!;
  const threeBundles = bundleGroup.values.find((v) => v.value === "3")!;
  const picked30x3 = { ...defaultPick, [lengthGroup.id]: thirtyIn.id, [bundleGroup.id]: threeBundles.id };
  const variant30x3 = variantForPick(silk, picked30x3);
  assert.ok(variant30x3);
  assert.ok(resolvePrice(silk, variant30x3) > 68, "price changes when options change");

  // Deep Curl Set is sold out across real product_variants
  const deepCurlRaw = showcase.products.find((p) => p.extra?.handle === "deep-curl-set");
  assert.ok(deepCurlRaw);
  const deepCurl = toRuntimeProduct(deepCurlRaw, "showcase-prod-3");
  const dcPick = startingPickFor(deepCurl);
  const dcVariant = variantForPick(deepCurl, dcPick);
  assert.ok(dcVariant);
  assert.equal(isSoldOut(deepCurl, dcVariant), true);

  assert.ok(Array.isArray(showcase.posts) && showcase.posts.length >= 1, "showcase includes sample blog posts");
});

test("Lacelle bag line matches shared checkout input shape and clamps quantity", () => {
  const silkRaw = showcase.products.find((p) => p.extra?.handle === "silk-straight")!;
  const silk = toRuntimeProduct(silkRaw, "prod-silk");
  const pick = startingPickFor(silk);
  const variant = variantForPick(silk, pick)!;

  const line = buildLacelleBagLine(silk, variant, { quantity: 120 });
  assert.equal(line.id, variant.id);
  assert.equal(line.product_id, "prod-silk");
  assert.equal(line.variant_id, variant.id);
  assert.equal(line.variant_name, "Straight / 24 in / 1");
  assert.deepEqual(line.variant_selections, {
    Texture: "Straight",
    Length: "24 in",
    "Number of bundles": "1",
  });
  assert.equal(line.price, 68);
  assert.equal(line.quantity, 8, "quantity clamped to variant stock");
  assert.ok(line.image);

  assert.equal(clampProductQuantity(150, 500), 99, "quantity clamped to 99 max");
  assert.equal(clampProductQuantity(0, 10), 1, "quantity clamped to 1 min");

  const checkoutItem = toCheckoutItem(line);
  assert.deepEqual(checkoutItem, {
    productId: "prod-silk",
    variantId: variant.id,
    quantity: 8,
  });

  // Sold-out / missing combination handling with product_variants
  const missingComboVariant = variantsWith(silk, { "ss-g-length": "does-not-exist" })[0] ?? null;
  assert.equal(missingComboVariant, null);
});

test("Lacelle definition matches demo structure, owner settings, radius values and buttonLooks", () => {
  const studio = lacelleTheme.editableSections.find((s) => s.id === "studio_social");
  assert.ok(studio);
  assert.ok(!studio.fields.some((f) => f.key === "image3"), "studio phone has two photos only");

  const tokenKeys = (lacelleTheme.editableTokens ?? []).map((t) => t.key);
  assert.ok(tokenKeys.includes("lacelle_accentSoft"), "soft pink token exists");

  const radius = (lacelleTheme.editableTokens ?? []).find((t) => t.key === "radius");
  assert.ok(radius);
  assert.equal(radius.defaultValue, "0");
  assert.deepEqual(
    radius.options?.map((o) => o.value),
    ["0", "2", "4"]
  );

  assert.equal(lacelleTheme.buttonLooks?.main?.fill, "text");
  assert.equal(lacelleTheme.buttonLooks?.main?.text, "surface");
  assert.equal(lacelleTheme.buttonLooks?.second?.fill, "transparent");
  assert.equal(lacelleTheme.buttonLooks?.second?.text, "text");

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

test("Lacelle LatestPosts uses latestPostsView rules for plan gating, empty posts, limit and order", () => {
  const samplePosts = showcase.posts ?? [];
  assert.ok(samplePosts.length >= 3);

  // Plan without blog never shows posts (live or preview)
  const noBlogLive = latestPostsView({
    posts: samplePosts,
    setting: 3,
    order: "newest",
    planName: "free",
    isPreview: false,
    themeCode: "lacelle",
    sampleKind: "store",
  });
  assert.equal(noBlogLive.show, false);

  const noBlogPreview = latestPostsView({
    posts: samplePosts,
    setting: 3,
    order: "newest",
    planName: "free",
    isPreview: true,
    themeCode: "lacelle",
    sampleKind: "store",
  });
  assert.equal(noBlogPreview.show, false);

  // Blog plan on live store with no published posts stays hidden
  const emptyLive = latestPostsView({
    posts: [],
    setting: 3,
    order: "newest",
    planName: "pro",
    isPreview: false,
    themeCode: "lacelle",
    sampleKind: "store",
  });
  assert.equal(emptyLive.show, false);

  // Blog plan on live store with published posts shows newest first up to limit
  const withPosts = latestPostsView({
    posts: samplePosts,
    setting: 2,
    order: "newest",
    planName: "pro",
    isPreview: false,
    themeCode: "lacelle",
    sampleKind: "store",
  });
  assert.equal(withPosts.show, true);
  assert.equal(withPosts.posts.length, 2);
  assert.equal(withPosts.posts[0].slug, "choosing-your-length");

  // Chosen order honours owner's list
  const chosen = latestPostsView({
    posts: samplePosts,
    setting: 2,
    order: "chosen",
    chosen: ["lacelle-post-3", "lacelle-post-1"],
    planName: "pro",
    isPreview: false,
    themeCode: "lacelle",
    sampleKind: "store",
  });
  assert.equal(chosen.show, true);
  assert.deepEqual(
    chosen.posts.map((p) => p.id),
    ["lacelle-post-3", "lacelle-post-1"]
  );
});
