import test from "node:test";
import assert from "node:assert/strict";
import { toFreeShippingRule, freeShippingApplies } from "../../lib/discounts/freeShippingRule.ts";
import { quoteShipping } from "../../lib/shipping/quote.ts";

test("only discounts the owner ticked give free shipping", () => {
  assert.equal(toFreeShippingRule({ free_shipping: false }), null);
  assert.equal(toFreeShippingRule(null), null);
  assert.deepEqual(toFreeShippingRule({ free_shipping: true }), { countries: null, maxRate: null });
  assert.deepEqual(
    toFreeShippingRule({ free_shipping: true, free_shipping_countries: ["gb", "IE", "*"], free_shipping_max_rate: "10" }),
    { countries: ["GB", "IE"], maxRate: 10 }
  );
  // An empty country list means "all countries", like Shopify's default.
  assert.deepEqual(toFreeShippingRule({ free_shipping: true, free_shipping_countries: [] }), { countries: null, maxRate: null });
});

test("countries and 'exclude rates over' limit which rates go to 0", () => {
  const rule = { countries: ["GB"], maxRate: 10 };
  assert.equal(freeShippingApplies(rule, "GB", { kind: "flat", amount: 4.95 }), true);
  assert.equal(freeShippingApplies(rule, "GB", { kind: "flat", amount: 10 }), true);
  assert.equal(freeShippingApplies(rule, "GB", { kind: "flat", amount: 12.5 }), false);
  assert.equal(freeShippingApplies(rule, "US", { kind: "flat", amount: 4.95 }), false);
  assert.equal(freeShippingApplies({ countries: null, maxRate: null }, "JP", { kind: "weight", amount: 40 }), true);
  // Local delivery is priced separately by the merchant and is never zeroed by a code.
  assert.equal(freeShippingApplies({ countries: null, maxRate: null }, "GB", { kind: "local_delivery", amount: 2 }), false);
  assert.equal(freeShippingApplies(null, "GB", { kind: "flat", amount: 4 }), false);
});

const r = (id: string, kind: string, amount: number) => ({ id, name: id, kind, amount, min_value: null, max_value: null, free_over_amount: null, estimated_days: null, pickup_location_id: null, active: true, position: 0 });
const profiles = [{ id: "p", is_default: true, zones: [
  { id: "uk", name: "UK", countries: ["GB"], postcode_patterns: [], position: 0, rates: [r("std", "flat", 3.95), r("express", "flat", 14), r("local", "local_delivery", 2)] },
  { id: "row", name: "Rest of world", countries: ["*"], postcode_patterns: [], position: 1, rates: [r("intl", "flat", 25)] },
] }];
const lines = [{ productId: "a", qty: 1, unitPrice: 50, weightKg: 1, requiresShipping: true, profileId: null }];
const amounts = (country: string, rule: any) => {
  const q = quoteShipping({ lines, discountedSubtotal: 50, dest: { country, postcode: null }, profiles: profiles as any, freeShippingCoupon: rule });
  return q.ok ? Object.fromEntries(q.options.map((o) => [o.rateId, o.amount])) : q.reason;
};

test("a UK-only code capped at £10 frees standard only; express, local and abroad keep their price", () => {
  assert.deepEqual(amounts("GB", { countries: ["GB"], maxRate: 10 }), { std: 0, local: 2, express: 14 });
  assert.deepEqual(amounts("JP", { countries: ["GB"], maxRate: 10 }), { intl: 25 });
});

test("an all-countries code with no cap frees every shipping rate except local delivery (old boolean still works)", () => {
  assert.deepEqual(amounts("GB", true), { std: 0, express: 0, local: 2 });
  assert.deepEqual(amounts("JP", { countries: null, maxRate: null }), { intl: 0 });
  assert.deepEqual(amounts("GB", false), { local: 2, std: 3.95, express: 14 });
});
