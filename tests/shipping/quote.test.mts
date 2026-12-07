import test from "node:test";
import assert from "node:assert/strict";
import { quoteShipping, shippingCountries, defaultShippingCountry } from "../../lib/shipping/quote.ts";

let n = 0;
const rate = (over: Record<string, unknown>) => ({
  id: `r${++n}`, name: "Standard", kind: "flat", amount: 4, min_value: null, max_value: null,
  free_over_amount: null, estimated_days: null, pickup_location_id: null, active: true, position: n, ...over,
});
const zone = (over: Record<string, unknown>) => ({ id: `z${++n}`, name: "UK", countries: ["GB"], postcode_patterns: [], position: 0, rates: [], ...over });
const line = (over: Record<string, unknown> = {}) => ({ productId: "p1", qty: 1, unitPrice: 20, weightKg: 0.5, requiresShipping: true, profileId: null, ...over });

function profiles(zones: any[], extra: any[] = []) {
  return [{ id: "default", is_default: true, zones }, ...extra];
}

test("no zone for the destination → no_zone (never £0)", () => {
  const r = quoteShipping({ lines: [line()], discountedSubtotal: 20, dest: { country: "US" }, profiles: profiles([zone({ rates: [rate({})] })]), freeShippingCoupon: false });
  assert.deepEqual(r, { ok: false, reason: "no_zone" });
});

test("all-digital cart → nothing_to_ship", () => {
  const r = quoteShipping({ lines: [line({ requiresShipping: false })], discountedSubtotal: 20, dest: { country: "GB" }, profiles: profiles([zone({ rates: [rate({})] })]), freeShippingCoupon: false });
  assert.deepEqual(r, { ok: false, reason: "nothing_to_ship" });
});

test("free over £100 is measured on the discounted subtotal", () => {
  const std = rate({ name: "Standard", amount: 4 });
  const free = rate({ name: "Free delivery", kind: "free_over", amount: 0, free_over_amount: 100 });
  const ps = profiles([zone({ rates: [std, free] })]);
  const q = (s: number) => quoteShipping({ lines: [line({ unitPrice: 120 })], discountedSubtotal: s, dest: { country: "GB" }, profiles: ps, freeShippingCoupon: false });

  const under = q(99.99);
  assert.equal(under.ok, true);
  if (under.ok) {
    assert.deepEqual(under.freeShipping, { threshold: 100, remaining: 0.01 });
    assert.equal(under.options.some((o) => o.rateId === free.id), false);
  }
  const at = q(100);
  assert.equal(at.ok && at.options[0].rateId, free.id);
  assert.equal(at.ok && at.options[0].amount, 0);
  assert.deepEqual(at.ok && at.freeShipping, { threshold: 100, remaining: 0 });

  const discounted = q(90); // £120 cart with £30 off
  assert.equal(discounted.ok && discounted.options.some((o) => o.amount === 0), false);
});

test("weight bands are [min, max)", () => {
  const light = rate({ name: "Light", kind: "weight", amount: 4, min_value: 0, max_value: 2 });
  const heavy = rate({ name: "Heavy", kind: "weight", amount: 8, min_value: 2, max_value: 10 });
  const ps = profiles([zone({ rates: [light, heavy] })]);
  const r = quoteShipping({ lines: [line({ weightKg: 1, qty: 2 })], discountedSubtotal: 40, dest: { country: "GB" }, profiles: ps, freeShippingCoupon: false });
  assert.deepEqual(r.ok && r.options.map((o) => o.amount), [8]);
  const over = quoteShipping({ lines: [line({ weightKg: 11 })], discountedSubtotal: 20, dest: { country: "GB" }, profiles: ps, freeShippingCoupon: false });
  assert.deepEqual(over, { ok: false, reason: "no_rate" });
});

test("mixed physical + digital only weighs physical lines", () => {
  const light = rate({ kind: "weight", amount: 4, min_value: 0, max_value: 2 });
  const r = quoteShipping({
    lines: [line({ weightKg: 1 }), line({ productId: "d1", weightKg: 50, requiresShipping: false })],
    discountedSubtotal: 40, dest: { country: "GB" }, profiles: profiles([zone({ rates: [light] })]), freeShippingCoupon: false,
  });
  assert.equal(r.ok && r.options[0].amount, 4);
});

test("price bands use the shippable subtotal", () => {
  const small = rate({ kind: "price", amount: 5, min_value: 0, max_value: 50 });
  const big = rate({ kind: "price", amount: 2, min_value: 50, max_value: null });
  const r = quoteShipping({ lines: [line({ unitPrice: 25, qty: 2 })], discountedSubtotal: 50, dest: { country: "GB" }, profiles: profiles([zone({ rates: [small, big] })]), freeShippingCoupon: false });
  assert.deepEqual(r.ok && r.options.map((o) => o.amount), [2]);
});

test("free-shipping coupon zeroes every option", () => {
  const r = quoteShipping({ lines: [line()], discountedSubtotal: 20, dest: { country: "GB" }, profiles: profiles([zone({ rates: [rate({ amount: 4 }), rate({ name: "Express", amount: 9 })] })]), freeShippingCoupon: true });
  assert.deepEqual(r.ok && r.options.map((o) => o.amount), [0, 0]);
});

test("inactive rates are ignored; options sorted cheapest first", () => {
  const r = quoteShipping({ lines: [line()], discountedSubtotal: 20, dest: { country: "GB" }, profiles: profiles([zone({ rates: [rate({ name: "Express", amount: 9 }), rate({ amount: 4 }), rate({ amount: 1, active: false })] })]), freeShippingCoupon: false });
  assert.deepEqual(r.ok && r.options.map((o) => o.amount), [4, 9]);
});

test("pickup and local delivery", () => {
  const local = rate({ name: "Local delivery", kind: "local_delivery", amount: 3 });
  const pickup = rate({ name: "Collect in store", kind: "pickup", amount: 0, pickup_location_id: "loc1" });
  const ps = profiles([zone({ countries: ["GB"], postcode_patterns: ["SW1"], rates: [local, pickup] }), zone({ rates: [rate({ amount: 6 })] })]);
  const r = quoteShipping({ lines: [line()], discountedSubtotal: 20, dest: { country: "GB", postcode: "SW1A 1AA" }, profiles: ps, freeShippingCoupon: false });
  assert.deepEqual(r.ok && r.options.map((o) => [o.kind, o.amount]), [["pickup", 0], ["local_delivery", 3]]);
});

test("a product in a second profile adds its cheapest rate to each option", () => {
  const bulky = { id: "bulky", is_default: false, zones: [zone({ rates: [rate({ name: "Pallet", amount: 30 }), rate({ name: "Pallet slow", amount: 20 })] })] };
  const ps = profiles([zone({ rates: [rate({ amount: 4 }), rate({ name: "Express", amount: 9 })] })], [bulky]);
  const r = quoteShipping({
    lines: [line(), line({ productId: "sofa", profileId: "bulky", weightKg: 40 })],
    discountedSubtotal: 500, dest: { country: "GB" }, profiles: ps, freeShippingCoupon: false,
  });
  assert.deepEqual(r.ok && r.options.map((o) => o.amount), [24, 29]);
});

test("a second profile with no zone for the destination blocks checkout", () => {
  const bulky = { id: "bulky", is_default: false, zones: [zone({ countries: ["FR"], rates: [rate({})] })] };
  const r = quoteShipping({ lines: [line(), line({ profileId: "bulky" })], discountedSubtotal: 40, dest: { country: "GB" }, profiles: profiles([zone({ rates: [rate({})] })], [bulky]), freeShippingCoupon: false });
  assert.deepEqual(r, { ok: false, reason: "no_zone" });
});

test("unknown profile id falls back to the default profile", () => {
  const r = quoteShipping({ lines: [line({ profileId: "deleted" })], discountedSubtotal: 20, dest: { country: "GB" }, profiles: profiles([zone({ rates: [rate({ amount: 4 })] })]), freeShippingCoupon: false });
  assert.equal(r.ok && r.options[0].amount, 4);
});

test("countries for Stripe and the default destination", () => {
  const ps = profiles([zone({ countries: ["GB", "IE"], position: 0 }), zone({ countries: ["FR"], position: 1 })]);
  assert.deepEqual(shippingCountries(ps), ["FR", "GB", "IE"]);
  assert.equal(defaultShippingCountry(ps), "GB");
});

// Trace P3 regression #1: price tiers use the discounted subtotal, like free_over.
test("price-tier rates are matched on the subtotal after discounts", async () => {
  const { quoteShipping } = await import("../../lib/shipping/quote.ts");
  const r = (id: string, over: Record<string, unknown>) => ({ id, name: id, kind: "price", amount: 0, min_value: null, max_value: null, free_over_amount: null, estimated_days: null, pickup_location_id: null, active: true, position: 0, ...over });
  const profiles = [{ id: "p", is_default: true, zones: [{ id: "z", name: "UK", countries: ["GB"], postcode_patterns: [], position: 0, rates: [
    r("small", { amount: 6, min_value: 0, max_value: 100 }),
    r("big", { amount: 2, min_value: 100, max_value: null }),
  ] }] }];
  const lines = [{ productId: "a", qty: 1, unitPrice: 120, weightKg: 1, requiresShipping: true, profileId: null }];
  const full = quoteShipping({ lines, discountedSubtotal: 120, dest: { country: "GB", postcode: null }, profiles: profiles as any, freeShippingCoupon: false });
  assert.deepEqual(full.ok && full.options.map((o) => o.rateId), ["big"]);
  const discounted = quoteShipping({ lines, discountedSubtotal: 90, dest: { country: "GB", postcode: null }, profiles: profiles as any, freeShippingCoupon: false });
  assert.deepEqual(discounted.ok && discounted.options.map((o) => o.rateId), ["small"]);
});
