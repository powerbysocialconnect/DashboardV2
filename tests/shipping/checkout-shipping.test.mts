import test from "node:test";
import assert from "node:assert/strict";
import { resolveCheckoutShipping } from "../../lib/shipping/checkoutShipping.ts";

const rate = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, kind: "flat", amount: 4, min_value: null, max_value: null, free_over_amount: null, estimated_days: null, pickup_location_id: null, active: true, position: 0, ...over });
const profiles = [{ id: "p", is_default: true, zones: [{ id: "z", name: "UK", countries: ["GB"], postcode_patterns: [], position: 0, rates: [rate("std"), rate("free", { kind: "free_over", amount: 0, free_over_amount: 100 }), rate("pick", { kind: "pickup", amount: 0, position: 1 })] }] }];
const line = { productId: "a", qty: 1, unitPrice: 120, weightKg: 1, requiresShipping: true, profileId: null };

test("a £4 rate chosen on a cart that qualifies for free shipping is still charged £4 (shopper's choice)", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 120, dest: { country: "GB" }, profiles, freeShippingCoupon: false, requestedRateId: "std" });
  assert.equal(r.ok && r.option?.amount, 4);
});

test("no rate chosen → cheapest valid option (free when over threshold)", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 120, dest: { country: "GB" }, profiles, freeShippingCoupon: false });
  assert.equal(r.ok && r.option?.amount, 0);
  assert.notEqual(r.ok && r.option?.kind, undefined);
});

test("the free rate cannot be claimed under the threshold", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 99, dest: { country: "GB" }, profiles, freeShippingCoupon: false, requestedRateId: "free" });
  assert.deepEqual(r.ok ? null : [r.status, r.code], [400, "SHIPPING_RATE_INVALID"]);
});

test("rate id from another store/zone is rejected", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "GB" }, profiles, freeShippingCoupon: false, requestedRateId: "someone-elses" });
  assert.equal(!r.ok && r.code, "SHIPPING_RATE_INVALID");
});

test("unsupported country → 409 we don't ship there", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "US" }, profiles, freeShippingCoupon: false });
  assert.deepEqual(r.ok ? null : [r.status, r.code], [409, "NO_SHIPPING_ZONE"]);
});

test("Stripe address is locked to the quoted country; missing address uses the store default", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 20, dest: null, profiles, freeShippingCoupon: false, requestedRateId: "std" });
  assert.deepEqual(r.ok && r.allowedCountries, ["GB"]);
});

test("pickup needs no shipping address", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "GB" }, profiles, freeShippingCoupon: false, requestedRateId: "pick" });
  assert.equal(r.ok && r.collectShippingAddress, false);
});

test("digital-only order skips shipping", () => {
  const r = resolveCheckoutShipping({ lines: [{ ...line, requiresShipping: false }], discountedSubtotal: 20, dest: { country: "US" }, profiles, freeShippingCoupon: false });
  assert.deepEqual(r, { ok: true, option: null, allowedCountries: [], collectShippingAddress: false });
});
