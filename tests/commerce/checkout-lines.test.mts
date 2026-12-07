import test from "node:test";
import assert from "node:assert/strict";
import { buildCheckoutLines } from "../../lib/commerce/checkoutLines.ts";

const NOW = new Date("2026-12-15T12:00:00Z");
const P1 = "11111111-1111-4111-8111-111111111111";
const V1 = "22222222-2222-4222-8222-222222222222";

function product(over: Record<string, unknown> = {}) {
  return {
    id: P1,
    name: "Petal Milk Serum",
    price: 40,
    compare_at_price: null,
    sale_price: 30,
    sale_starts_at: "2026-12-10T00:00:00Z",
    sale_ends_at: "2026-12-20T00:00:00Z",
    image_urls: ["https://img/1.jpg"],
    stock: 5,
    status: "active",
    visibility: "visible",
    track_inventory: true,
    inventory_policy: "deny",
    requires_shipping: true,
    product_type: "physical",
    product_variants: [],
    ...over,
  };
}

test("charges the scheduled sale price computed on the server", () => {
  const r = buildCheckoutLines([{ productId: P1, quantity: 2 }], new Map([[P1, product()]]), NOW);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.lines[0].unitAmount, 30);
  assert.equal(r.lines[0].quantity, 2);
  assert.equal(r.subtotal, 60);
  assert.equal(r.needsShipping, true);
});

test("a client-sent price is ignored", () => {
  const r = buildCheckoutLines([{ productId: P1, quantity: 1, price: 0.01 } as any], new Map([[P1, product()]]), NOW);
  assert.equal(r.ok && r.lines[0].unitAmount, 30);
});

test("archived, draft or hidden products are refused with 409", () => {
  for (const over of [{ status: "archived" }, { status: "draft" }, { visibility: "hidden" }]) {
    const r = buildCheckoutLines([{ productId: P1, quantity: 1 }], new Map([[P1, product(over)]]), NOW);
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.status, 409);
      assert.equal(r.code, "PRODUCT_UNAVAILABLE");
    }
  }
});

test("link-only products can be bought", () => {
  const r = buildCheckoutLines([{ productId: P1, quantity: 1 }], new Map([[P1, product({ visibility: "catalog_hidden" })]]), NOW);
  assert.equal(r.ok, true);
});

test("unknown product is 404", () => {
  const r = buildCheckoutLines([{ productId: P1, quantity: 1 }], new Map(), NOW);
  assert.equal(!r.ok && r.status, 404);
});

test("stock is enforced unless backorders are allowed", () => {
  const short = buildCheckoutLines([{ productId: P1, quantity: 6 }], new Map([[P1, product()]]), NOW);
  assert.equal(!short.ok && short.code, "OUT_OF_STOCK");
  const backorder = buildCheckoutLines([{ productId: P1, quantity: 6 }], new Map([[P1, product({ inventory_policy: "continue" })]]), NOW);
  assert.equal(backorder.ok, true);
});

test("the same product in two lines counts against stock together", () => {
  const r = buildCheckoutLines(
    [{ productId: P1, quantity: 3 }, { productId: P1, quantity: 3 }],
    new Map([[P1, product()]]),
    NOW
  );
  assert.equal(!r.ok && r.code, "OUT_OF_STOCK");
});

test("variant price, inactive and unknown variants", () => {
  const withVariant = product({
    product_variants: [{ id: V1, sku: "PMS-50", price: 50, compare_at_price: null, sale_price: null, stock: 2, active: true, image_url: null, product_variant_options: [{ product_option_values: { value: "50 ml" } }] }],
  });
  const ok = buildCheckoutLines([{ productId: P1, variantId: V1, quantity: 1 }], new Map([[P1, withVariant]]), NOW);
  assert.equal(ok.ok && ok.lines[0].unitAmount, 50);
  assert.equal(ok.ok && ok.lines[0].name, "Petal Milk Serum - 50 ml");

  const inactive = product({ product_variants: [{ ...withVariant.product_variants[0], active: false }] });
  const r1 = buildCheckoutLines([{ productId: P1, variantId: V1, quantity: 1 }], new Map([[P1, inactive]]), NOW);
  assert.equal(!r1.ok && r1.code, "PRODUCT_UNAVAILABLE");

  const r2 = buildCheckoutLines(
    [{ productId: P1, variantId: "33333333-3333-4333-8333-333333333333", quantity: 1 }],
    new Map([[P1, withVariant]]),
    NOW
  );
  assert.equal(!r2.ok && r2.code, "VARIANT_NOT_FOUND");
});

test("digital-only carts need no shipping", () => {
  const r = buildCheckoutLines(
    [{ productId: P1, quantity: 1 }],
    new Map([[P1, product({ product_type: "digital", requires_shipping: false })]]),
    NOW
  );
  assert.equal(r.ok && r.needsShipping, false);
});

test("modifiers are priced from the product row and added to the unit price", () => {
  const mods = [
    { id: "m1", kind: "text", label: "Monogram", required: false, max_length: 3, price_delta: 5, options: [] },
    { id: "m2", kind: "checkbox", label: "Gift wrap", required: false, max_length: 100, price_delta: 2.5, options: [] },
  ];
  const r = buildCheckoutLines(
    [{ productId: P1, quantity: 2, modifiers: [{ id: "m1", value: "ABC" }, { id: "m2", value: true }] }],
    new Map([[P1, product({ product_modifiers: mods })]]),
    NOW
  );
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.lines[0].unitAmount, 37.5);
  assert.equal(r.subtotal, 75);
  assert.deepEqual(r.lines[0].modifiers.map((m) => m.value), ["ABC", "Yes"]);
});

test("invalid modifiers are refused with 422 MODIFIER_INVALID", () => {
  const mods = [{ id: "m1", kind: "text", label: "Monogram", required: true, max_length: 3, price_delta: 5, options: [] }];
  for (const modifiers of [undefined, [{ id: "m1", value: "ABCD" }], [{ id: "zz", value: "x" }]]) {
    const r = buildCheckoutLines(
      [{ productId: P1, quantity: 1, modifiers } as any],
      new Map([[P1, product({ product_modifiers: mods })]]),
      NOW
    );
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.status, 422);
      assert.equal(r.code, "MODIFIER_INVALID");
    }
  }
});

test("variant sale price follows the product sale window", () => {
  const variants = [{ id: V1, price: 40, sale_price: 32, stock: 3, active: true, product_variant_options: [] }];
  const inWindow = buildCheckoutLines([{ productId: P1, variantId: V1, quantity: 1 }], new Map([[P1, product({ product_variants: variants })]]), NOW);
  assert.equal(inWindow.ok && inWindow.lines[0].unitAmount, 32);
  const after = buildCheckoutLines(
    [{ productId: P1, variantId: V1, quantity: 1 }],
    new Map([[P1, product({ product_variants: variants })]]),
    new Date("2026-12-21T00:00:00Z")
  );
  assert.equal(after.ok && after.lines[0].unitAmount, 40);
});
