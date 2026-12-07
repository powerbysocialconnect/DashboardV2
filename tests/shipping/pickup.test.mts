import test from "node:test";
import assert from "node:assert/strict";
import { pickupMetadata, pickupSummary } from "../../lib/shipping/pickup.ts";

const loc = { id: "11111111-1111-4111-8111-111111111111", name: "Studio", address: { line1: "1 Mill Lane", city: "Leeds", postcode: "LS1 1AA", country: "GB" }, instructions: "Ring the bell" };

test("pickup summary shows name and address", () => {
  assert.equal(pickupSummary(loc), "Studio — 1 Mill Lane, Leeds, LS1 1AA");
  assert.equal(pickupSummary({ id: "x", name: "Shop", address: null }), "Shop");
});

test("pickup metadata carries the location id, readable method and instructions (Trace P3 #3)", () => {
  assert.deepEqual(pickupMetadata("Collect in store", loc), {
    pickup_location_id: loc.id,
    shipping_method: "Collect in store: Studio — 1 Mill Lane, Leeds, LS1 1AA",
    pickup_instructions: "Ring the bell",
  });
  assert.deepEqual(pickupMetadata("Collect", null), {});
});
