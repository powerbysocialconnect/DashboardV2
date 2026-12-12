import { test } from "node:test";
import assert from "node:assert/strict";
import { renderedAnchors } from "../themes/beauty-klub/homeAnchors";

// Four product shelves that page through the same list by offset (0, 4, 8, 12), like the default home page.
const shelves = [
  { type: "bk_product_shelf", anchorId: "new", source: "latest", offset: 0, limit: 4 },
  { type: "bk_product_shelf", anchorId: "serums", source: "latest", offset: 4, limit: 4 },
  { type: "bk_product_shelf", anchorId: "hair", source: "latest", offset: 8, limit: 4 },
  { type: "bk_product_shelf", anchorId: "body", source: "latest", offset: 12, limit: 4 },
];

function products(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    category_id: null,
    product_categories: [],
    created_at: `2026-01-${String(20 - i).padStart(2, "0")}`,
  }));
}

test("with 20 products every product shelf anchor stays on the cart and checkout link check", () => {
  const anchors = renderedAnchors(shelves, products(20));
  assert.deepEqual([...anchors].sort(), ["body", "hair", "new", "serums"]);
});

test("with 3 products only the first shelf anchor stays, the offset shelves are empty", () => {
  const anchors = renderedAnchors(shelves, products(3));
  assert.deepEqual([...anchors], ["new"]);
});
