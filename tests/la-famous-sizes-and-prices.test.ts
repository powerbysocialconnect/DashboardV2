import test from "node:test";
import assert from "node:assert/strict";
import {
  formatLfbCardPrice,
  formatLfbSizeMeta,
  resolveLfbCardActionLabel,
  resolveLfbItemSizes,
} from "@/themes/la-famous-boutique/hypeAndLooks";

test("live item with no sizes and no single size returns empty list (no made-up clothing sizes)", () => {
  assert.deepEqual(resolveLfbItemSizes({ sizes: [], size: "" }, false), []);
  assert.deepEqual(resolveLfbItemSizes({ sizes: ["  "], size: "  " }, false), []);
  assert.deepEqual(resolveLfbItemSizes({}, false), []);
});

test("live item uses item.sizes, else [item.size]", () => {
  assert.deepEqual(resolveLfbItemSizes({ sizes: ["UK 6", "UK 8"], size: "UK 10" }, false), ["UK 6", "UK 8"]);
  assert.deepEqual(resolveLfbItemSizes({ sizes: [], size: "128GB" }, false), ["128GB"]);
});

test("demo sample item keeps XS-XL fallback when sizes are empty", () => {
  assert.deepEqual(resolveLfbItemSizes({ sizes: [], size: "" }, true), ["XS", "S", "M", "L", "XL"]);
});

test("formatLfbSizeMeta uses item.sizeLabel when set, else Size, and returns empty for no size", () => {
  assert.equal(formatLfbSizeMeta("", "Storage"), "");
  assert.equal(formatLfbSizeMeta("  ", undefined), "");
  assert.equal(formatLfbSizeMeta("M", undefined), "Size M");
  assert.equal(formatLfbSizeMeta("128GB", "Storage"), "Storage 128GB");
  assert.equal(formatLfbSizeMeta("UK 7", "Shoe size"), "Shoe size UK 7");
});

test("home card action label shows SELECT OPTIONS, SELECT A SIZE (2+ only), or QUICK SHOP", () => {
  assert.equal(resolveLfbCardActionLabel({ sizes: ["S"], stallItem: { variants: [{}] } }), "SELECT OPTIONS");
  assert.equal(resolveLfbCardActionLabel({ sizes: ["S", "M"], stallItem: { variants: [] } }), "SELECT A SIZE");
  assert.equal(resolveLfbCardActionLabel({ sizes: ["500GB"], stallItem: { variants: [] } }), "QUICK SHOP");
  assert.equal(resolveLfbCardActionLabel({ sizes: [], stallItem: { variants: [] } }), "QUICK SHOP");
  assert.equal(resolveLfbCardActionLabel({ sizes: [] }), "QUICK SHOP");
});

test("card price prefixes From only when priceFrom is true", () => {
  const fmt = (p: number) => `£${p.toFixed(2)}`;
  assert.equal(formatLfbCardPrice(68, true, fmt), "From £68.00");
  assert.equal(formatLfbCardPrice(68, false, fmt), "£68.00");
  assert.equal(formatLfbCardPrice(72, undefined, fmt), "£72.00");
});
