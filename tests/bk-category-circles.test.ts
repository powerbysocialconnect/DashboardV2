import { test } from "node:test";
import assert from "node:assert/strict";
import { circleItems, CIRCLE_MAX } from "../themes/beauty-klub/categoryCircles";

const cats = [
  { name: "Skin", slug: "skin", image_url: "https://x/skin.jpg" },
  { name: "Hair", slug: "hair", image_url: null },
  { name: "", slug: "nameless" },
];
const own = [{ label: "Sample", image: "https://x/s.jpg", url: "/#sample" }];

test("categories source uses name, picture and real category link", () => {
  const r = circleItems("categories", own, cats);
  assert.deepEqual(r.map((c) => c.label), ["Skin", "Hair"]);
  assert.equal(r[0].url, "/collections/skin");
  assert.equal(r[0].image, "https://x/skin.jpg");
  assert.equal(r[1].image, "");
  assert.ok(r.every((c) => c.fromCategory));
});

test("no categories yet falls back to the owner's list", () => {
  assert.deepEqual(circleItems("categories", own, []).map((c) => c.label), ["Sample"]);
  assert.deepEqual(circleItems(undefined, own, null).map((c) => c.label), ["Sample"]);
});

test("custom source ignores categories", () => {
  assert.deepEqual(circleItems("custom", own, cats).map((c) => c.label), ["Sample"]);
});

test("capped at the maximum", () => {
  const many = Array.from({ length: 15 }, (_, i) => ({ name: `C${i}`, slug: `c${i}` }));
  assert.equal(circleItems("categories", [], many).length, CIRCLE_MAX);
});

test("no category picture: first product photo, else the first letter", () => {
  const withProd = [{ id: "c1", name: "Skin", slug: "skin" }, { id: "c2", name: "hair", slug: "hair" }];
  const products = [{ id: "p1", category_id: "c1", image_urls: ["https://x/p1.jpg"] }];
  const r = circleItems("categories", [], withProd, products);
  assert.equal(r[0].image, "https://x/p1.jpg");
  assert.equal(r[1].image, "");
  assert.equal(r[1].initial, "H");
});

test("a live shelf past the end of the catalogue is empty, the demo repeats", async () => {
  const { pickProducts } = await import("../themes/beauty-klub/homeAnchors");
  const four = [1, 2, 3, 4].map((n) => ({ id: `p${n}` }));
  assert.equal(pickProducts(four, { offset: 4, repeatWhenShort: false }).length, 0);
  assert.equal(pickProducts(four, { offset: 4, repeatWhenShort: true }).length, 4);
  assert.equal(pickProducts(four, { offset: 0, repeatWhenShort: false }).length, 4);
});
