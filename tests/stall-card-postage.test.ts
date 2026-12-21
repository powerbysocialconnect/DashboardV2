import assert from "node:assert/strict";
import test from "node:test";
import { stallCardPostageMajor, type SellerShippingService } from "../lib/stalls/shipping";

const standard449: SellerShippingService = {
  id: "rm-48",
  carrierName: "Royal Mail",
  serviceName: "Tracked 48",
  speed: "Standard",
  tracked: true,
  priceMinor: 449,
};

const express795: SellerShippingService = {
  id: "dpd-exp",
  carrierName: "DPD",
  serviceName: "Next Day",
  speed: "Express",
  tracked: true,
  priceMinor: 795,
};

test("falls back to item postagePounds when no services are saved", () => {
  assert.equal(stallCardPostageMajor({ pricePounds: 25, postagePounds: 2.4 }, null), 2.4);
  assert.equal(stallCardPostageMajor({ pricePounds: 25, postagePounds: 2.4 }, { services: [] }), 2.4);
});

test("uses the cheapest saved service instead of item postage_price", () => {
  assert.equal(
    stallCardPostageMajor(
      { pricePounds: 25, postagePounds: 2.4 },
      { services: [express795, standard449], freeOverMinor: null }
    ),
    4.49
  );
});

test("applies freeOverMinor rule on Standard services like computeCartPostageMinor", () => {
  // Below threshold: pays cheapest Standard (£4.49)
  assert.equal(
    stallCardPostageMajor(
      { pricePounds: 40, postagePounds: 2.4 },
      { services: [standard449, express795], freeOverMinor: 5000 }
    ),
    4.49
  );
  // At/above threshold: Standard becomes free (0)
  assert.equal(
    stallCardPostageMajor(
      { pricePounds: 50, postagePounds: 2.4 },
      { services: [standard449, express795], freeOverMinor: 5000 }
    ),
    0
  );
  // Express-only stall ignores freeOverMinor
  assert.equal(
    stallCardPostageMajor(
      { pricePounds: 100, postagePounds: 2.4 },
      { services: [express795], freeOverMinor: 5000 }
    ),
    7.95
  );
});

test("digital items always return 0 postage", () => {
  assert.equal(
    stallCardPostageMajor(
      { pricePounds: 15, postagePounds: 2.4, digital: true },
      { services: [standard449], freeOverMinor: null }
    ),
    0
  );
});
