import test from "node:test";
import assert from "node:assert/strict";
import { formatFreeShippingMessage, resolveFreeBar } from "../../lib/shipping/freeBar.ts";
import { resolveCartDrawerConfig } from "../../lib/themes/storefrontConfig.ts";
import type { ThemeDefinition } from "../../lib/themes/types.ts";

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

const theme = { cartDrawer: config } as ThemeDefinition;

test("live stores hide sample thresholds without a shipping rate", () => {
  const live = resolveCartDrawerConfig(theme);
  assert.equal(resolveFreeBar({ config: live, quoteFree: null, subtotal: 20, format: gbp }).show, false);
  const quoted = resolveFreeBar({ config: live, quoteFree: { threshold: 100, remaining: 80 }, subtotal: 20, format: gbp });
  assert.deepEqual([quoted.show, quoted.threshold], [true, 100]);
});

test("live stores keep a saved threshold even if it matches the sample", () => {
  const live = resolveCartDrawerConfig(theme, { cartDrawer: { freeDeliveryThreshold: 75 } });
  const s = resolveFreeBar({ config: live, quoteFree: null, subtotal: 80, format: gbp });
  assert.deepEqual([s.show, s.threshold, s.unlocked], [true, 75, true]);
});

test("a cleared threshold stays hidden on live stores", () => {
  const live = resolveCartDrawerConfig(theme, { cart: { freeDeliveryThreshold: 0 } });
  assert.equal(resolveFreeBar({ config: live, quoteFree: null, subtotal: 20, format: gbp }).show, false);
});

test("the preview retains the sample threshold", () => {
  const preview = resolveCartDrawerConfig(theme, null, null, true);
  const s = resolveFreeBar({ config: preview, quoteFree: null, subtotal: 20, format: gbp });
  assert.deepEqual([s.show, s.threshold, s.remaining], [true, 75, 55]);
});

test("theme source keeps the theme threshold", () => {
  const s = resolveFreeBar({ config: { ...config, freeDeliverySource: "theme" }, quoteFree: { threshold: 100, remaining: 20 }, subtotal: 80, format: gbp });
  assert.equal(s.threshold, 75);
});

test("hidden when the theme switch is off", () => {
  assert.equal(resolveFreeBar({ config: { ...config, freeDeliveryEnabled: false }, quoteFree: { threshold: 100, remaining: 5 }, subtotal: 95, format: gbp }).show, false);
});
