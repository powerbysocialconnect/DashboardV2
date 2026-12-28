/**
 * Bank disputes on stall orders, through the real webhook handlers and routes: a lost one is finished but stays
 * blocked, one closed with no chargeback gives the money back, and Overview counts every order.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import type Stripe from "stripe";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

const STORE = "11111111-1111-4111-8111-111111111111";
const OWNER = "22222222-2222-4222-8222-222222222222";

let db: FakeDb;
/** What Stripe says about each dispute now. */
let atStripe: Record<string, string> = {};
let reversals = 0;
let refunds = 0;

const client = () => ({
  ...fakeSupabase(db, { maxRows: 1000 }),
  auth: {
    getUser: async () => ({ data: { user: { id: OWNER, email: "owner@example.com" } }, error: null }),
    admin: { getUserById: async () => ({ data: { user: null }, error: null }) },
  },
});
mock.module("@/lib/supabase/server", {
  namedExports: { createServerSupabaseClient: async () => client(), createAdminClient: client },
});
mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      disputes: { retrieve: async (id: string) => ({ id, status: atStripe[id] }), list: async () => ({ data: [] }) },
      transfers: { createReversal: async () => ({ id: `trr_${++reversals}` }) },
      refunds: { create: async () => ({ id: `re_${++refunds}` }) },
    },
  },
});

const hooks = await import("@/lib/stalls/webhooks");
const { refundStallOrder } = await import("@/lib/stalls/money");
const { storesWithHeldMoney } = await import("@/lib/stalls/heldMoney");
const { orderStatus } = await import("@/components/stalls/buyer/orderStatus");
const sellerOrders = await import("../app/api/dashboard/stores/[id]/stall-orders/route");
const payouts = await import("../app/api/dashboard/stores/[id]/stall-connect/route");

const order = (over: Record<string, unknown> = {}) => ({
  id: "o1",
  store_id: STORE,
  is_stall_order: true,
  stripe_payment_intent_id: "pi_1",
  status: "paid",
  payment_status: "paid",
  payout_status: "held",
  fulfillment_status: "shipped",
  seller_payout_minor: 900,
  stripe_transfer_id: null,
  stripe_transfer_reversal_id: null,
  products: [{ quantity: 1 }],
  created_at: "2026-10-01T00:00:00Z",
  ...over,
});
const dispute = (status: string, id = "dp_1") =>
  ({ id, status, payment_intent: "pi_1", amount: 1000, currency: "gbp", reason: "fraudulent" }) as unknown as Stripe.Dispute;

function reset(over: Record<string, unknown> = {}) {
  db = {
    stores: [{ id: STORE, owner_id: OWNER, lane: "stall", name: "Lena", subdomain: "lena", country: "GB" }],
    profiles: [{ id: OWNER, is_admin: false }],
    orders: [order(over)],
  };
  atStripe = {};
  reversals = 0;
  refunds = 0;
}
beforeEach(() => reset());

const open = async (id = "dp_1") => {
  atStripe[id] = "needs_response";
  await hooks.handleStallChargeDispute(client() as never, dispute("needs_response", id));
};
const close = async (status: string, id = "dp_1") => {
  atStripe[id] = status;
  await hooks.handleStallChargeDisputeClosed(client() as never, dispute(status, id));
};
const row = () => db.orders[0];
const held = async () => (await storesWithHeldMoney(client() as never, [STORE])).has(STORE);
const props = { params: Promise.resolve({ id: STORE }) };
const get = async (route: typeof sellerOrders | typeof payouts) =>
  (await route.GET(new NextRequest("http://localhost/test"), props))!.json();

test("an open dispute holds the order and counts as money we hold", async () => {
  await open();
  assert.equal(row().payout_status, "disputed");
  assert.equal(row().lost_dispute_id ?? null, null);
  assert.equal(await held(), true);
  const page = await get(payouts);
  assert.equal(page.balances.frozenMinor, 900);
});

for (const status of ["won", "warning_closed"]) {
  test(`${status} with nothing sent to the seller goes back to held`, async () => {
    await open();
    await close(status);
    assert.equal(row().payout_status, "held");
    assert.equal(row().problem_reason, null);
  });

  test(`${status} after the seller was paid is frozen for a person`, async () => {
    reset({ payout_status: "released", stripe_transfer_id: "tr_1" });
    await open();
    await close(status);
    assert.equal(row().payout_status, "frozen");
    assert.match(String(row().problem_reason), /^needs-admin/);
    assert.equal(row().lost_dispute_id ?? null, null);
  });
}

test("a late 'opened' event cannot reopen a closed bank question", async () => {
  await open();
  await close("warning_closed");
  await hooks.handleStallChargeDispute(client() as never, dispute("warning_needs_response"));
  assert.equal(row().payout_status, "held");
});

test("an ending we do not know is frozen for a person, never called lost", async () => {
  await open();
  await close("prevented");
  assert.equal(row().payout_status, "frozen");
  assert.equal(row().lost_dispute_id ?? null, null);
});

test("lost is recorded, shown as lost, and left out of Held and Frozen", async () => {
  await open();
  await close("lost");
  assert.equal(row().payout_status, "disputed");
  assert.equal(row().lost_dispute_id, "dp_1");
  assert.equal(await held(), false);
  const page = await get(payouts);
  assert.equal(page.balances.frozenMinor, 0);
  assert.equal(page.balances.heldMinor, 0);
  assert.equal(page.payouts[0].payout_status, "dispute_lost");
  const list = await get(sellerOrders);
  assert.equal(list.orders[0].payout_status, "dispute_lost");
  assert.equal("lost_dispute_id" in list.orders[0], false);
  assert.equal(
    orderStatus({ paymentStatus: "paid", payoutStatus: "dispute_lost", fulfillmentStatus: "shipped" }).label,
    "Returned by bank"
  );
});

test("lost takes the seller's money back once, however often the events arrive", async () => {
  reset({ payout_status: "released", stripe_transfer_id: "tr_1" });
  await open();
  await close("lost");
  await close("lost");
  await hooks.handleStallChargeDispute(client() as never, dispute("needs_response"));
  await hooks.handleStallChargeDisputeFundsWithdrawn(client() as never, dispute("needs_response"));
  assert.equal(reversals, 1);
  assert.equal(row().payout_status, "disputed");
  assert.equal(row().lost_dispute_id, "dp_1");
});

test("a late 'opened' event after lost changes nothing, and lost cannot be refunded", async () => {
  await open();
  await close("lost");
  const before = { ...row() };
  atStripe.dp_1 = "needs_response";
  await hooks.handleStallChargeDispute(client() as never, dispute("needs_response"));
  assert.deepEqual(row(), before);
  const refund = await refundStallOrder(client() as never, "o1", "admin");
  assert.equal(refund.ok, false);
  assert.equal(refunds, 0);
});

test("a second dispute cannot reopen a lost order, but the same one won late does", async () => {
  await open();
  await close("lost");
  await close("won", "dp_2");
  assert.equal(row().payout_status, "disputed");
  await close("won");
  assert.equal(row().payout_status, "held");
  assert.equal(row().lost_dispute_id, null);
});

const AUTO_FAILED = {
  payout_status: "frozen",
  problem_reported_at: "2026-10-02T00:00:00Z",
  problem_reason: "auto-refund failed: oversold",
};
const PARTIAL = {
  payout_status: "frozen",
  problem_reported_at: "2026-10-02T00:00:00Z",
  problem_reason: "Partial refund issued (£2.00) — payout frozen for admin review",
};
const flags = () => ({
  payout_status: row().payout_status,
  problem_reported_at: row().problem_reported_at,
  problem_reason: row().problem_reason,
});

for (const [name, before] of [["a failed auto-refund", AUTO_FAILED], ["a partial refund", PARTIAL]] as const) {
  for (const status of ["won", "warning_closed"]) {
    test(`${status}: ${name} freeze from before the dispute comes back`, async () => {
      reset(before);
      await open();
      assert.equal(row().payout_status, "disputed");
      await close(status);
      assert.deepEqual(flags(), before);
      assert.equal(row().dispute_prior_state, null);
    });
  }
}

test("won: a plain held order goes back to held with the flags cleared", async () => {
  await open();
  await close("won");
  assert.deepEqual(flags(), { payout_status: "held", problem_reported_at: null, problem_reason: null });
});

test("a repeated event and a second dispute keep the first saved state", async () => {
  reset(AUTO_FAILED);
  await open();
  await open();
  await open("dp_2");
  await close("won", "dp_2");
  assert.deepEqual(flags(), AUTO_FAILED);
});

test("a flag added while the dispute ran survives a repeated event and the win", async () => {
  await open();
  row().problem_reason = "Partial refund issued (£2.00) while payout 'disputed' — admin review required";
  await open();
  await close("won");
  assert.equal(row().payout_status, "frozen");
  assert.match(String(row().problem_reason), /^Partial refund issued/);
});

test("a late win after lost returns the freeze from before the dispute", async () => {
  reset(AUTO_FAILED);
  await open();
  await close("lost");
  await close("won");
  assert.deepEqual(flags(), AUTO_FAILED);
  assert.equal(row().lost_dispute_id, null);
});

test("a refunded order stays refunded", async () => {
  reset({ payout_status: "refunded", payment_status: "refunded" });
  for (const status of ["lost", "won", "warning_closed"]) await close(status);
  await open();
  assert.equal(row().payout_status, "refunded");
  assert.equal(row().lost_dispute_id ?? null, null);
});

test("Overview counts over 1,000 orders while the list stays short, and an old lost order drops off it", async () => {
  const many = Array.from({ length: 1234 }, (_, i) =>
    order({ id: `n${i}`, stripe_payment_intent_id: `pi_n${i}`, payout_status: "released", products: [{ quantity: 2 }] })
  );
  db.orders = [
    ...many,
    order({ id: "gone", payout_status: "disputed", lost_dispute_id: "dp_9" }),
    order({ id: "waiting", payout_status: "disputed" }),
    order({ id: "back", payment_status: "refunded", payout_status: "refunded" }),
    order({ id: "unpaid", payment_status: "pending", payout_status: "pending" }),
  ];
  const list = await get(sellerOrders);
  assert.equal(list.summary.paidOrderCount, 1236);
  assert.equal(list.summary.itemsSold, 1234 * 2 + 2);
  assert.equal(list.summary.refundedOrderCount, 1);
  const ids = list.orders.map((o: { id: string }) => o.id);
  assert.equal(ids.includes("waiting"), true);
  assert.equal(ids.includes("gone"), false);
});

test("the admin list drops a lost order unless the seller's money could not be taken back", async () => {
  const admin = await import("../app/api/admin/stalls/orders/route");
  const ids = async () => {
    const body = await (await admin.GET())!.json();
    return body.orders.map((o: { id: string; payout_status: string }) => `${o.id}:${o.payout_status}`);
  };
  db.profiles = [{ id: OWNER, is_admin: true }];
  db.orders = [
    order({ id: "gone", payout_status: "disputed", lost_dispute_id: "dp_1", problem_reason: "Stripe dispute lost: fraud" }),
    order({ id: "owed", payout_status: "disputed", lost_dispute_id: "dp_2", problem_reason: "seller payout not recovered: lost bank dispute" }),
    order({ id: "open", payout_status: "disputed", problem_reason: "Stripe dispute: fraud" }),
  ];
  const { NOT_RECOVERED } = await import("@/lib/issues/rules");
  db.orders[1].problem_reason = `${NOT_RECOVERED}: lost bank dispute`;
  assert.deepEqual(await ids(), ["owed:dispute_lost", "open:disputed"]);
});
