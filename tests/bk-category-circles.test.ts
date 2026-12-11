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
