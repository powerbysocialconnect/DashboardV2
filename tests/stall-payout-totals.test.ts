/** Payout totals count every stall order, not only the latest page of them. */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

let db: FakeDb = {};
const client = () =>
  Object.assign(fakeSupabase(db, { maxRows: 1000 }), {
    auth: { getUser: async () => ({ data: { user: { id: "owner", email: "seller@example.test" } }, error: null }) },
  });
mock.module("@/lib/supabase/server", {
  namedExports: { createAdminClient: client, createServerSupabaseClient: async () => client() },
});

const connect = await import("../app/api/dashboard/stores/[id]/stall-connect/route");
const stallOrders = await import("../app/api/dashboard/stores/[id]/stall-orders/route");

// Newest first: 1,200 released orders, then the oldest ones still waiting.
const order = (id: string, payout_status: string, seller_payout_minor: number) => ({
  id,
  store_id: "shop",
  is_stall_order: true,
  payment_status: "paid",
  payout_status,
  seller_payout_minor,
  currency: "GBP",
  created_at: "2026-06-01T00:00:00.000Z",
});
db = {
  stores: [{ id: "shop", owner_id: "owner", lane: "stall", current_plan_name: "stall-pro", country: "GB", branding: { kind: "stall" } }],
  orders: [
    ...Array.from({ length: 1200 }, (_, i) => order(`released-${i}`, "released", 100)),
    order("old-disputed", "disputed", 700),
    order("old-frozen", "frozen", 300),
    order("old-releasing", "releasing", 40),
    order("oldest-held", "held", 2500),
  ],
};
const get = async (route: typeof connect | typeof stallOrders) => {
  const res = (await route.GET(new NextRequest("https://app.test/api"), { params: Promise.resolve({ id: "shop" }) }))!;
  assert.equal(res.status, 200);
  return res.json();
};
const WAITING = ["old-disputed", "old-frozen", "old-releasing", "oldest-held"];

test("totals cover every stall order and every waiting one is listed", async () => {
  const body = await get(connect);
  assert.deepEqual(body.balances, { heldMinor: 2540, releasedMinor: 120_000, frozenMinor: 1000, refundedMinor: 0 });
  const ids = body.payouts.map((p: { id: string }) => p.id);
  assert.equal(ids.length, 54);
  assert.deepEqual(ids.slice(50), WAITING);
});

test("an older waiting order can still be opened on the orders screen", async () => {
  const ids = (await get(stallOrders)).orders.map((o: { id: string }) => o.id);
  for (const id of WAITING) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length);
});
