import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isProductSoldOut } from "../lib/commerce/productUtils";

function filterUpsell(products: any[], cartProductIds: Set<string>, manualIds?: string[], maxItems = 2) {
  if (manualIds && manualIds.length > 0) {
    return manualIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p) => p && !cartProductIds.has(p.id) && p.active !== false && !isProductSoldOut(p))
      .slice(0, maxItems);
  }
  return products
    .filter((p) => p && !cartProductIds.has(p.id) && p.active !== false && !isProductSoldOut(p))
    .slice(0, maxItems);
}

test("CartDrawer upsell filter excludes sold-out products in manual and automatic lists", () => {
  const products = [
    { id: "in-cart", name: "In cart", stock: 10, active: true },
    { id: "sold-out-plain", name: "Test Deep Curl", stock: 0, active: true },
    {
      id: "sold-out-variants",
      name: "Sold out variants",
      stock: 0,
      active: true,
      product_variants: [
        { id: "v1", stock: 0, active: true },
        { id: "v2", stock: 0, active: true },
      ],
    },
    { id: "in-stock", name: "Test Straight Bundle", stock: 10, active: true },
    {
      id: "in-stock-variant",
      name: "Test Body Wave",
      stock: 0,
      active: true,
      product_variants: [
        { id: "v1", stock: 0, active: true },
        { id: "v2", stock: 5, active: true },
      ],
    },
  ];
  const cartIds = new Set(["in-cart"]);

  assert.deepEqual(
    filterUpsell(products, cartIds).map((p) => p.id),
    ["in-stock", "in-stock-variant"]
  );
  assert.deepEqual(
    filterUpsell(products, cartIds, ["sold-out-plain", "sold-out-variants", "in-stock", "in-stock-variant"]).map(
      (p) => p.id
    ),
    ["in-stock", "in-stock-variant"]
  );

  const src = fs.readFileSync(
    path.join(process.cwd(), "components", "themes", "shared", "CartDrawer.tsx"),
    "utf8"
  );
  const matches = src.match(/!isProductSoldOut\(p\)/g) ?? [];
  assert.equal(matches.length, 2, "both manual and automatic upsell filters check !isProductSoldOut(p)");
});
