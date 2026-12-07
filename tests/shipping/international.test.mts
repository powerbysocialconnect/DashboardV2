import test from "node:test";
import assert from "node:assert/strict";
import { matchZone } from "../../lib/shipping/zones.ts";
import { quoteShipping, shippingCountries, defaultShippingCountry } from "../../lib/shipping/quote.ts";
import { resolveCheckoutShipping } from "../../lib/shipping/checkoutShipping.ts";
import { buildLegacyProfiles, LEGACY_SHIPPING_COUNTRIES } from "../../lib/shipping/loadShippingConfig.ts";
import { guessStoreCountry, countryName, REGION_PRESETS, STRIPE_SHIPPING_COUNTRIES, REST_OF_WORLD } from "../../lib/shipping/countries.ts";
import { starterShippingPlan } from "../../lib/shipping/starter.ts";

const rate = (id: string, amount: number) => ({ id, name: id, kind: "flat", amount, min_value: null, max_value: null, free_over_amount: null, estimated_days: null, pickup_location_id: null, active: true, position: 0 });
const zone = (id: string, countries: string[], amount: number, position: number, postcode_patterns: string[] = []) => ({ id, name: id, countries, postcode_patterns, position, rates: [rate(id, amount)] });
// A US merchant: domestic, Canada/Mexico, NYC local, rest of world.
const us = [{ id: "p", is_default: true, zones: [
  zone("row", ["*"], 30, 0),
  zone("domestic", ["US"], 5, 1),
  zone("na", ["CA", "MX"], 12, 2),
  zone("nyc", ["US"], 2, 3, ["10001-10299"]),
] }];
const line = { productId: "a", qty: 1, unitPrice: 50, weightKg: 1, requiresShipping: true, profileId: null };

test("rest of world only applies where no other zone covers the country", () => {
  assert.equal(matchZone(us[0].zones, { country: "US", postcode: "94103" })!.id, "domestic");
  assert.equal(matchZone(us[0].zones, { country: "US", postcode: "10011" })!.id, "nyc");
  assert.equal(matchZone(us[0].zones, { country: "CA" })!.id, "na");
  assert.equal(matchZone(us[0].zones, { country: "JP" })!.id, "row");
});

test("quotes in any country the merchant covers", () => {
  const jp = quoteShipping({ lines: [line], discountedSubtotal: 50, dest: { country: "JP", postcode: null }, profiles: us as any, freeShippingCoupon: false });
  assert.deepEqual(jp.ok && jp.options.map((o) => o.amount), [30]);
});

test("rest of world expands to every Stripe country; Stripe-unsupported codes are dropped", () => {
  assert.equal(shippingCountries(us as any).length, STRIPE_SHIPPING_COUNTRIES.length);
  assert.ok(!STRIPE_SHIPPING_COUNTRIES.includes("IR"));
  const only = [{ id: "p", is_default: true, zones: [zone("x", ["NG", "GH", "IR"], 3, 0)] }];
  assert.deepEqual(shippingCountries(only as any), ["GH", "NG"]);
});

test("default country is the store's own country, never assumed GB", () => {
  assert.equal(defaultShippingCountry(us as any, "US"), "US");
  assert.equal(defaultShippingCountry(us as any, null), "US");
  const ng = [{ id: "p", is_default: true, zones: [zone("ng", ["NG"], 3, 0)] }];
  assert.equal(defaultShippingCountry(ng as any, null), "NG");
});

test("checkout with no address for a US store quotes the US, and Stripe accepts every same-price country", () => {
  const r = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 50, dest: null, profiles: us as any, freeShippingCoupon: false, storeCountry: "US" });
  assert.equal(r.ok && r.option?.rateId, "domestic");
  assert.deepEqual(r.ok && r.allowedCountries, ["US"]);
  const r2 = resolveCheckoutShipping({ lines: [line], discountedSubtotal: 50, dest: { country: "DE" }, profiles: us as any, freeShippingCoupon: false, storeCountry: "US" });
  assert.deepEqual(r2.ok && [r2.option?.amount, r2.allowedCountries], [30, ["DE"]]);
});

test("legacy stores keep GB/IE; a store with its own country and no setup ships domestically", () => {
  assert.deepEqual(buildLegacyProfiles([])[0].zones[0].countries, LEGACY_SHIPPING_COUNTRIES);
  assert.deepEqual(buildLegacyProfiles([], "CA")[0].zones[0].countries, ["CA"]);
  const methods = [{ id: "m", name: "Std", rate: 3, estimated_days: null, active: true, sort_order: 0 }];
  assert.deepEqual(buildLegacyProfiles(methods, "CA")[0].zones[0].countries, LEGACY_SHIPPING_COUNTRIES);
});

test("store country guess: own setting, then currency, then browser locale", () => {
  assert.equal(guessStoreCountry({ country: "ng", currency: "GBP" }), "NG");
  assert.equal(guessStoreCountry({ currency: "CAD" }), "CA");
  assert.equal(guessStoreCountry({ currency: "EUR", locale: "fr-FR" }), "FR");
  assert.equal(guessStoreCountry({ currency: "EUR" }), null);
});

test("starter plan: merchant's own country, optional rest of world, rates off until priced", () => {
  const plan = starterShippingPlan("au", { restOfWorld: true });
  assert.equal(plan.storeCountry, "AU");
  assert.deepEqual(plan.zones.map((z) => [z.name, z.countries, z.rate.active]), [["Australia", ["AU"], false], ["Rest of world", [REST_OF_WORLD], false]]);
  assert.throws(() => starterShippingPlan(""));
});

test("region presets cover more than the UK", () => {
  assert.ok(REGION_PRESETS.some((p) => p.id === "north_america"));
  assert.ok(REGION_PRESETS.some((p) => p.countries.includes(REST_OF_WORLD)));
  assert.equal(REGION_PRESETS.find((p) => p.id === "eu")!.countries.length, 27);
  assert.equal(countryName("DE"), "Germany");
});
