import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { discountAmount } from "../lib/discounts/discountAmount";
import { resolveCheckoutShipping } from "../lib/shipping/checkoutShipping";
import { buildCheckoutLines } from "../lib/commerce/checkoutLines";
import { evaluateCartDiscount, priceBag, subtotalChanged, toCartPriceLines } from "../lib/commerce/cartPrices";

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
  assert.match(src, /priceBag/);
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
    assert.match(src, /PRICE_CHANGED[\s\S]{0,200}applyServerPrices[\s\S]{0,500}setIsCheckoutLoading\(false\)/, f);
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

const PID2 = "33333333-3333-4333-8333-333333333333";
const MISSING = "44444444-4444-4444-8444-444444444444";

test("bag: a deleted product is named as a problem and the other line is still priced", () => {
  const p = product({ sale_price: null, price: 12 });
  const r = priceBag(
    [{ productId: MISSING, quantity: 1 }, { productId: PID, quantity: 2 }] as any,
    new Map([[p.id, p]]),
    NOW
  );
  assert.equal(r.problems, 1);
  assert.deepEqual([r.lines[0].unitAmount, r.lines[0].problem?.code], [null, "UNAVAILABLE"]);
  assert.equal(r.lines[1].unitAmount, 12);
  assert.equal(r.subtotal, 24);
});

test("bag: a removed variant and an unavailable product are both 'no longer available'", () => {
  const p = product({ sale_price: null, product_variants: [{ id: VID_S, price: 25, sale_price: null, compare_at_price: null, stock: 5, active: true, product_variant_options: [] }] });
  const hidden = product({ id: PID2, status: "draft", active: false });
  const r = priceBag(
    [{ productId: PID, variantId: VID_L, quantity: 1 }, { productId: PID2, quantity: 1 }] as any,
    new Map([[p.id, p], [hidden.id, hidden]]),
    NOW
  );
  assert.deepEqual(r.lines.map((l) => l.problem?.code), ["UNAVAILABLE", "UNAVAILABLE"]);
});

test("bag: not enough stock names the count left", () => {
  const p = product({ sale_price: null, stock: 3 });
  const r = priceBag([{ productId: PID, quantity: 5 }] as any, new Map([[p.id, p]]), NOW);
  assert.equal(r.lines[0].problem?.code, "OUT_OF_STOCK");
  assert.equal(r.lines[0].problem?.available, 3);
});

test("bag: the same item in two lines that together exceed stock flags the last line", () => {
  const p = product({ sale_price: null, stock: 4 });
  const r = priceBag([{ productId: PID, quantity: 3 }, { productId: PID, quantity: 3 }] as any, new Map([[p.id, p]]), NOW);
  assert.equal(r.problems, 1);
  assert.equal(r.lines[1].problem?.code, "OUT_OF_STOCK");
  assert.equal(r.lines[0].unitAmount, 10);
});

test("discount: lowering 10% to 5% changes the amount the server expects", async () => {
  const seen = await evaluateCartDiscount(adminWith(DISC), "s", "SAVE10", 24);
  const lowered = await evaluateCartDiscount(adminWith({ ...DISC, value: 5, percentage: 5 }), "s", "SAVE10", 24);
  assert.equal(seen.amount, 2.4);
  assert.equal(lowered.amount, 1.2);
  assert.equal(subtotalChanged(seen.amount, lowered.amount), true);
  assert.deepEqual([lowered.type, lowered.value], ["percentage", 5]);
});

test("checkout route: a changed discount amount answers 409 with the new numbers", () => {
  const src = read("app/api/headless/stores/[id]/checkout/route.ts");
  assert.match(src, /expected_discount: z\.number\(\)[^\n]*optional\(\)/);
  assert.match(src, /subtotalChanged\(expected_discount/);
  assert.match(src, /PRICE_CHANGED[\s\S]{0,500}discount,/);
  for (const f of ["app/store/[subdomain]/cart/CartPageClient.tsx", "app/store/[subdomain]/checkout/CheckoutPageClient.tsx"]) {
    assert.match(read(f), /expected_discount:/);
  }
});

test("price request: ten second limit ends in the error state with Try again", () => {
  const src = read("packages/pixeo-theme-sdk/src/hooks/useCart.ts");
  assert.match(src, /PRICE_CHECK_TIMEOUT_MS = 10000/);
  assert.match(src, /new AbortController\(\)/);
  assert.match(src, /signal: controller\.signal/);
  assert.match(src, /clearTimeout\(timer\)/);
  assert.match(src, /controller\.signal\.aborted \? PRICE_CHECK_SLOW/);
});

test("after a line problem the bag is rechecked once when it changes, not on network errors", () => {
  const src = read("packages/pixeo-theme-sdk/src/hooks/useCart.ts");
  assert.match(src, /priceStatus === 'problem'/);
  assert.doesNotMatch(src, /priceStatus === 'error'[^\n]*refreshPrices\(\)/);
});

test("notice names the product, offers Remove, and never shows a raw id message", () => {
  const src = read("components/themes/shared/PriceCheckNotice.tsx");
  assert.match(src, /is no longer available\. Remove it to continue/);
  assert.match(src, /data-testid="line-problem"/);
  assert.match(src, /removeItem\(i\.id\)/);
  assert.match(src, /export function focusPriceCheckNotice/);
  assert.doesNotMatch(src, /was not found/);
});

test("after a 409 the notice is scrolled into view and focused; no-photo lines get the bag placeholder", () => {
  for (const f of ["app/store/[subdomain]/cart/CartPageClient.tsx", "app/store/[subdomain]/checkout/CheckoutPageClient.tsx"]) {
    assert.match(read(f), /applyServerPrices\(sentItems, data\.error,[\s\S]{0,500}focusPriceCheckNotice/);
  }
  const co = read("app/store/[subdomain]/checkout/CheckoutPageClient.tsx");
  assert.equal((co.match(/<img src=\{item\.image\}/g) || []).length, 2);
  assert.equal((co.match(/\{item\.image \? \(/g) || []).length, 2);
});

test("bag size and a rejected code: quantity capped at 99, drawer follows discountApplies", () => {
  assert.match(read("packages/pixeo-theme-sdk/src/hooks/useCart.ts"), /MAX_LINE_QUANTITY = 99/);
  assert.match(read("components/themes/shared/CartDrawer.tsx"), /discount && discountApplies/);
  assert.match(read("components/themes/shared/CartDrawer.tsx"), /discountApplies \? discount\?\.code/);
});

// What the page does: whole-penny line sums, the shared discountAmount, total = subtotal - off.
function pageSide(unit: number, qty: number, pct: number) {
  const subtotal = (Math.round(unit * 100) * qty) / 100;
  const off = discountAmount({ type: "percentage", value: pct }, subtotal);
  const total = Math.max(0, Math.round((subtotal - off) * 100) / 100);
  return { subtotal, off, total, expected: Math.round((subtotal - total) * 100) / 100 };
}

test("rounding: the four half-penny examples agree between page and server", async () => {
  const cases: [number, number, number, number][] = [[2.9, 1, 5, 0.15], [1.45, 2, 5, 0.15], [0.7, 3, 5, 0.11], [5.7, 1, 5, 0.29]];
  for (const [unit, qty, pct, want] of cases) {
    const page = pageSide(unit, qty, pct);
    const row = { ...DISC, value: pct, percentage: pct };
    const server = await evaluateCartDiscount(adminWith(row), "s", "SAVE10", page.subtotal);
    assert.equal(server.amount, want, `server ${unit}x${qty} ${pct}%`);
    assert.equal(page.expected, server.amount, `page ${unit}x${qty} ${pct}%`);
    assert.equal(subtotalChanged(page.expected, server.amount), false);
  }
});

test("rounding: page and server agree on every price, quantity and rate tried", async () => {
  let checked = 0;
  for (const pct of [5, 10, 15, 20, 25, 30, 50]) {
    const row = { ...DISC, value: pct, percentage: pct };
    const admin = adminWith(row);
    for (let pence = 1; pence <= 20000; pence += 7) {
      for (const qty of [1, 2, 3]) {
        const page = pageSide(pence / 100, qty, pct);
        const server = await evaluateCartDiscount(admin, "s", "SAVE10", page.subtotal);
        if (subtotalChanged(page.expected, server.amount)) assert.fail(`${pence}p x${qty} at ${pct}%: page ${page.expected}, server ${server.amount}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 50000);
});

test("rounding: the page uses the shared calculation, not its own", () => {
  const src = read("packages/pixeo-theme-sdk/src/hooks/useCart.ts");
  assert.match(src, /import \{ discountAmount \} from/);
  assert.doesNotMatch(src, /Math\.round\(off \* 100\)/);
  assert.match(src, /cents\(item\.price\) \* item\.quantity/);
});

test("discount: an old code with a null value reports its real rate", async () => {
  const old = { ...DISC, value: null, percentage: 5 };
  const r = await evaluateCartDiscount(adminWith(old), "s", "SAVE10", 24);
  assert.deepEqual([r.valid, r.amount, r.type, r.value], [true, 1.2, "percentage", 5]);
  const fixed = { ...DISC, type: "fixed", value: null, percentage: null, amount: 4 };
  const f = await evaluateCartDiscount(adminWith(fixed), "s", "SAVE10", 24);
  assert.deepEqual([f.amount, f.value], [4, 4]);
});

test("a 409 is never silent and the next press uses the store's amount", () => {
  const hook = read("packages/pixeo-theme-sdk/src/hooks/useCart.ts");
  assert.match(hook, /!changed && opts\?\.silentMessage/);
  assert.match(hook, /serverDiscountFor\.cents === cents\(subtotal\)/);
  for (const f of ["app/store/[subdomain]/cart/CartPageClient.tsx", "app/store/[subdomain]/checkout/CheckoutPageClient.tsx"]) {
    assert.match(read(f), /silentMessage: "Your total has been updated\. Check it, then pay again\."/);
  }
});

test("bag: one item on two lines flags the line that does not fit, not another product", () => {
  const p = product({ sale_price: null, stock: 8 });
  const other = product({ id: PID2, sale_price: null, stock: 50, name: "B" });
  const r = priceBag(
    [{ productId: PID, quantity: 5 }, { productId: PID, quantity: 5 }, { productId: PID2, quantity: 1 }] as any,
    new Map([[p.id, p], [other.id, other]]),
    NOW
  );
  assert.deepEqual(r.lines.map((l) => l.problem?.code ?? null), [null, "OUT_OF_STOCK", null]);
  assert.equal(r.lines[1].problem?.available, 3);
  assert.equal(r.lines[2].unitAmount, 10);
  assert.equal(r.subtotal, 60);
});

test("checkout: the notice total includes delivery and a 100% code is not shown at full price", () => {
  const src = read("app/store/[subdomain]/checkout/CheckoutPageClient.tsx");
  assert.match(src, /const finalTotal = total \+ shippingCost;/);
});

test("409 notice shows no amount on cart or checkout; the page Total (with delivery) is the only number", () => {
  for (const f of ["app/store/[subdomain]/cart/CartPageClient.tsx", "app/store/[subdomain]/checkout/CheckoutPageClient.tsx"]) {
    const src = read(f);
    assert.match(src, /silentMessage: "Your total has been updated\. Check it, then pay again\."/);
    assert.doesNotMatch(src, /The total is now/);
  }
});

test("pay cannot be pressed on an old delivery quote, and a repriced bag asks for a fresh one", () => {
  const hook = read("lib/shipping/useShippingQuote.ts");
  assert.match(hook, /settled: doneFor === key && !state\.loading/);
  assert.match(hook, /input\.items\.map\(\(i\) => i\.price/);
  assert.match(hook, /\}, \[input\.storeId, input\.enabled, body, key\]\)/);
  const cart = read("app/store/[subdomain]/cart/CartPageClient.tsx");
  assert.match(cart, /!quote\.settled\) return;/);
  assert.match(cart, /disabled=\{isCheckoutLoading[^}]*!quote\.settled\}/);
  const co = read("app/store/[subdomain]/checkout/CheckoutPageClient.tsx");
  assert.match(co, /const shippingPending = !quote\.settled \|\|/);
  assert.match(co, /shippingPending\) return;/);
  assert.match(co, /disabled=\{isCheckoutLoading[^}]*shippingPending\}/);
});

test("unsettled delivery quote: 'Calculating...' for delivery and Total on cart and checkout, never FREE or a total without delivery", () => {
  const cart = read("app/store/[subdomain]/cart/CartPageClient.tsx");
  assert.match(cart, /!quote\.settled \? "Calculating\.\.\." : quote\.error \? "—"/);
  assert.match(cart, /quote\.nothingToShip \? "FREE"/);
  assert.match(cart, /quote\.settled \? formatPrice\(finalTotal[^\n]*Calculating\.\.\./);
  const co = read("app/store/[subdomain]/checkout/CheckoutPageClient.tsx");
  assert.match(co, /shippingPending \? 'Calculating\.\.\.' : selectedShippingId/);
  assert.match(co, /shippingPending \? <span[^\n]*Calculating\.\.\.[^\n]*: formatPrice\(finalTotal/);
});

const rate = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, kind: "flat", amount: 4, min_value: null, max_value: null, free_over_amount: null, estimated_days: null, pickup_location_id: null, active: true, position: 0, ...over });
const profiles = [{ id: "p", is_default: true, zones: [{ id: "z", name: "UK", countries: ["GB"], postcode_patterns: [], position: 0, rates: [rate("std")] }] }];
const shipLine = { productId: "a", qty: 1, unitPrice: 20, weightKg: 1, requiresShipping: true, profileId: null };

test("100% code with paid delivery: items are free, only delivery is charged", async () => {
  const row = { ...DISC, value: 100, percentage: 100 };
  const d = await evaluateCartDiscount(adminWith(row), "s", "SAVE10", 20);
  assert.deepEqual([d.valid, d.amount], [true, 20]);
  const page = pageSide(20, 1, 100);
  assert.equal(page.total, 0);
  const ship = resolveCheckoutShipping({ lines: [shipLine], discountedSubtotal: 20 - d.amount, dest: { country: "GB" }, profiles: profiles as any, freeShippingCoupon: false, requestedRateId: "std" });
  assert.equal(ship.ok && ship.option?.amount, 4);
  assert.equal(page.total + 4, 4);
});

test("100% code with free delivery: the whole order is 0.00 and the request still builds", async () => {
  const row = { ...DISC, value: 100, percentage: 100 };
  const d = await evaluateCartDiscount(adminWith(row), "s", "SAVE10", 20);
  const ship = resolveCheckoutShipping({ lines: [shipLine], discountedSubtotal: 20 - d.amount, dest: { country: "GB" }, profiles: profiles as any, freeShippingCoupon: true, requestedRateId: "std" });
  assert.equal(ship.ok && ship.option?.amount, 0);
  assert.equal(pageSide(20, 1, 100).total, 0);
});
