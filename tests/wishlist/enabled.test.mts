import test from "node:test";
import assert from "node:assert/strict";
import { isWishlistEnabled } from "../../lib/wishlist/enabled.ts";

test("off when the theme does not support it (core)", () => {
  assert.equal(isWishlistEnabled({}, [{ type: "header" }]), false);
  assert.equal(isWishlistEnabled(null, []), false);
});

test("on by default for supporting themes, even with no saved header", () => {
  assert.equal(isWishlistEnabled({ supportsWishlist: true }, []), true);
  assert.equal(isWishlistEnabled({ supportsWishlist: true }, [{ type: "header" }]), true);
});

test("header toggle turns it off", () => {
  assert.equal(isWishlistEnabled({ supportsWishlist: true }, [{ id: "header", showWishlist: false }]), false);
});

test("site-mode stores never show it", () => {
  assert.equal(isWishlistEnabled({ supportsWishlist: true }, [], true), false);
});
