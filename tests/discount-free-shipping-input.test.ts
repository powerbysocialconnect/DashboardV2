import test from "node:test";
import assert from "node:assert/strict";
import { parseFreeShippingRuleInput } from "@/lib/discounts/freeShippingRuleInput";

test("free shipping off clears both rule columns", () => {
  const r = parseFreeShippingRuleInput({ free_shipping: false, free_shipping_countries: ["GB"], free_shipping_max_rate: 10 });
  assert.deepEqual(r, { ok: true, columns: { free_shipping_countries: null, free_shipping_max_rate: null } });
});

test("all countries and no cap save as null", () => {
  for (const body of [
    { free_shipping: true },
    { free_shipping: true, free_shipping_countries: null, free_shipping_max_rate: null },
    { free_shipping: true, free_shipping_countries: [], free_shipping_max_rate: "" },
  ]) {
    assert.deepEqual(parseFreeShippingRuleInput(body), {
      ok: true,
      columns: { free_shipping_countries: null, free_shipping_max_rate: null },
    });
  }
});

test("valid countries are upper-cased and de-duplicated; cap kept", () => {
  const r = parseFreeShippingRuleInput({ free_shipping: true, free_shipping_countries: ["gb", "GB", " ie ", "xx1"], free_shipping_max_rate: "10" });
  assert.deepEqual(r, { ok: true, columns: { free_shipping_countries: ["GB", "IE"], free_shipping_max_rate: 10 } });
  const zero = parseFreeShippingRuleInput({ free_shipping: true, free_shipping_max_rate: 0 });
  assert.equal(zero.ok && zero.columns.free_shipping_max_rate, 0);
});

test("countries with no valid ISO-2 code are rejected", () => {
  for (const countries of [["", "123"], ["United Kingdom"], [null]]) {
    const r = parseFreeShippingRuleInput({ free_shipping: true, free_shipping_countries: countries });
    assert.equal(r.ok, false);
  }
  assert.equal(parseFreeShippingRuleInput({ free_shipping: true, free_shipping_countries: "GB" }).ok, false);
});

test("invalid or negative caps are rejected", () => {
  for (const cap of [-1, "-0.5", "abc", Number.NaN, Number.POSITIVE_INFINITY, {}, true]) {
    const r = parseFreeShippingRuleInput({ free_shipping: true, free_shipping_max_rate: cap });
    assert.equal(r.ok, false, `cap ${String(cap)} should fail`);
  }
});
