/**
 * Admin "Buyer Protection" switch for one stall (default on). Off: no 5% + 50 minor units, the
 * headline equals the item price, no Buyer Protection wording, no Stripe fee line. The admin route
 * records who and when; the database blocks owners; orders already placed keep their stored fee.
 */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fakeDb } from "./helpers-fake-db";

const tables: Record<string, Record<string, any>[]> = {};
let sessionUser: { id: string } | null = null;
let db = fakeDb(tables);

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: sessionUser }, error: sessionUser ? null : { message: "no" } }) },
    }),
    createAdminClient: () => db.admin,
  },
});

const pricing = await import("../lib/stalls/pricing");
const {
  calculateBuyerProtectionPence,
  calculateSingleItemTotals,
  calculateStallOrderTotals,
  stallHeadlinePrice,
  buyerProtectionStripeLines,
} = pricing;
const { POST } = await import("../app/api/admin/stalls/[id]/buyer-protection/route");
const { StallPrice } = await import("../components/themes/stall-kit/StallParts");
const { StallProvider } = await import("../components/themes/stall-kit/StallContext");

function reset(stalls: Record<string, any>[] = []) {
  for (const k of Object.keys(tables)) delete tables[k];
  tables.stores = stalls;
  tables.profiles = [
    { id: "admin-1", is_admin: true },
    { id: "owner-1", is_admin: false },
  ];
  tables.stall_admin_audit_log = [];
  db = fakeDb(tables);
}
const stall = (over: Record<string, any> = {}) => ({
  id: "s1",
  lane: "stall",
  owner_id: "owner-1",
  current_plan_name: "stall-basic",
  buyer_protection_enabled: true,
  ...over,
});
const post = (enabled: unknown, id = "s1") =>
  POST({ json: async () => ({ enabled }) } as any, { params: Promise.resolve({ id }) });

test("on (the default): 5% + 50 minor units, and the headline carries it", () => {
  assert.equal(calculateBuyerProtectionPence(1000), 100);
  assert.equal(calculateBuyerProtectionPence(1000, true), 100);
  const head = stallHeadlinePrice(10, "GBP");
  assert.equal(head.allInPence, 1100);
  assert.equal(head.buyerProtectionPence, 100);
  assert.equal(calculateSingleItemTotals(10, 3.5, "GBP").totalPence, 1100 + 350);
});

test("off: no fee, the headline equals the item price, in every currency", () => {
  for (const currency of ["GBP", "USD", "EUR"] as const) {
    assert.equal(calculateBuyerProtectionPence(1000, false), 0);
    const head = stallHeadlinePrice(10, currency, false);
    assert.equal(head.allInPence, 1000);
    assert.equal(head.allInPence, head.itemPence);
    assert.equal(head.buyerProtectionPence, 0);
    assert.equal(head.formattedAllIn, head.formattedItem);
  }
});

test("rounding is unchanged when on and exact when off", () => {
  // 5% of 999 = 49.95 -> 50, plus 50.
  assert.equal(calculateBuyerProtectionPence(999, true), 100);
  assert.equal(calculateBuyerProtectionPence(1, true), 50);
  assert.equal(calculateBuyerProtectionPence(0, true), 0);
  assert.equal(stallHeadlinePrice(9.99, "GBP", false).allInPence, 999);
  assert.equal(calculateSingleItemTotals(9.99, 0, "GBP", false).totalPence, 999);
});

test("a multi-item cart pays one fee when on and none when off", () => {
  const lines = [
    { pricePence: 1500, quantity: 2 },
    { pricePence: 999, quantity: 1 },
  ];
  const on = calculateStallOrderTotals(lines, 0, "GBP");
  assert.equal(on.itemSubtotalPence, 3999);
  assert.equal(on.buyerProtectionPence, Math.round(3999 * 0.05) + 50);
  assert.equal(on.totalPence, 3999 + on.buyerProtectionPence);
  const off = calculateStallOrderTotals(lines, 0, "GBP", false);
  assert.equal(off.buyerProtectionPence, 0);
  assert.equal(off.totalPence, 3999);
  assert.equal(off.sellerReceivesPence, 3999);
});

test("express postage stays on the order when off, and is never charged a fee", () => {
  const lines = [{ pricePence: 2000, quantity: 1 }];
  const off = calculateStallOrderTotals(lines, 695, "GBP", false);
  assert.equal(off.postagePence, 695);
  assert.equal(off.buyerProtectionPence, 0);
  assert.equal(off.totalPence, 2695);
  const on = calculateStallOrderTotals(lines, 695, "GBP", true);
  assert.equal(on.buyerProtectionPence, 150);
  assert.equal(on.totalPence, 2000 + 695 + 150);
  assert.equal(on.sellerReceivesPence, off.sellerReceivesPence + 0);
});

test("Stripe gets a Buyer Protection line only when the stall has it on", () => {
  assert.equal(buyerProtectionStripeLines(150, false, "GBP").length, 0);
  assert.equal(buyerProtectionStripeLines(0, true, "GBP").length, 0);
  const [line] = buyerProtectionStripeLines(150, true, "GBP");
  assert.equal(line.price_data.unit_amount, 150);
  assert.equal(line.price_data.product_data.name, "Buyer Protection");
});

test("checkout reads the flag from the database and recomputes the cart with it", () => {
  const src = fs.readFileSync("app/api/stalls/[subdomain]/checkout/route.ts", "utf8").replace(/\r\n/g, "\n");
  assert.match(src, /buyerProtectionOn = store\.buyer_protection_enabled !== false/);
  assert.match(src, /postageMinor,\s*currency,[\s\S]*?buyerProtectionOn,?\s*(?:appliedDiscount\?\.discountMinor \?\? 0\s*)?\)/);
  assert.match(src, /buyerProtectionStripeLines\(totals\.buyerProtectionPence, buyerProtectionOn, currency, store\.id\)/);
  // The order keeps whatever fee was computed for it.
  assert.match(src, /buyer_protection_fee_minor: totals\.buyerProtectionPence/);
});

test("offers and chat read the stall's switch (messaging cannot be imported in strip-only mode, so check the source)", () => {
  const src = fs.readFileSync("lib/stalls/messaging.ts", "utf8").replace(/\r\n/g, "\n");
  assert.match(src, /buyerProtection: row\.buyer_protection_enabled !== false/);
  assert.match(src, /\.\.\.\(buyerProtection \? \(\[\["Buyer Protection"/);
  assert.match(src, /calculateSingleItemTotals\(o\.amount_pence \/ 100, 0, stall\.currency, stall\.buyerProtection\)/);
  const actions = fs.readFileSync("lib/stalls/chatActions.ts", "utf8");
  assert.equal((actions.match(/stall\.buyerProtection/g) ?? []).length, 2);
});

const price = (buyerProtection: boolean, lookbook: boolean) => {
  const value: any = { stall: { currency: "GBP", buyerProtection }, lookbook };
  return renderToStaticMarkup(
    React.createElement(StallProvider, { value }, React.createElement(StallPrice, { price: 20, postage: 3.5, was: 25 }))
  );
};

test("cards and pinned items: on shows the all-in price, off shows the item price and no fee wording", () => {
  for (const lookbook of [false, true]) {
    const on = price(true, lookbook);
    assert.match(on, /£21\.50/);
    assert.match(on, /incl\. Buyer Protection/);
    const off = price(false, lookbook);
    assert.match(off, /£20/);
    assert.doesNotMatch(off, /Buyer Protection|£21|£26/);
    assert.match(off, /postage/i);
    // The old item price line collapses into the headline.
    assert.doesNotMatch(off, /Item price|item</);
  }
});

test("an admin switches it off and on, and each change is logged with who and when", async () => {
  reset([stall()]);
  sessionUser = { id: "admin-1" };
  const res = await post(false);
  assert.equal(res.status, 200);
  const row = tables.stores[0];
  assert.equal(row.buyer_protection_enabled, false);
  assert.equal(row.buyer_protection_by, "admin-1");
  assert.ok(row.buyer_protection_at);
  const log = tables.stall_admin_audit_log[0];
  assert.equal(log.action, "buyer_protection_off");
  assert.equal(log.admin_id, "admin-1");
  assert.deepEqual(log.metadata, { previous: true, next: false });

  assert.equal((await post(true)).status, 200);
  assert.equal(tables.stores[0].buyer_protection_enabled, true);
  assert.equal(tables.stall_admin_audit_log[1].action, "buyer_protection_on");
  assert.deepEqual(tables.stall_admin_audit_log[1].metadata, { previous: false, next: true });
});

test("an owner and a signed-out visitor cannot change it, and nothing is logged", async () => {
  reset([stall()]);
  sessionUser = { id: "owner-1" };
  assert.equal((await post(false)).status, 403);
  sessionUser = null;
  assert.equal((await post(false)).status, 401);
  assert.equal(tables.stores[0].buyer_protection_enabled, true);
  assert.equal(tables.stall_admin_audit_log.length, 0);
});

test("only a real stall, and only true or false", async () => {
  reset([stall({ id: "w1", lane: "store" })]);
  sessionUser = { id: "admin-1" };
  assert.equal((await post(false, "w1")).status, 404);
  assert.equal((await post(false, "nope")).status, 404);
  assert.equal((await post("no", "w1")).status, 400);
});

test("the database blocks owners, defaults on, and the checks file covers owner and audit", () => {
  const sql = fs.readFileSync("supabase/migrations/20261220290000_stall_buyer_protection_switch.sql", "utf8");
  assert.match(sql, /buyer_protection_enabled boolean NOT NULL DEFAULT true/);
  assert.match(sql, /NEW\.buyer_protection_enabled IS DISTINCT FROM OLD\.buyer_protection_enabled THEN RAISE EXCEPTION/);
  assert.match(sql, /NEW\.buyer_protection_at IS DISTINCT FROM OLD\.buyer_protection_at THEN RAISE EXCEPTION/);
  assert.match(sql, /NEW\.buyer_protection_enabled := true/);
  // Earlier guards survive the function rewrite.
  assert.match(sql, /IS DISTINCT FROM OLD\.unlimited_items THEN RAISE EXCEPTION/);
  assert.match(sql, /IS DISTINCT FROM OLD\.payouts_frozen THEN RAISE EXCEPTION/);
  const checks = fs.readFileSync("supabase/migrations/20261220290000_stall_buyer_protection_switch.checks.sql", "utf8");
  assert.match(checks, /OWNER_UPDATE_ALLOWED/);
  assert.match(checks, /audit row missing/);
});
