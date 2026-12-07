import test from "node:test";
import assert from "node:assert/strict";
import { isListable, isPurchasable, isViewable } from "../../lib/commerce/eligibility.ts";

const live = { status: "active", visibility: "visible", track_inventory: true, stock: 5, inventory_policy: "deny" };

test("listable only when active and visible", () => {
  assert.equal(isListable(live), true);
  assert.equal(isListable({ ...live, visibility: "catalog_hidden" }), false);
  assert.equal(isListable({ ...live, status: "draft" }), false);
  assert.equal(isListable({ ...live, status: "archived" }), false);
});

test("viewable by direct link: active and not hidden", () => {
  assert.equal(isViewable({ ...live, visibility: "catalog_hidden" }), true);
  assert.equal(isViewable({ ...live, visibility: "hidden" }), false);
  assert.equal(isViewable({ ...live, status: "draft" }), false);
});

test("legacy rows (no status/visibility yet) fall back to active flag", () => {
  assert.equal(isListable({ active: true }), true);
  assert.equal(isListable({ active: false }), false);
  assert.equal(isViewable({ active: true, visibility: "public" }), true);
});

test("purchasable respects stock unless backorders are allowed", () => {
  assert.equal(isPurchasable(live, 5), true);
  assert.equal(isPurchasable(live, 6), false);
  assert.equal(isPurchasable({ ...live, stock: 0, inventory_policy: "continue" }, 3), true);
  assert.equal(isPurchasable({ ...live, stock: 0, track_inventory: false }, 3), true);
});

test("purchasable by link-only, never when hidden/draft/archived", () => {
  assert.equal(isPurchasable({ ...live, visibility: "catalog_hidden" }, 1), true);
  assert.equal(isPurchasable({ ...live, visibility: "hidden" }, 1), false);
  assert.equal(isPurchasable({ ...live, status: "archived" }, 1), false);
});

test("quantity must be a positive integer", () => {
  assert.equal(isPurchasable(live, 0), false);
  assert.equal(isPurchasable(live, 1.5), false);
});
