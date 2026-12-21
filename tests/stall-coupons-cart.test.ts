import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateStallOrderTotals, poundsToPence } from "../lib/stalls/pricing";
import { stallPostageMinor, type SellerShippingService } from "../lib/stalls/shipping";
import { buildStallCheckoutBody, discountBoxMode } from "../components/themes/stall-kit/discountMode";

const proStall = { discountCodes: true };
const basicStall = { discountCodes: false };

describe("coupon box: where it shows", () => {
  it("is live only on a real Pro stall", () => {
    assert.deepEqual(discountBoxMode({ stall: proStall, isPreview: false, isSample: false, isDemo: false }), { show: true, live: true });
    assert.deepEqual(discountBoxMode({ stall: basicStall, isPreview: false, isSample: false, isDemo: false }), { show: false, live: false });
  });
  it("shows but never checks in the editor preview of a Pro stall", () => {
    assert.deepEqual(discountBoxMode({ stall: proStall, isPreview: true, isSample: true, isDemo: false }), { show: true, live: false });
  });
  it("stays hidden in the editor preview of a stall without Pro", () => {
    assert.deepEqual(discountBoxMode({ stall: basicStall, isPreview: true, isSample: true, isDemo: false }), { show: false, live: false });
  });
  it("shows in sample and demo carts, never live", () => {
    assert.deepEqual(discountBoxMode({ stall: null, isPreview: false, isSample: true, isDemo: false }), { show: true, live: false });
    assert.deepEqual(discountBoxMode({ stall: basicStall, isPreview: false, isSample: true, isDemo: true }), { show: true, live: false });
  });
});

describe("Foil Pop cart total with a code", () => {
  const service: SellerShippingService = {
    id: "svc-1",
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "2 to 3 days",
    tracked: true,
    priceMinor: 395,
  } as unknown as SellerShippingService;
  const lines = [
    { pricePence: poundsToPence(20), quantity: 1, postagePence: 0 },
    { pricePence: poundsToPence(15), quantity: 2, postagePence: 0 },
  ];
  const subtotal = 5000;
  const postage = stallPostageMinor({ lines: [{ postageMinor: 0 }], service, subtotalMinor: subtotal, freeOverMinor: null });

  it("takes the discount off items, then works Buyer Protection out on what is left", () => {
    const plain = calculateStallOrderTotals(lines, postage, "GBP", true, 0);
    const off = calculateStallOrderTotals(lines, postage, "GBP", true, 500);
    assert.equal(off.discountPence, 500);
    assert.equal(off.postagePence, postage);
    assert.ok(off.buyerProtectionPence < plain.buyerProtectionPence);
    assert.equal(off.totalPence, subtotal - 500 + postage + off.buyerProtectionPence);
  });
  it("never discounts below zero and leaves a no-code cart unchanged", () => {
    assert.equal(calculateStallOrderTotals(lines, postage, "GBP", true, 999999).discountPence, subtotal);
    assert.equal(
      calculateStallOrderTotals(lines, postage, "GBP", true).totalPence,
      calculateStallOrderTotals(lines, postage, "GBP", true, 0).totalPence
    );
  });
  it("uses the same discount argument as the shared cart", () => {
    const foil = readFileSync("themes/foil-pop/FoilCart.tsx", "utf8");
    const shared = readFileSync("components/themes/stall-kit/StallCartDrawer.tsx", "utf8");
    assert.match(foil, /const discountMinor = discount\.applied\?\.discountMinor \?\? 0/);
    assert.match(foil, /calculateStallOrderTotals\(orderLines, bag\.priceOf\(chosen\), currency, bpOn, discountMinor\)/);
    assert.match(shared, /const discountMinor = discount\.applied\?\.discountMinor \?\? 0/);
    assert.match(shared, /bpOn,\s*discountMinor/);
    assert.match(foil, /discountCode: discount\.applied\?\.code/);
    assert.match(foil, /<StallDiscountBox state=\{discount\}/);
  });
});

describe("checkout body", () => {
  const items = [{ id: "prod-1|M", quantity: 2, offerToken: undefined }, { id: "prod-2", quantity: 1, offerToken: "tok" }];
  it("carries the applied code and nothing else about the amount", () => {
    const body = buildStallCheckoutBody({ items, shippingServiceId: "svc-1", buyerCountry: "GB", digitalWaiverAccepted: false, discountCode: "SPRING10" });
    assert.equal(body.discountCode, "SPRING10");
    assert.deepEqual(body.items, [
      { productId: "prod-1", quantity: 2, offerToken: undefined },
      { productId: "prod-2", quantity: 1, offerToken: "tok" },
    ]);
    assert.equal(body.shippingServiceId, "svc-1");
    assert.ok(!("discountMinor" in body) && !("totalPence" in body));
  });
  it("has no discountCode key without a code", () => {
    const body = buildStallCheckoutBody({ items, shippingServiceId: undefined, buyerCountry: "GB", digitalWaiverAccepted: false, discountCode: null });
    assert.ok(!("discountCode" in body));
  });
});
