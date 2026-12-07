import test from "node:test";
import assert from "node:assert/strict";
import {
  WISHLIST_MAX,
  parseWishlist,
  toggleWishlistId,
  wishlistStorageKey,
} from "../../lib/wishlist/core.ts";

test("storage key is per store", () => {
  assert.equal(wishlistStorageKey("abc"), "pc_wishlist_abc");
});

test("parseWishlist treats missing or corrupt values as empty", () => {
  assert.deepEqual(parseWishlist(null), []);
  assert.deepEqual(parseWishlist(""), []);
  assert.deepEqual(parseWishlist("not-json"), []);
  assert.deepEqual(parseWishlist("{\"a\":1}"), []);
});

test("parseWishlist keeps only unique non-empty strings, capped", () => {
  assert.deepEqual(parseWishlist(JSON.stringify(["a", "a", "", 3, null, "b"])), ["a", "b"]);
  const many = Array.from({ length: 150 }, (_, i) => `p${i}`);
  const parsed = parseWishlist(JSON.stringify(many));
  assert.equal(parsed.length, WISHLIST_MAX);
  // keeps the most recent (end of list)
  assert.equal(parsed[parsed.length - 1], "p149");
});

test("toggle adds then removes", () => {
  const once = toggleWishlistId([], "p1");
  assert.deepEqual(once, ["p1"]);
  assert.deepEqual(toggleWishlistId(once, "p1"), []);
});

test("toggle does not mutate input", () => {
  const ids = ["a"];
  toggleWishlistId(ids, "b");
  assert.deepEqual(ids, ["a"]);
});

test("adding the 101st id drops the oldest", () => {
  const full = Array.from({ length: WISHLIST_MAX }, (_, i) => `p${i}`);
  const next = toggleWishlistId(full, "new");
  assert.equal(next.length, WISHLIST_MAX);
  assert.equal(next[0], "p1");
  assert.equal(next[next.length - 1], "new");
});

test("toggle ignores empty ids", () => {
  assert.deepEqual(toggleWishlistId(["a"], ""), ["a"]);
});
