import test from "node:test";
import assert from "node:assert/strict";
import { formatFreeShippingMessage, resolveFreeBar } from "../../lib/shipping/freeBar.ts";

const gbp = (n: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n);
const config = {
  freeDeliveryEnabled: true,
  freeDeliveryThreshold: 75,
  freeDeliveryRemainingMessage: "Spend {amount} to unlock free shipping",
  freeDeliveryUnlockedMessage: "Free shipping unlocked",
};

test("message template", () => {
  assert.equal(formatFreeShippingMessage("Spend {amount} to unlock free shipping", { remaining: 12.5, threshold: 100 }, gbp), "Spend £12.50 to unlock free shipping");
  assert.equal(formatFreeShippingMessage("{amount} of {threshold}", { remaining: 1, threshold: 100 }, gbp), "£1.00 of £100.00");
});

test("the store's free_over rate wins over the theme threshold (bar and checkout agree)", () => {
  const s = resolveFreeBar({ config, quoteFree: { threshold: 100, remaining: 12.5 }, subtotal: 87.5, format: gbp });
  assert.deepEqual([s.show, s.threshold, s.remaining, s.unlocked, s.percent, s.message], [true, 100, 12.5, false, 88, "Spend £12.50 to unlock free shipping"]);
});

test("falls back to the theme threshold when the store has no free_over rate", () => {
  const s = resolveFreeBar({ config, quoteFree: null, subtotal: 80, format: gbp });
  assert.deepEqual([s.threshold, s.unlocked, s.message], [75, true, "Free shipping unlocked"]);
});

test("theme source keeps the theme threshold", () => {
  const s = resolveFreeBar({ config: { ...config, freeDeliverySource: "theme" }, quoteFree: { threshold: 100, remaining: 20 }, subtotal: 80, format: gbp });
  assert.equal(s.threshold, 75);
});

test("hidden when the theme switch is off", () => {
  assert.equal(resolveFreeBar({ config: { ...config, freeDeliveryEnabled: false }, quoteFree: { threshold: 100, remaining: 5 }, subtotal: 95, format: gbp }).show, false);
});
