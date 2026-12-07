import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_PRODUCT_TABS,
  newCustomTabKey,
  productTabsError,
  stateFromOverrides,
  tabKeyFromTitle,
  toOverrides,
} from "@/components/dashboard/products/productTabsData";
import { resolveProductTabs } from "@/lib/products/resolveTabs";

test("tabKeyFromTitle makes unique, valid store keys", () => {
  assert.equal(tabKeyFromTitle("Care & Washing", []), "care_and_washing");
  assert.equal(tabKeyFromTitle("Care", ["care"]), "care_2");
  assert.equal(tabKeyFromTitle("Care", ["care", "care_2"]), "care_3");
  assert.equal(tabKeyFromTitle("Crème brûlée", []), "creme_brulee");
  assert.equal(tabKeyFromTitle("✨✨", []), "tab");
  assert.ok(!tabKeyFromTitle("Custom fit", []).startsWith("custom"));
  assert.match(tabKeyFromTitle("x".repeat(90), []), /^[a-z0-9][a-z0-9_-]{0,63}$/);
});

test("custom product tab keys fit the table check", () => {
  assert.match(newCustomTabKey(), /^custom-[0-9a-f]{10}$/);
});

test("state round-trips overrides and only manages enabled store tabs", () => {
  const state = stateFromOverrides([
    { tab_key: "materials", title: null, body_html: "<p>Linen</p>", hidden: false },
    { tab_key: "size_fit", hidden: true },
    { tab_key: "custom-abc123", title: "Care", body_html: "<p>Cold wash</p>", hidden: false },
    { tab_key: "old_tab", title: "Old", body_html: "<p>x</p>", hidden: false },
  ]);
  assert.equal(state.choices.materials.mode, "custom");
  assert.equal(state.choices.size_fit.mode, "hidden");
  assert.equal(state.customs[0].title, "Care");
  const rows = toOverrides(state, ["details", "materials", "size_fit"]);
  assert.deepEqual(rows.map((r) => r.tab_key).sort(), ["custom-abc123", "materials", "size_fit"]);
  assert.equal(rows.find((r) => r.tab_key === "size_fit")?.hidden, true);
});

test("preview matches the brief's example", () => {
  const storeTabs = [
    { key: "details", title: "Details", body_html: "", position: 0, enabled: true },
    { key: "materials", title: "Materials", body_html: "<p>Cotton</p>", position: 1, enabled: true },
    { key: "size_fit", title: "Size & Fit", body_html: "<p>True to size</p>", position: 2, enabled: true },
    { key: "shipping_returns", title: "Shipping & Returns", body_html: "<p>Free UK returns</p>", position: 3, enabled: true },
  ];
  const state = {
    ...EMPTY_PRODUCT_TABS,
    choices: {
      materials: { mode: "custom" as const, title: "", body: "<p>Organic linen</p>" },
      size_fit: { mode: "hidden" as const, title: "", body: "" },
    },
    customs: [{ key: "custom-0011223344", title: "Care", body: "<p>Cold wash</p>" }],
  };
  const tabs = resolveProductTabs(storeTabs, toOverrides(state, storeTabs.map((t) => t.key)));
  assert.deepEqual(
    tabs.map((t) => t.title),
    ["Materials", "Shipping & Returns", "Care"]
  );
  assert.match(tabs[0].html, /Organic linen/);
});

test("productTabsError requires titles on product-only tabs", () => {
  assert.equal(productTabsError(EMPTY_PRODUCT_TABS), null);
  assert.match(
    productTabsError({ ...EMPTY_PRODUCT_TABS, customs: [{ key: "custom-1", title: " ", body: "<p>x</p>" }] }) || "",
    /title/
  );
});

test("reload keeps unsaved drafts on other tabs, resets the saved one", async () => {
  const { mergeTabDrafts } = await import("@/components/dashboard/products/productTabsData");
  const row = (id: string, title: string, body = "") => ({ id, key: id, title, body_html: body, position: 0, enabled: true });
  const before = [row("a", "Details", "<p>old</p>"), row("b", "Materials"), row("c", "Care")];
  const drafts = {
    a: { title: "Details", body: "<p>new a</p>" }, // being saved
    b: { title: "Fabric", body: "<p>unsaved b</p>" }, // dirty, other tab
    c: { title: "Care", body: "" }, // clean
  };
  const after = [row("a", "Details", "<p>new a</p>"), row("b", "Materials"), row("c", "Care", "<p>from db</p>"), row("d", "New")];
  const merged = mergeTabDrafts(drafts, before, after, ["a"]);
  assert.deepEqual(merged.a, { title: "Details", body: "<p>new a</p>" });
  assert.deepEqual(merged.b, { title: "Fabric", body: "<p>unsaved b</p>" });
  assert.deepEqual(merged.c, { title: "Care", body: "<p>from db</p>" });
  assert.deepEqual(merged.d, { title: "New", body: "" });
  // A deleted tab's draft goes away.
  assert.equal("b" in mergeTabDrafts(drafts, before, [after[0]]), false);
});

test("theme title hint only for standard tabs left at their default title", async () => {
  const { themeTitleHint, themeTitlesFor } = await import("@/components/dashboard/products/productTabsData");
  const titles = { shipping_returns: "Delivery & returns", details: "Details" };
  assert.equal(themeTitleHint({ key: "shipping_returns", title: "Shipping & Returns" }, titles), "Delivery & returns");
  assert.equal(themeTitleHint({ key: "shipping_returns", title: "Postage" }, titles), null);
  assert.equal(themeTitleHint({ key: "details", title: "Details" }, titles), null);
  assert.equal(themeTitleHint({ key: "care", title: "Care" }, titles), null);
  // Theme + per-product labels feed the same titles as the storefront.
  const t = themeTitlesFor(
    { themeDef: { productPage: { infoBlockLabels: { shippingReturns: "Delivery" } } } as never, settings: null },
    { custom_content: { productPage: { infoBlockLabels: { materials: "Fabric" } } } }
  );
  assert.equal(t.shipping_returns, "Delivery");
  assert.equal(t.materials, "Fabric");
});
