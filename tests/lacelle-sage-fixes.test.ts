import test from "node:test";
import assert from "node:assert/strict";
import { looksLikeHtml, sanitizeProductHtml } from "../lib/products/sanitizeProductHtml";
import { pairResolvedCategoryTiles, selectLacelleShelfProducts } from "../components/themes/lacelle-kit/helpers";

test("Item 1: HTML product description is detected and sanitized safely", () => {
  const html = "<p>Soft <strong>body wave</strong> bundles.</p><ul><li>100g bundle</li></ul><script>alert(1)</script>";
  assert.equal(looksLikeHtml(html), true);
  const clean = sanitizeProductHtml(html);
  assert.match(clean, /<p>Soft <strong>body wave<\/strong> bundles\.<\/p>/);
  assert.match(clean, /<ul><li>100g bundle<\/li><\/ul>/);
  assert.ok(!/<script/i.test(clean), "script tags are stripped");

  assert.equal(looksLikeHtml("Plain description with no markup."), false);
});

test("Item 2: shelf hideSoldOut checks variant stock via isProductSoldOut", () => {
  const products = [
    {
      id: "parent-zero-variant-in-stock",
      category_id: "cat-1",
      stock: 0,
      product_variants: [
        { id: "v1", stock: 0, active: true },
        { id: "v2", stock: 4, active: true },
      ],
    },
    {
      id: "parent-ten-variants-zero",
      category_id: "cat-1",
      stock: 10,
      product_variants: [
        { id: "v3", stock: 0, active: true },
        { id: "v4", stock: 0, active: true },
      ],
    },
    {
      id: "plain-in-stock",
      category_id: "cat-1",
      stock: 5,
    },
  ];

  const shown = selectLacelleShelfProducts({
    products,
    pickedIds: [],
    categoryId: "cat-1",
    hideSoldOut: true,
    isPreview: false,
    limit: 4,
  });

  assert.deepEqual(
    shown.map((p) => p.id),
    ["parent-zero-variant-in-stock", "plain-in-stock"]
  );
});

test("Item 3: dropping a removed or empty category tile keeps later tile labels and alt text paired", () => {
  const categories = [
    { id: "cat-wigs", name: "Wigs", slug: "wigs", image_url: "/wigs.webp" },
  ];
  const products = [
    { id: "p1", category_id: "cat-wigs", stock: 5, active: true },
  ];
  const rawTiles = [
    {
      title: "Bundles",
      ctaLabel: "Shop bundles",
      imageAlt: "Bundles photo",
      categoryId: "cat-removed",
      image: "/bundles.webp",
      link: "/collections/bundles",
    },
    {
      title: "Wigs",
      ctaLabel: "Shop wigs",
      imageAlt: "Wigs photo",
      categoryId: "cat-wigs",
      image: "/wigs.webp",
      link: "/collections/wigs",
    },
  ];

  const paired = pairResolvedCategoryTiles(rawTiles, categories, { isPreview: false, products });
  assert.equal(paired.length, 1, "removed category tile is dropped on live");
  assert.equal(paired[0].tile.title, "Wigs");
  assert.equal(paired[0].raw.ctaLabel, "Shop wigs");
  assert.equal(paired[0].raw.imageAlt, "Wigs photo");
});
