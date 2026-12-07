import test from "node:test";
import assert from "node:assert/strict";
import { handleFromName, isUuid, normalizeHandleInput, productPath } from "../../lib/products/handle.ts";

test("handleFromName matches the SQL generator", () => {
  assert.equal(handleFromName("Petal Milk Serum"), "petal-milk-serum");
  assert.equal(handleFromName("  Clay & Sage — Tee (XL) "), "clay-sage-tee-xl");
  assert.equal(handleFromName("!!!"), "product");
  assert.equal(handleFromName("x".repeat(150)).length, 100);
});

test("isUuid", () => {
  assert.equal(isUuid("2f1c7a1e-8b0a-4c43-9d55-0d6c2b8a9f10"), true);
  assert.equal(isUuid("petal-milk-serum"), false);
});

test("normalizeHandleInput cleans merchant input or rejects it", () => {
  assert.equal(normalizeHandleInput(" Petal Milk  Serum "), "petal-milk-serum");
  assert.equal(normalizeHandleInput("---"), null);
  assert.equal(normalizeHandleInput("2f1c7a1e-8b0a-4c43-9d55-0d6c2b8a9f10"), null);
});

test("productPath prefers the handle, falls back to id", () => {
  assert.equal(productPath({ id: "p1", handle: "petal-milk-serum" }), "/product/petal-milk-serum");
  assert.equal(productPath({ id: "p1" }), "/product/p1");
  assert.equal(productPath({ id: "p1", handle: "" }), "/product/p1");
});
