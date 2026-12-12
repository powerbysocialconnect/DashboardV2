import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildCheckoutBody, startCheckout, CHECKOUT_FALLBACK_MESSAGE } from "../lib/commerce/startCheckout";
import { deliveryChoiceNeeded } from "../lib/shipping/deliveryChoice";
import { postcodeCountries, quoteShipping, shippingCountries } from "../lib/shipping/quote";
import { recheckDeliveryZone } from "../lib/shipping/deliveryRecheck";
import { saveCheckoutHandoff, readCheckoutHandoff, keepIfOffered } from "../lib/commerce/checkoutHandoff";
import { orderAddressFromSession } from "../lib/orders/stripeOrderAddress";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");

const ITEM = { id: "l1", product_id: "11111111-1111-4111-8111-111111111111", quantity: 2, price: 10, variant_id: null } as any;
const BASE = {
  storeId: "store-1",
  subdomain: "demo",
  origin: "http://localhost:5432",
  items: [ITEM],
  expectedSubtotal: 20,
  expectedDiscount: 0,
};
const reply = (status: number, body: unknown) => (async () => ({ status, json: async () => body })) as any;

test("the request carries the chosen delivery option, country and postcode, and comes back to the cart", () => {
  const body: any = buildCheckoutBody({ ...BASE, country: "gb", postcode: " SW1A 1AA ", shippingRateId: "rate-2", orderNote: "Leave at door", discountCode: "SAVE" });
  assert.equal(body.shipping_rate_id, "rate-2");
  assert.deepEqual(body.shipping_address, { country: "GB", postcode: "SW1A 1AA" });
  assert.equal(body.order_note, "Leave at door");
  assert.equal(body.discount_code, "SAVE");
  assert.equal(body.expected_subtotal, 20);
  assert.equal(body.items.length, 1);
  assert.equal(body.success_url, "http://localhost:5432/store/demo/success?session_id={CHECKOUT_SESSION_ID}");
  assert.equal(body.cancel_url, "http://localhost:5432/store/demo/cart");
});

test("a bag with nothing to ship sends no destination and no delivery option", () => {
  const body: any = buildCheckoutBody({ ...BASE, country: null, shippingRateId: null });
  assert.equal("shipping_address" in body, false);
  assert.equal("shipping_rate_id" in body, false);
});

test("Stripe link, changed price, paused store, server error and no network all end in a clear result", async () => {
  assert.deepEqual(await startCheckout(BASE, reply(200, { url: "https://checkout.stripe.com/c/x" })), { kind: "redirect", url: "https://checkout.stripe.com/c/x" });
  const changed = await startCheckout(BASE, reply(409, { error: { code: "PRICE_CHANGED", subtotal: 22 } }));
  assert.equal(changed.kind, "price_changed");
  const paused = await startCheckout(BASE, reply(403, { error: { code: "CHECKOUT_PAUSED", message: "Checkout is temporarily paused for this store." } }));
  assert.deepEqual(paused, { kind: "error", message: "Checkout is temporarily paused for this store." });
  const bad = await startCheckout(BASE, reply(400, { error: { code: "SHIPPING_RATE_INVALID", message: "That delivery option is no longer available." } }));
  assert.deepEqual(bad, { kind: "error", message: "That delivery option is no longer available." });
  const nothing = await startCheckout(BASE, reply(500, {}));
  assert.deepEqual(nothing, { kind: "error", message: CHECKOUT_FALLBACK_MESSAGE });
  const offline = await startCheckout(BASE, (async () => { throw new Error("offline"); }) as any);
  assert.deepEqual(offline, { kind: "error", message: CHECKOUT_FALLBACK_MESSAGE });
});

test("a 100% code still goes to Stripe (the server decides there is nothing to pay)", async () => {
  const sent: any[] = [];
  const f = (async (_u: string, init: any) => { sent.push(JSON.parse(init.body)); return { status: 200, json: async () => ({ url: "https://checkout.stripe.com/c/free" }) }; }) as any;
  const r = await startCheckout({ ...BASE, discountCode: "FREE100", expectedDiscount: 20 }, f);
  assert.equal(r.kind, "redirect");
  assert.equal(sent[0].expected_discount, 20);
  assert.equal(sent[0].discount_code, "FREE100");
});

const OK = (over: Record<string, unknown> = {}) => ({
  ok: true,
  options: [{ rateId: "a" }],
  countries: ["GB"],
  postcodeCountries: [],
  dest: { country: "GB" },
  ...over,
});

test("Buy now goes straight to Stripe only when there is nothing to choose", () => {
  assert.equal(deliveryChoiceNeeded(OK()), false); // one rate, one country
  assert.equal(deliveryChoiceNeeded({ ok: false, reason: "nothing_to_ship" }), false); // digital only
  assert.equal(deliveryChoiceNeeded(OK({ options: [{ rateId: "a" }, { rateId: "b" }] })), true); // several rates
  assert.equal(deliveryChoiceNeeded(OK({ countries: ["GB", "FR"] })), true); // two countries
  assert.equal(deliveryChoiceNeeded(OK({ postcodeCountries: ["GB"] })), true); // price depends on postcode
  assert.equal(deliveryChoiceNeeded(OK({ postcodeCountries: ["IE"] })), false); // postcode zone elsewhere only
  assert.equal(deliveryChoiceNeeded({ ok: false, reason: "no_zone" }), true); // no delivery to that country: show why
  assert.equal(deliveryChoiceNeeded({ error: { code: "CHECKOUT_PAUSED" } } as any), true);
  assert.equal(deliveryChoiceNeeded(null), true);
});

const rate = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, kind: "flat", amount: 4, min_value: null, max_value: null, free_over_amount: null, estimated_days: null, pickup_location_id: null, active: true, position: 0, ...over });
const zone = (id: string, countries: string[], rates: any[], postcode_patterns: string[] = []) => ({ id, name: id, countries, postcode_patterns, position: 0, rates });
const line = { productId: "a", qty: 1, unitPrice: 20, weightKg: 1, requiresShipping: true, profileId: null };
const quote = (profiles: any[], dest: any, lines: any[] = [line]) => quoteShipping({ lines, discountedSubtotal: 20, dest, profiles, freeShippingCoupon: null });

test("delivery cases the bag has to cope with", () => {
  // one rate
  const one = [{ id: "p", is_default: true, zones: [zone("uk", ["GB"], [rate("std")])] }];
  assert.equal((quote(one, { country: "GB" }) as any).options.length, 1);
  // several rates, cheapest first, with a pickup option at no charge
  const many = [{ id: "p", is_default: true, zones: [zone("uk", ["GB"], [rate("exp", { amount: 9 }), rate("std"), rate("pick", { kind: "pickup", amount: 0 })])] }];
  const q: any = quote(many, { country: "GB" });
  assert.deepEqual(q.options.map((o: any) => [o.rateId, o.amount]), [["pick", 0], ["std", 4], ["exp", 9]]);
  // two countries, different prices
  const two = [{ id: "p", is_default: true, zones: [zone("uk", ["GB"], [rate("uk", { amount: 4 })]), zone("eu", ["FR"], [rate("eu", { amount: 12 })])] }];
  assert.deepEqual(shippingCountries(two as any), ["FR", "GB"]);
  assert.equal((quote(two, { country: "GB" }) as any).options[0].amount, 4);
  assert.equal((quote(two, { country: "FR" }) as any).options[0].amount, 12);
  // no delivery to that country
  assert.deepEqual(quote(two, { country: "US" }), { ok: false, reason: "no_zone" });
  // digital only
  assert.deepEqual(quote(one, { country: "GB" }, [{ ...line, requiresShipping: false }]), { ok: false, reason: "nothing_to_ship" });
  // postcode decides the price: the picker asks for it only for that country
  const pc = [{ id: "p", is_default: true, zones: [zone("isles", ["GB"], [rate("isles", { amount: 15 })], ["IV", "KW"]), zone("uk", ["GB"], [rate("std")]), zone("ie", ["IE"], [rate("ie", { amount: 8 })])] }];
  assert.deepEqual(postcodeCountries(pc as any), ["GB"]);
  assert.equal((quote(pc, { country: "GB", postcode: "IV1 1AA" }) as any).options[0].amount, 15);
  assert.equal((quote(pc, { country: "GB", postcode: "SW1A 1AA" }) as any).options[0].amount, 4);
});

test("the quote answer says which countries need a postcode, and nothing existing changed", () => {
  const route = read("app/api/headless/stores/[id]/shipping-quote/route.ts");
  assert.equal((route.match(/postcodeCountries: postcodeNeeded/g) || []).length, 3);
  for (const key of ["ok: true", "options: quote.options", "freeShipping: quote.freeShipping", "countries,", "dest: destination", "storeCountry,"]) assert.ok(route.includes(key), key);
});

test("both drawers and the cart page pay through the shared hook and never go to /checkout", () => {
  for (const f of ["components/themes/shared/CartDrawer.tsx", "themes/beauty-klub/CartDrawer.tsx", "app/store/[subdomain]/cart/CartPageClient.tsx"]) {
    const src = read(f);
    assert.match(src, /useDrawerCheckout\(/, f);
    assert.match(src, /<DeliveryPicker/, f);
    assert.doesNotMatch(src, /["'`]\/checkout["'`]/, f);
  }
  // Buy now only goes to /checkout when the Pro/Custom checkout page is on; otherwise it pays straight away.
  const actions = read("app/store/[subdomain]/product/[id]/ProductActions.tsx");
  assert.match(actions, /checkoutPageActive/);
  assert.doesNotMatch(actions, /fetch\([^)]*checkout/);
});

test("pay is guarded: one press, preview, paused, no price check, no settled quote, no postcode", () => {
  const hook = read("lib/commerce/useDrawerCheckout.ts");
  assert.match(hook, /payingRef\.current/);
  for (const g of ["paused ||", "Boolean(opts.isPreview)", "!pricesConfirmed", "!quote.settled", "postcodeMissing"]) assert.ok(hook.includes(g), g);
  assert.match(hook, /shippingRateId: quote\.nothingToShip \? null : selected\?\.rateId/);
  assert.match(read("components/themes/shared/CartDrawer.tsx"), /"Preview only"/);
});

test("order record: delivery orders keep the shipping address and recipient, pickup keeps billing, phone only if given", () => {
  const addr = { line1: "1 High St", city: "London", postal_code: "N1 1AA", country: "GB" };
  const delivery = orderAddressFromSession({ shipping_details: { name: "Sam Ship", address: addr }, customer_details: { name: "Pat Pay", email: "p@example.com", phone: "+447000000000", address: { ...addr, line1: "Billing Rd" } } });
  assert.equal(delivery?.line1, "1 High St");
  assert.equal(delivery?.name, "Sam Ship");
  assert.equal(delivery?.phone, "+447000000000");
  const pickup = orderAddressFromSession({ customer_details: { name: "Pat Pay", address: { ...addr, line1: "Billing Rd" } } });
  assert.equal(pickup?.line1, "Billing Rd");
  assert.equal(pickup?.name, "Pat Pay");
  assert.equal("phone" in (pickup as object), false);
  assert.equal(orderAddressFromSession({ customer_details: { email: "p@example.com" } }), null);
  assert.match(read("app/api/webhooks/stripe/route.ts"), /orderAddressFromSession\(fullSession/);
});

test("delivery is never picked silently, and Back from Stripe frees the buttons", () => {
  const hook = read("lib/commerce/useDrawerCheckout.ts");
  assert.match(hook, /options\.length === 1 \? options\[0\]/);
  assert.doesNotMatch(hook, /\?\? options\[0\]/);
  assert.match(hook, /mustChoose/);
  assert.match(hook, /addEventListener\("pageshow"/);
  assert.match(read("app/store/[subdomain]/product/[id]/ProductActions.tsx"), /addEventListener\("pageshow"/);
  assert.match(read("components/themes/shared/DeliveryPicker.tsx"), /Choose a delivery option/);
  // The server keeps its contract (no rate id may still get the cheapest option); our own screens always send the chosen rate.
  assert.doesNotMatch(read("lib/shipping/checkoutShipping.ts"), /SHIPPING_RATE_REQUIRED/);
  // The checkout page (Pro/Custom) does not pick the first of several either.
  assert.match(read("app/store/[subdomain]/checkout/CheckoutPageClient.tsx"), /offered\.length === 1 \? offered\[0\]/);
  assert.match(read("app/store/[subdomain]/cart/CartPageClient.tsx"), /uiStrings\.goToCheckout/);
  assert.match(read("lib/commerce/useDrawerCheckout.ts"), /totalBeforeDelivery/);
  for (const f of ["components/themes/shared/CartDrawer.tsx", "themes/beauty-klub/CartDrawer.tsx", "app/store/[subdomain]/cart/CartPageClient.tsx"]) {
    assert.match(read(f), /Total before delivery/, f);
  }
});

test("the postcode typed on Stripe is compared with the quoted one and a changed zone is flagged, never blocked", () => {
  const zone = (id: string, name: string, patterns: string[]): any => ({ id, name, countries: ["GB"], postcode_patterns: patterns, position: id === "base" ? 1 : 0, rates: [] });
  const profiles: any = [{ id: "p", is_default: true, zones: [zone("base", "UK", []), zone("hi", "Highlands", ["IV", "KW"])] }];
  const same = recheckDeliveryZone({ profiles, quoted: { country: "GB", postcode: "SW1A 1AA" }, actual: { country: "GB", postcode: "M1 1AA" } });
  assert.equal(same.status, "same");
  const dearer = recheckDeliveryZone({ profiles, quoted: { country: "GB", postcode: "SW1A 1AA" }, actual: { country: "GB", postcode: "IV1 1AA" } });
  assert.equal(dearer.status, "changed");
  assert.equal(dearer.quotedZone, "UK");
  assert.equal(dearer.actualZone, "Highlands");
  assert.match(dearer.reason || "", /SW1A 1AA.*IV1 1AA/);
  // Wiring: quote saved on the session, webhook flags (event only) inside its own try/catch.
  assert.match(read("app/api/headless/stores/[id]/checkout/route.ts"), /quoted_postcode/);
  const hook = read("app/api/webhooks/stripe/route.ts");
  assert.match(hook, /recheckDeliveryZone/);
  assert.match(hook, /order\.delivery_check/);
  assert.match(hook, /delivery check failed \(order kept\)/);
});

test("the checkout page starts from the bag's country, postcode and choice, and keeps the choice only if still offered", () => {
  assert.equal(keepIfOffered("express", ["standard", "express"]), "express");
  assert.equal(keepIfOffered("express", ["standard"]), "");
  assert.equal(keepIfOffered("", ["standard", "express"]), "");
  // handoff storage round trip (no storage in node: read returns null, save does not throw)
  saveCheckoutHandoff("kai-test", { country: "GB", postcode: "SW1A 1AA", rateId: "express" });
  assert.equal(readCheckoutHandoff("kai-test"), null);
  const hook = read("lib/commerce/useDrawerCheckout.ts");
  assert.match(hook, /saveCheckoutHandoff\(opts\.subdomain/);
  const page = read("app/store/[subdomain]/checkout/CheckoutPageClient.tsx");
  assert.match(page, /readCheckoutHandoff\(subdomain\)/);
  assert.match(page, /keepIfOffered\(carriedRate, offered\)/);
  // several options: nothing selected until chosen, with a visible prompt; exactly one: selected for them
  assert.match(page, /offered\.length === 1 \? offered\[0\] : carried/);
  assert.match(page, /Choose a delivery option/);
  // a choice that is no longer offered after an address change is cleared and asked again
  assert.match(page, /if \(!quote\.settled\) return;/);
});
