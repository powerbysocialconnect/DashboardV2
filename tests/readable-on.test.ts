import assert from "node:assert/strict";
import test from "node:test";
import { contrastRatio, parseColor, pickReadable } from "@/lib/storefront/readableOn";

test("parseColor reads hex and rgb forms, null otherwise", () => {
  assert.deepEqual(parseColor("#fff"), [255, 255, 255]);
  assert.deepEqual(parseColor("#c2562f"), [194, 86, 47]);
  assert.deepEqual(parseColor("rgb(10, 20, 30)"), [10, 20, 30]);
  assert.deepEqual(parseColor("rgba(10 20 30 / 50%)"), [10, 20, 30]);
  assert.equal(parseColor("var(--x)"), null);
  assert.equal(parseColor(undefined), null);
});

test("contrastRatio is 21 for black on white", () => {
  assert.equal(Math.round(contrastRatio([0, 0, 0], [255, 255, 255])), 21);
});

test("pickReadable picks the more readable colour for a band", () => {
  assert.equal(pickReadable("#e8c9a0", ["#111111", "#ffffff"]), 0);
  assert.equal(pickReadable("#1a1a1a", ["#111111", "#f5f0e8"]), 1);
  assert.equal(pickReadable("nope", ["#000", "#fff"]), null);
});
