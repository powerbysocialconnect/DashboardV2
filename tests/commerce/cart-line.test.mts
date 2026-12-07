import test from "node:test";
import assert from "node:assert/strict";
import { cartLineId, toCheckoutItem } from "../../lib/commerce/cartLine.ts";

test("cart line id: plain lines keep the old id (variant or product)", () => {
  assert.equal(cartLineId("p1", null), "p1");
  assert.equal(cartLineId("p1", "v1"), "v1");
  assert.equal(cartLineId("p1", "v1", ""), "v1");
});

test("cart line id: different add-on choices are different lines, same choices the same line", () => {
  const a = cartLineId("p1", "v1", "m1=ABC");
  const b = cartLineId("p1", "v1", "m1=XYZ");
  assert.notEqual(a, b);
  assert.equal(a, cartLineId("p1", "v1", "m1=ABC"));
  assert.ok(a.startsWith("v1::"));
});

test("toCheckoutItem sends ids, quantity and raw choices only (never a price)", () => {
  const item = { id: "v1::x", product_id: "p1", variant_id: "v1", quantity: 2, price: 99, modifiers: [{ id: "m1", value: "ABC", label: "x" } as any] };
  assert.deepEqual(toCheckoutItem(item), { productId: "p1", variantId: "v1", quantity: 2, modifiers: [{ id: "m1", value: "ABC" }] });
  assert.deepEqual(toCheckoutItem({ product_id: "p1", quantity: 1 }), { productId: "p1", variantId: null, quantity: 1 });
});
