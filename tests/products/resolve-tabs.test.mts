import test from "node:test";
import assert from "node:assert/strict";
import { resolveProductTabs, defaultStoreTabs, themeTabTitles } from "../../lib/products/resolveTabs.ts";

const store = [
  { key: "details", title: "Details", body_html: "", position: 0, enabled: true },
  { key: "materials", title: "Materials", body_html: "<p>Cotton</p>", position: 1, enabled: true },
  { key: "size_fit", title: "Size & Fit", body_html: "<p>True to size</p>", position: 2, enabled: true },
  { key: "shipping_returns", title: "Shipping & Returns", body_html: "<p>Free UK returns</p>", position: 3, enabled: false },
];

test("details falls back to the caller's fallback when store and override are empty", () => {
  const tabs = resolveProductTabs(store, [], { fallbacks: { details: "<p>From description</p>" } });
  assert.equal(tabs[0].key, "details");
  assert.equal(tabs[0].html, "<p>From description</p>");
});

test("an override title and body replace the store ones", () => {
  const tabs = resolveProductTabs(store, [{ tab_key: "materials", title: "Fabric", body_html: "<p>100% linen</p>" }]);
  const m = tabs.find((t) => t.key === "materials")!;
  assert.equal(m.title, "Fabric");
  assert.equal(m.html, "<p>100% linen</p>");
});

test("hidden overrides and disabled store tabs are removed", () => {
  const tabs = resolveProductTabs(store, [{ tab_key: "size_fit", hidden: true }]);
  assert.deepEqual(tabs.map((t) => t.key), ["materials"]);
});

test("tabs with empty html are omitted", () => {
  const tabs = resolveProductTabs(store, [{ tab_key: "materials", body_html: "<p> </p>" }]);
  // An empty override body falls back to the store body rather than blanking it.
  assert.equal(tabs.find((t) => t.key === "materials")!.html, "<p>Cotton</p>");
  assert.ok(!tabs.some((t) => t.key === "details"));
});

test("custom product tabs are added in position order", () => {
  const tabs = resolveProductTabs(store, [
    { tab_key: "custom-care", title: "Care", body_html: "<p>Cool wash</p>", position: 1.5 },
    { tab_key: "custom-last", title: "Last", body_html: "<p>x</p>" },
    { tab_key: "custom-hidden", title: "Hidden", body_html: "<p>x</p>", hidden: true },
  ]);
  assert.deepEqual(tabs.map((t) => t.key), ["materials", "custom-care", "size_fit", "custom-last"]);
});

test("override position reorders a store tab", () => {
  const tabs = resolveProductTabs(store, [{ tab_key: "materials", position: 5 }]);
  assert.deepEqual(tabs.map((t) => t.key), ["size_fit", "materials"]);
});

test("an override for an unknown non-custom key is ignored", () => {
  const tabs = resolveProductTabs(store, [{ tab_key: "ghost", title: "Ghost", body_html: "<p>x</p>" }]);
  assert.ok(!tabs.some((t) => t.key === "ghost"));
});

test("theme labels replace untouched seed titles only", () => {
  const custom = store.map((t) => (t.key === "size_fit" ? { ...t, title: "Fit guide" } : t));
  const tabs = resolveProductTabs(custom, [], { themeTitles: { materials: "Fabric & care", size_fit: "Sizing" } });
  assert.equal(tabs.find((t) => t.key === "materials")!.title, "Fabric & care");
  assert.equal(tabs.find((t) => t.key === "size_fit")!.title, "Fit guide");
});

test("output is sanitised", () => {
  const tabs = resolveProductTabs(store, [{ tab_key: "materials", body_html: '<p onclick="x()">Linen</p><script>1</script>' }]);
  assert.equal(tabs.find((t) => t.key === "materials")!.html, "<p>Linen</p>");
});

test("stores without tab rows get the 4 standard tabs", () => {
  const d = defaultStoreTabs();
  assert.deepEqual(d.map((t) => t.key), ["details", "materials", "size_fit", "shipping_returns"]);
  const tabs = resolveProductTabs(d, [], { fallbacks: { materials: "<p>Wool</p>" } });
  assert.deepEqual(tabs.map((t) => [t.key, t.title]), [["materials", "Materials"]]);
});

test("themeTabTitles maps theme labels so untouched standard tabs use the theme's wording", () => {
  const titles = themeTabTitles({ shippingReturns: "Delivery & returns", sizeFit: "Fit guide" });
  const tabs = resolveProductTabs(
    [
      { key: "shipping_returns", title: "Shipping & Returns", body_html: "<p>Ships in 2 days</p>", position: 0, enabled: true },
      { key: "size_fit", title: "Sizing", body_html: "<p>True to size</p>", position: 1, enabled: true },
    ],
    [],
    { themeTitles: titles }
  );
  assert.deepEqual(tabs.map((t) => t.title), ["Delivery & returns", "Sizing"]);
});

test("looksLikeHtml spots hr, s and iframe-only bodies", async () => {
  const { looksLikeHtml } = await import("../../lib/products/sanitizeProductHtml.ts");
  assert.equal(looksLikeHtml("<hr>"), true);
  assert.equal(looksLikeHtml("<s>old</s> price"), true);
  assert.equal(looksLikeHtml('<iframe src="https://www.youtube-nocookie.com/embed/x"></iframe>'), true);
  assert.equal(looksLikeHtml("Size <s or m"), false);
});
