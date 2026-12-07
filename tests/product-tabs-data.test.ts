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
