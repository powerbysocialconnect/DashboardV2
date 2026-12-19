import assert from "node:assert/strict";
import test from "node:test";
import { ORDER_ITEM_IMAGE_SELECT, pickOrderItemImage } from "../../lib/commerce/orderItemImage";

test("variant image wins over the product images", () => {
  assert.equal(
    pickOrderItemImage({
      product_variants: { image_url: "https://img.test/variant.jpg" },
      products: { image_url: "https://img.test/main.jpg", image_urls: ["https://img.test/g1.jpg"] },
    }),
    "https://img.test/variant.jpg",
  );
});

test("falls back to the product main image, then the first gallery image", () => {
  assert.equal(
    pickOrderItemImage({
      product_variants: { image_url: null },
      products: { image_url: "https://img.test/main.jpg", image_urls: ["https://img.test/g1.jpg"] },
    }),
    "https://img.test/main.jpg",
  );
  assert.equal(
    pickOrderItemImage({
      product_variants: null,
      products: { image_url: null, image_urls: ["https://img.test/g1.jpg", "https://img.test/g2.jpg"] },
    }),
    "https://img.test/g1.jpg",
  );
});

test("returns null when no image is set or the joins are missing", () => {
  assert.equal(pickOrderItemImage({ products: { image_url: null, image_urls: [] } }), null);
  assert.equal(pickOrderItemImage({}), null);
  assert.equal(pickOrderItemImage({ product_variants: null, products: null }), null);
});

test("order item select joins the product and variant images", () => {
  assert.match(ORDER_ITEM_IMAGE_SELECT, /products\(name, image_url, image_urls\)/);
  assert.match(ORDER_ITEM_IMAGE_SELECT, /product_variants\(image_url\)/);
});
