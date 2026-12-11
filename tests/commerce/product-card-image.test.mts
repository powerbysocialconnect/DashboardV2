import test from "node:test";
import assert from "node:assert/strict";
import {
  getProductCardImageSrc,
  PRODUCT_CARD_IMAGE_PLACEHOLDER,
} from "../../lib/commerce/productUtils.ts";

test("photo-less product cards use a self-contained neutral SVG placeholder", () => {
  assert.equal(getProductCardImageSrc([]), PRODUCT_CARD_IMAGE_PLACEHOLDER);
  assert.equal(getProductCardImageSrc([""]), PRODUCT_CARD_IMAGE_PLACEHOLDER);
  assert.match(PRODUCT_CARD_IMAGE_PLACEHOLDER, /^data:image\/svg\+xml,/);

  const svg = decodeURIComponent(PRODUCT_CARD_IMAGE_PLACEHOLDER.split(",")[1]);
  assert.match(svg, /<svg\b/);
  assert.match(svg, /fill='#f3f4f6'/);
});

test("product card keeps the first configured image", () => {
  assert.equal(getProductCardImageSrc([" /product.jpg ", "/alternate.jpg"]), "/product.jpg");
});
