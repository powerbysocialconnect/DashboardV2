import test from "node:test";
import assert from "node:assert/strict";
import { buildLegacyProfiles, LEGACY_FREE_RATE_ID } from "../../lib/shipping/loadShippingConfig.ts";
import { quoteShipping } from "../../lib/shipping/quote.ts";
import { discountAmount } from "../../lib/discounts/discountAmount.ts";

const line = { productId: "p", qty: 1, unitPrice: 20, weightKg: 0, requiresShipping: true, profileId: null };

test("legacy methods keep their ids and amounts, GB/IE only", () => {
  const ps = buildLegacyProfiles([
    { id: "m1", name: "Standard", rate: "4.50", estimated_days: "2-4 days", active: true, sort_order: 1 },
    { id: "m2", name: "Old", rate: 1, estimated_days: null, active: false, sort_order: 2 },
  ]);
  const r = quoteShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "IE" }, profiles: ps, freeShippingCoupon: false });
  assert.deepEqual(r.ok && r.options.map((o) => [o.rateId, o.amount]), [["m1", 4.5]]);
  assert.equal(quoteShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "US" }, profiles: ps, freeShippingCoupon: false }).ok, false);
});

test("no methods at all → free shipping to GB/IE (today's behaviour)", () => {
  const r = quoteShipping({ lines: [line], discountedSubtotal: 20, dest: { country: "GB" }, profiles: buildLegacyProfiles([]), freeShippingCoupon: false });
  assert.deepEqual(r.ok && r.options.map((o) => [o.rateId, o.amount]), [[LEGACY_FREE_RATE_ID, 0]]);
});

test("discount amounts", () => {
  assert.equal(discountAmount({ type: "percentage", value: 25 }, 120), 30);
  assert.equal(discountAmount({ type: "fixed", value: 30 }, 20), 20);
  assert.equal(discountAmount({ type: "percentage", value: 150 }, 20), 20);
  assert.equal(discountAmount({ type: "percentage", value: 10 }, 0), 0);
  assert.equal(discountAmount({ type: "percentage", value: null, percentage: "12.5" }, 80), 10);
});
