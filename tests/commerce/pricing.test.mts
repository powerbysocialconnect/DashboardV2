import test from "node:test";
import assert from "node:assert/strict";
import { getEffectivePrice, isSaleActive } from "../../lib/commerce/pricing.ts";

const windowed = {
  price: 40,
  sale_price: 30,
  sale_starts_at: "2026-12-10T00:00:00Z",
  sale_ends_at: "2026-12-20T00:00:00Z",
};

test("sale applies from the exact start instant", () => {
  assert.deepEqual(getEffectivePrice(windowed, new Date("2026-12-10T00:00:00Z")), {
    price: 30,
    wasPrice: 40,
    onSale: true,
  });
});

test("sale stops at the exact end instant", () => {
  assert.deepEqual(getEffectivePrice(windowed, new Date("2026-12-20T00:00:00Z")), {
    price: 40,
    wasPrice: null,
    onSale: false,
  });
});

test("sale before start is not applied", () => {
  assert.equal(getEffectivePrice(windowed, new Date("2026-12-09T23:59:59Z")).price, 40);
});

test("open-ended sale (no window) applies", () => {
  assert.equal(getEffectivePrice({ price: 40, sale_price: 25 }, new Date()).price, 25);
});

test("compare-at above price shows as was-price", () => {
  assert.deepEqual(getEffectivePrice({ price: 40, compare_at_price: 50 }, new Date()), {
    price: 40,
    wasPrice: 50,
    onSale: true,
  });
});

test("compare-at at or below price is ignored", () => {
  assert.deepEqual(getEffectivePrice({ price: 40, compare_at_price: 40 }, new Date()), {
    price: 40,
    wasPrice: null,
    onSale: false,
  });
});

test("sale price at or above price is ignored", () => {
  assert.equal(getEffectivePrice({ price: 40, sale_price: 40 }, new Date()).onSale, false);
  assert.equal(getEffectivePrice({ price: 40, sale_price: 45 }, new Date()).price, 40);
});

test("during a sale the higher of compare-at and price is the was-price", () => {
  assert.deepEqual(
    getEffectivePrice({ price: 40, compare_at_price: 60, sale_price: 30 }, new Date()),
    { price: 30, wasPrice: 60, onSale: true }
  );
});

test("string numerics from Postgres are handled and rounded to pennies", () => {
  assert.deepEqual(
    getEffectivePrice({ price: "19.999" as any, sale_price: "9.995" as any }, new Date()),
    { price: 10, wasPrice: 20, onSale: true }
  );
});

test("isSaleActive", () => {
  assert.equal(isSaleActive({ sale_price: null }, new Date()), false);
  assert.equal(isSaleActive({ sale_price: 1, sale_ends_at: "2000-01-01T00:00:00Z" }, new Date()), false);
});
