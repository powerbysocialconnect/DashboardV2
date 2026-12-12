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

test("several options and no rate chosen → clear error, never the first option", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 120, dest: { country: "GB" }, profiles, freeShippingCoupon: false });
  assert.deepEqual(r.ok ? null : [r.status, r.code], [400, "SHIPPING_RATE_REQUIRED"]);
  const chosen = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 120, dest: { country: "GB" }, profiles, freeShippingCoupon: false, requestedRateId: "free" });
  assert.equal(chosen.ok && chosen.option?.amount, 0);
});

test("exactly one option and no rate chosen → that option, with the quoted destination", () => {
  const one: any = [{ id: "p", is_default: true, zones: [{ id: "z", name: "UK", countries: ["GB"], postcode_patterns: [], position: 0, rates: [{ id: "only", name: "Standard", kind: "flat", amount: 4, active: true, position: 0 }] }] }];
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "GB", postcode: "SW1A 1AA" }, profiles: one, freeShippingCoupon: false });
  assert.equal(r.ok && r.option?.rateId, "only");
  assert.deepEqual(r.ok ? r.quotedDest : null, { country: "GB", postcode: "SW1A 1AA" });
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

// Trace P3 regression #2: no destination must not lock out shoppers from other countries
// that get the very same rate and price.
test("no address: Stripe accepts every country that resolves to the same rate and amount", () => {
  const multi = [{ id: "p", is_default: true, zones: [
    { id: "uk", name: "UK & Ireland", countries: ["GB", "IE"], postcode_patterns: [], position: 0, rates: [rate("std")] },
    { id: "eu", name: "EU", countries: ["FR", "DE"], postcode_patterns: [], position: 1, rates: [rate("eu", { amount: 12 })] },
  ] }];
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 20, dest: null, profiles: multi, freeShippingCoupon: false });
  assert.equal(r.ok && r.option?.rateId, "std");
  assert.deepEqual(r.ok && r.allowedCountries, ["GB", "IE"]);
});

test("with an address the lock stays on that country", () => {
  const multi = [{ id: "p", is_default: true, zones: [{ id: "uk", name: "UK & Ireland", countries: ["GB", "IE"], postcode_patterns: [], position: 0, rates: [rate("std")] }] }];
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "IE" }, profiles: multi, freeShippingCoupon: false });
  assert.deepEqual(r.ok && r.allowedCountries, ["IE"]);
});
