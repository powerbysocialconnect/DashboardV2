import test from "node:test";
import assert from "node:assert/strict";
import {
  buildProductGallery,
  findMatchingVariant,
  isOptionValueAvailable,
  isOptionValueInStock,
  isProductInStock,
  isProductSoldOut,
  resolveImage,
} from "../../lib/commerce/productUtils.ts";

test("B1: isProductInStock checks active variants when present, ignoring parent stock=0", () => {
  const variantProduct = {
    stock: 0,
    product_variants: [
      { id: "v1", stock: 0, active: true },
      { id: "v2", stock: 5, active: true },
    ],
  };
  assert.equal(isProductInStock(variantProduct), true);
  assert.equal(isProductSoldOut(variantProduct), false);

  const allOut = {
    stock: 10,
    product_variants: [
      { id: "v1", stock: 0, active: true },
      { id: "v2", stock: 0, active: true },
    ],
  };
  assert.equal(isProductInStock(allOut), false);
  assert.equal(isProductSoldOut(allOut), true);
});

test("B2/B3: option availability and stock checks handle missing combos and sold-out values", () => {
  const variants = [
    { id: "v1", stock: 5, active: true, optionValues: { colour: "black", size: "s" } },
    { id: "v2", stock: 0, active: true, optionValues: { colour: "brown", size: "s" } },
    // Note: brown + m is missing!
    { id: "v3", stock: 2, active: true, optionValues: { colour: "black", size: "m" } },
  ];

  // With Size=M selected, Brown is NOT available (missing combo)
  assert.equal(isOptionValueAvailable(variants, { colour: "black", size: "m" }, "colour", "brown"), false);
  // With Size=S selected, Brown IS available, but NOT in stock
  assert.equal(isOptionValueAvailable(variants, { colour: "black", size: "s" }, "colour", "brown"), true);
  assert.equal(isOptionValueInStock(variants, { colour: "black", size: "s" }, "colour", "brown"), false);
  assert.equal(isOptionValueInStock(variants, { colour: "black", size: "s" }, "colour", "black"), true);

  assert.equal(findMatchingVariant(variants, { colour: "brown", size: "m" }), null);
  assert.equal(findMatchingVariant(variants, { colour: "black", size: "m" })?.id, "v3");
});

test("B5/B8: buildProductGallery puts variant image first and resolveImage has no via.placeholder.com", () => {
  const product = {
    image_urls: ["https://cdn.example.com/a.jpg", "https://cdn.example.com/b.jpg"],
  };
  const gallery = buildProductGallery(product, { image_url: "https://cdn.example.com/b.jpg" });
  assert.deepEqual(gallery, ["https://cdn.example.com/b.jpg", "https://cdn.example.com/a.jpg"]);
  assert.equal(resolveImage({}, null), "");
});
