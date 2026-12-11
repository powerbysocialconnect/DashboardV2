import test from "node:test";
import assert from "node:assert/strict";
import {
  addProductId,
  moveProductId,
  pickedCountExceedsLimit,
  removeProductId,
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
