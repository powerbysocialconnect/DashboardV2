import test from "node:test";
import assert from "node:assert/strict";
import {
  pickerPrice,
  addProductId,
  moveProductId,
  pickedCountExceedsLimit,
  removeProductId,
  missingPickerIds,
} from "../../lib/themes/productPickerOrder";

test("addProductId appends once and never mutates the input", () => {
  const ids = ["a", "b"];
  assert.deepEqual(addProductId(ids, "c"), ["a", "b", "c"]);
  assert.deepEqual(addProductId(ids, "a"), ["a", "b"], "a chosen product is not added twice");
  assert.deepEqual(ids, ["a", "b"]);
});

test("removeProductId drops only the chosen id", () => {
  assert.deepEqual(removeProductId(["a", "b", "c"], "b"), ["a", "c"]);
  assert.deepEqual(removeProductId(["a"], "zzz"), ["a"], "unknown ids leave the list unchanged");
});

test("moveProductId swaps with the neighbour and keeps the order otherwise", () => {
  assert.deepEqual(moveProductId(["a", "b", "c"], 2, -1), ["a", "c", "b"]);
  assert.deepEqual(moveProductId(["a", "b", "c"], 0, 1), ["b", "a", "c"]);
});

test("moveProductId does nothing past either end", () => {
  assert.deepEqual(moveProductId(["a", "b"], 0, -1), ["a", "b"]);
  assert.deepEqual(moveProductId(["a", "b"], 1, 1), ["a", "b"]);
  assert.deepEqual(moveProductId([], 0, 1), []);
});

test("pickedCountExceedsLimit flags only real overflows", () => {
  assert.equal(pickedCountExceedsLimit(6, 4), true);
  assert.equal(pickedCountExceedsLimit(4, 4), false);
  assert.equal(pickedCountExceedsLimit(2, 4), false);
  assert.equal(pickedCountExceedsLimit(6, null), false);
  assert.equal(pickedCountExceedsLimit(6, 0), false);
});

test("pickerPrice: product without variants shows its own price", () => {
  assert.deepEqual(pickerPrice({ price: 12.5, product_variants: [] }), { amount: 12.5, from: false });
  assert.equal(pickerPrice({ price: null }), null);
});

test("pickerPrice: product with variants shows the lowest active variant as from", () => {
  const product = {
    price: 30,
    product_variants: [
      { price: 24, active: true },
      { price: 18, active: true },
      { price: 5, active: false },
    ],
  };
  assert.deepEqual(pickerPrice(product), { amount: 18, from: true }, "inactive variants are ignored");
});

test("pickerPrice: variant without a price falls back to the product price", () => {
  assert.deepEqual(
    pickerPrice({ price: 9, product_variants: [{ price: null, active: true }] }),
    { amount: 9, from: true },
    "a variant with no price is priced at the product price, shown as from"
  );
  assert.deepEqual(
    pickerPrice({ price: 10, product_variants: [{ price: null, active: true }, { price: 15, active: true }] }),
    { amount: 10, from: true },
    "Sage case: product 10, variants [null, 15] shows From 10, matching checkout"
  );
});

test("missingPickerIds asks only for unknown, unsettled ids, once each", () => {
  const known = new Set(["a"]);
  const isKnown = (id: string) => known.has(id);
  assert.deepEqual(missingPickerIds(["a", "b", "c", "b"], isKnown, new Set()), ["b", "c"]);
  // A id the server did not return is settled, so it is not requested again.
  assert.deepEqual(missingPickerIds(["a", "b", "c"], isKnown, new Set(["b"])), ["c"]);
  assert.deepEqual(missingPickerIds(["a"], isKnown, new Set()), []);
});

test("the lookup key is stable once the missing ids are settled (no refetch loop)", () => {
  // Simulates the effect: each round fetches what is missing, then settles it.
  const found = new Map([["x", 1]]);
  let settled = new Set<string>();
  const selected = ["x", "gone"];
  const keys: string[] = [];
  for (let round = 0; round < 5; round++) {
    const missing = missingPickerIds(selected, (id) => found.has(id), settled);
    keys.push(missing.join(","));
    settled = new Set([...settled, ...missing]);
  }
  assert.deepEqual(keys, ["gone", "", "", "", ""]);
});
