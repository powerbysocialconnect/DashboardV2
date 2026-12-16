import test from "node:test";
import assert from "node:assert/strict";
import { THEME_REGISTRY, getAllThemes, getThemeCodes } from "@/lib/themes/registry";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import { shopBaseTheme } from "@/themes/shop-base/definition";
import { applyLiveHonestWords } from "@/lib/themes/liveHonestWords";
import { buildFontshareUrl, buildGoogleFontsUrl } from "@/components/themes/shared/tokens";

const section = (id: string) => {
  const found = shopBaseTheme.editableSections.find((s) => s.id === id);
  assert.ok(found, `section ${id}`);
  return found;
};

test("the shop base is a draft: resolvable for previews, never offered to owners", () => {
  assert.equal(shopBaseTheme.draft, true);
  assert.ok(THEME_REGISTRY["shop-base"], "preview can load it outside production");
  assert.ok(!getAllThemes().some((t) => t.code === "shop-base"));
  assert.ok(!getThemeCodes().includes("shop-base"));
});

test("every shop block is a section the owner and admin editors can change", () => {
  for (const id of [
    "announcement_bar",
    "header",
    "split_hero",
    "product_slider",
    "collection_grid",
    "newsletter",
    "product_page",
    "size_guide",
    "product_specs",
    "cart_words",
    "footer",
  ]) {
    section(id);
  }
});

test("lists are repeaters, so items can be added, removed and reordered", () => {
  for (const [id, key] of [
    ["header", "menuPanels"],
    ["split_hero", "panels"],
    ["collection_grid", "tiles"],
    ["size_guide", "rows"],
    ["product_specs", "rows"],
  ]) {
    const field = section(id).fields.find((f) => f.key === key);
    assert.equal(field?.type, "repeater", `${id}.${key}`);
    assert.ok(field?.itemFields?.length, `${id}.${key} item fields`);
  }
});

test("a fresh website starts with sample content and a mono label font", () => {
  const { sections } = buildDefaultThemeConfig(shopBaseTheme);
  assert.ok((sections.split_hero.panels as unknown[]).length >= 2);
  assert.ok(shopBaseTheme.editableTokens!.some((t) => t.key === "labelFont"));
  assert.doesNotMatch(JSON.stringify(sections), /\bstore\b/i, "websites are never called a store");
});

const freshSections = () => {
  const { sections } = buildDefaultThemeConfig(shopBaseTheme);
  return Object.entries(sections).map(([id, data]) => ({ ...(data as Record<string, unknown>), id, type: id }));
};
const filtered = (sections: any[], isPreview = false) =>
  applyLiveHonestWords({ themeCode: "shop-base", sections, settings: {}, isPreview }).sections;

test("sample words show in previews and never on a live website", () => {
  const sections = freshSections();
  assert.match(JSON.stringify(filtered(sections, true)), /New arrivals are in/);
  const live = JSON.stringify(filtered(sections));
  for (const word of ["New arrivals are in", "Made to be used", "If you are between sizes", "Add the measurements"]) {
    assert.ok(!live.includes(word), word);
  }
});

test("words the owner typed stay on the live website", () => {
  const sections = freshSections().map((s: any) =>
    s.id === "announcement_bar" ? { ...s, text: "Closed on Monday" } : s
  );
  assert.match(JSON.stringify(filtered(sections)), /Closed on Monday/);
});

test("product page words and delivery lines are editable", () => {
  const keys = section("product_page").fields.map((f) => f.key);
  for (const key of [
    "soldOutLabel",
    "unavailableLabel",
    "buyNowLabel",
    "quantityLabel",
    "skuLabel",
    "lowStockText",
    "lowStockOptionText",
    "relatedHeading",
    "relatedLinkLabel",
    "deliveryLines",
    "imageAlt",
  ]) {
    assert.ok(keys.includes(key), key);
  }
});

test("photos have editable descriptions, and the header and footer can be hidden", () => {
  for (const [id, key] of [
    ["header", "menuPanels"],
    ["split_hero", "panels"],
    ["collection_grid", "tiles"],
  ]) {
    const field = section(id).fields.find((f) => f.key === key);
    assert.ok(field?.itemFields?.some((f) => f.key === "imageAlt"), `${id}.${key}`);
  }
  assert.equal(section("header").supportsToggle, true);
  assert.equal(section("footer").supportsToggle, true);
});

test("a Fontshare label font is never asked from Google", () => {
  const google = buildGoogleFontsUrl("Inter", "DM Sans", "General Sans") ?? "";
  assert.ok(!google.includes("General"), google);
  assert.match(buildFontshareUrl("Inter", "DM Sans", "General Sans") ?? "", /general-sans/);
});
