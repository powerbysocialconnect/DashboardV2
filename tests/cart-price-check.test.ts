import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { buildCheckoutLines } from "../lib/commerce/checkoutLines";
import { evaluateCartDiscount, subtotalChanged, toCartPriceLines } from "../lib/commerce/cartPrices";

const PID = "11111111-1111-4111-8111-111111111111";
const VID_S = "22222222-2222-4222-8222-222222222221";
const VID_L = "22222222-2222-4222-8222-222222222222";

function product(over: Record<string, unknown> = {}) {
  return {
    id: PID, name: "KS Running Sale", price: 10, compare_at_price: null, sale_price: 8,
    sale_starts_at: null, sale_ends_at: null, image_urls: [], stock: 20, status: "active",
    visibility: "visible", active: true, track_inventory: true, inventory_policy: "deny",
    requires_shipping: true, product_type: "physical", weight: 0, product_variants: [], product_modifiers: [],
    ...over,
  };
}
const NOW = new Date("2026-12-12T12:00:00Z");
const hours = (h: number) => new Date(NOW.getTime() + h * 3600_000).toISOString();

function priceOf(p: any, items: any[], now = NOW) {
  const r = buildCheckoutLines(items, new Map([[p.id, p]]), now, { modifiers: "lenient" });
  assert.ok(r.ok);
  return r.ok ? r : (null as never);
}

test("server price: sale running, ended and not started yet", () => {
  const item = [{ productId: PID, quantity: 1 }];
  assert.equal(priceOf(product({ sale_ends_at: hours(1) }), item).lines[0].unitAmount, 8);
  assert.equal(priceOf(product({ sale_ends_at: hours(-1) }), item).lines[0].unitAmount, 10);
  assert.equal(priceOf(product({ sale_starts_at: hours(1), sale_ends_at: hours(5) }), item).lines[0].unitAmount, 10);
  assert.equal(priceOf(product({ sale_starts_at: hours(-1), sale_ends_at: hours(5) }), item).lines[0].unitAmount, 8);
});

test("server price: variant lines are priced per variant, quantity above 1 multiplies", () => {
  const p = product({
    sale_price: null,
    product_variants: [
      { id: VID_S, price: 25, sale_price: 19, compare_at_price: null, stock: 5, active: true, product_variant_options: [] },
      { id: VID_L, price: 30, sale_price: null, compare_at_price: null, stock: 5, active: true, product_variant_options: [] },
    ],
    sale_ends_at: hours(2),
  });
  const r = priceOf(p, [{ productId: PID, variantId: VID_S, quantity: 3 }, { productId: PID, variantId: VID_L, quantity: 2 }]);
  const lines = toCartPriceLines(r.lines);
  assert.deepEqual(lines.map((l) => [l.variantId, l.unitAmount]), [[VID_S, 19], [VID_L, 30]]);
  assert.equal(r.subtotal, 19 * 3 + 30 * 2);
  // Same bag after the sale ended.
  const ended = priceOf({ ...p, sale_ends_at: hours(-1) }, [{ productId: PID, variantId: VID_S, quantity: 3 }]);
  assert.equal(ended.lines[0].unitAmount, 25);
  assert.equal(ended.subtotal, 75);
});

test("a changed subtotal is caught to the penny, an equal one is not", () => {
  assert.equal(subtotalChanged(8, 10), true);
  assert.equal(subtotalChanged(10, 10), false);
  assert.equal(subtotalChanged(19.999, 20), false);
  assert.equal(subtotalChanged(24, 23.99), true);
});

function adminWith(row: Record<string, unknown> | null) {
  const chain: any = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({ data: row, error: null }),
    single: async () => ({ data: row, error: null }),
  };
  return { from: () => chain } as any;
}
const DISC = { id: "d1", code: "SAVE10", type: "percentage", value: 10, percentage: 10, amount: null, min_order_amount: null, usage_limit: null, max_uses: null, uses_count: 0, starts_at: null, expires_at: null, is_active: true };

test("discount: percentage follows the new subtotal", async () => {
  const a = await evaluateCartDiscount(adminWith(DISC), "s", "save10", 20);
  assert.deepEqual([a.valid, a.amount], [true, 2]);
  const b = await evaluateCartDiscount(adminWith(DISC), "s", "save10", 25);
  assert.deepEqual([b.valid, b.amount], [true, 2.5]);
});

test("discount: minimum spend no longer met after a price drop", async () => {
  const row = { ...DISC, min_order_amount: 20 };
  const ok = await evaluateCartDiscount(adminWith(row), "s", "SAVE10", 25);
  assert.equal(ok.valid, true);
  const low = await evaluateCartDiscount(adminWith(row), "s", "SAVE10", 16);
  assert.deepEqual([low.valid, low.amount, low.minOrderAmount], [false, 0, 20]);
});

test("discount: unknown code is reported, not applied", async () => {
  const r = await evaluateCartDiscount(adminWith(null), "s", "NOPE", 20);
  assert.deepEqual([r.valid, r.amount], [false, 0]);
});

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("checkout route: stale expected_subtotal answers 409 before any payment", () => {
  const src = read("app/api/headless/stores/[id]/checkout/route.ts");
  const guard = src.indexOf("PRICE_CHANGED");
  assert.ok(guard > 0);
  assert.ok(src.indexOf("subtotalChanged") < src.indexOf("stripe") || guard < src.search(/stripe\.checkout|createCheckoutSession|checkout\.sessions/));
  assert.match(src, /expected_subtotal: z\.number\(\)[^\n]*optional\(\)/);
  assert.match(src, /status: 409/);
});

test("cart-prices route: server pricing only, no page-view record", () => {
  const src = read("app/api/headless/stores/[id]/cart-prices/route.ts");
  assert.match(src, /buildCheckoutLines/);
  assert.match(src, /evaluateCartDiscount/);
  assert.doesNotMatch(src, /page_views|pageview|track|insert\(/i);
  assert.doesNotMatch(src, /z\.object\(\{[^}]*\bprice\b/);
});

test("cart state: one request per opening, no made-up price, gated payment", () => {
  const src = read("packages/pixeo-theme-sdk/src/hooks/useCart.ts");
  assert.equal((src.match(/fetch\([^)]*cart-prices/g) || []).length, 1);
  assert.match(src, /inFlight/);
  assert.match(src, /pricesConfirmed =/);
  assert.match(src, /We could not check the latest prices\. Your bag is kept\. Try again\./);
  // A failed check never rewrites a price.
  const fail = src.slice(src.indexOf("setPriceError"));
  assert.doesNotMatch(fail.slice(0, 300), /setItems/);
});

test("cart page and checkout page: pay waits for a confirmed price and handles PRICE_CHANGED", () => {
  for (const f of ["app/store/[subdomain]/cart/CartPageClient.tsx", "app/store/[subdomain]/checkout/CheckoutPageClient.tsx"]) {
    const src = read(f);
    assert.match(src, /usePriceCheckOnOpen\(\)/, f);
    assert.match(src, /<PriceCheckNotice/, f);
    assert.match(src, /!pricesConfirmed/, f);
    assert.match(src, /expected_subtotal: subtotal/, f);
    assert.match(src, /PRICE_CHANGED[\s\S]{0,200}applyServerPrices[\s\S]{0,120}setIsCheckoutLoading\(false\)/, f);
  }
});

test("both drawers check prices when opened and show the notice", () => {
  for (const f of ["components/themes/shared/CartDrawer.tsx", "themes/beauty-klub/CartDrawer.tsx"]) {
    const src = read(f);
    assert.match(src, /usePriceCheckOnOpen\(isCartOpen\)/, f);
    assert.match(src, /<PriceCheckNotice/, f);
  }
});

test("notice is a polite live region with a retry button", () => {
  const src = read("components/themes/shared/PriceCheckNotice.tsx");
  assert.match(src, /role="status"/);
  assert.match(src, /aria-live="polite"/);
  assert.match(src, /Try again/);
  assert.match(src, /changed from/);
});
