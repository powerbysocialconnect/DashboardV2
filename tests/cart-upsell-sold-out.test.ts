import test from "node:test";
import assert from "node:assert/strict";
import { selectUpsellProducts } from "../lib/commerce/upsell";

test("selectUpsellProducts excludes sold-out products in manual and automatic lists", () => {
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
    { id: "inactive", name: "Hidden product", stock: 10, active: false },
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
  const cartProductIds = new Set(["in-cart"]);

  assert.deepEqual(
    selectUpsellProducts({
      products,
      cartProductIds,
      upsellEnabled: true,
      upsellSource: "auto",
      upsellMaxItems: 2,
    }).map((p) => p.id),
    ["in-stock", "in-stock-variant"]
  );

  assert.deepEqual(
    selectUpsellProducts({
      products,
      cartProductIds,
      upsellEnabled: true,
      upsellSource: "manual",
      upsellProductIds: ["sold-out-plain", "sold-out-variants", "inactive", "in-stock", "in-stock-variant"],
      upsellMaxItems: 2,
    }).map((p) => p.id),
    ["in-stock", "in-stock-variant"]
  );

  assert.deepEqual(
    selectUpsellProducts({
      products,
      cartProductIds,
      upsellEnabled: false,
      upsellSource: "auto",
      upsellMaxItems: 2,
    }),
    []
  );
});
