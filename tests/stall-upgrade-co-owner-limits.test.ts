/**
 * A co-owner of a store that was a stall works to the Store plan's item room, through the real routes and
 * the real access check. Owner-only pages still refuse them.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

const STORE = "11111111-1111-4111-8111-111111111111";
const OWNER = "22222222-2222-4222-8222-222222222222";
const CO_OWNER = "33333333-3333-4333-8333-333333333333";

let db: FakeDb;
let userId = CO_OWNER;
const client = () => ({
  ...fakeSupabase(db),
  auth: { getUser: async () => ({ data: { user: { id: userId, email: "person@example.com" } }, error: null }) },
});
mock.module("@/lib/supabase/server", {
  namedExports: { createServerSupabaseClient: async () => client(), createAdminClient: client },
});
mock.module("@/lib/stripe", { namedExports: { stripe: {} } });

const items = await import("../app/api/dashboard/stores/[id]/stall-items/route");
const shell = await import("../app/api/dashboard/stores/[id]/stall-shell/route");
const billing = await import("../app/api/dashboard/stores/[id]/stall-billing/route");
const upgrade = await import("../app/api/dashboard/stores/[id]/stall-upgrade/route");
const connect = await import("../app/api/dashboard/stores/[id]/stall-connect/route");

const props = { params: Promise.resolve({ id: STORE }) };
const request = (method = "GET", body?: object) =>
  new NextRequest("http://localhost/test", { method, ...(body ? { body: JSON.stringify(body) } : {}) });

/** A store that was a stall on `stallPlan`, now paying for `storePlan`, holding `count` items. */
function reset(stallPlan: string, storePlan: string, count: number, extra: Record<string, unknown> = {}) {
  userId = CO_OWNER;
  db = {
    stores: [
      {
        id: STORE,
        owner_id: OWNER,
        name: "Lena",
        subdomain: "lena",
        lane: null,
        public_status: "active",
        current_plan_name: storePlan,
        branding: {},
        stall_upgrade: { plan: stallPlan, ...extra },
      },
    ],
    stall_members: [{ id: "m1", store_id: STORE, user_id: CO_OWNER, role: "co_owner", status: "active" }],
    profiles: [{ id: CO_OWNER, is_admin: false }, { id: OWNER, is_admin: false }],
    products: [...Array.from({ length: count }, (_, i) => ({ id: `p${i}`, store_id: STORE, pinned: false, is_demo: false })), { id: "sample-1", store_id: STORE, pinned: false, is_demo: true }],
    categories: [],
  };
}

const add = async (more: Record<string, unknown> = {}) => {
  const res = (await items.POST(request("POST", { title: "Blue mug", price: "8", quantity: 1, status: "draft", ...more }), props))!;
  return { status: res.status, body: await res.json() };
};
const read = async () => (await items.GET(request(), props))!.json();
const shellStore = async () => (await (await shell.GET(request(), props))!.json()).store;

beforeEach(() => reset("stall-plus", "starter-store", 0));

test("a Pro stall kept at 75: the co-owner gets 75 on the Entry plan", async () => {
  reset("stall-pro", "starter-store", 74, { keptItemLimit: 75 });
  assert.equal((await read()).itemCap, 75);
  assert.deepEqual((await shellStore()).item_room, { maxItems: 75 });
  assert.equal((await add()).status, 201);
  const full = await add();
  assert.equal(full.status, 403);
  assert.equal(full.body.code, "ITEM_LIMIT_REACHED");
  assert.match(full.body.error, /up to 75 items\. The store owner/);
});

test("Entry: the co-owner can add past the old stall plan's cap, up to 50", async () => {
  reset("stall-plus", "starter-store", 40);
  assert.equal((await read()).itemCap, 50);
  assert.equal((await add()).status, 201);
  db.products.push(...Array.from({ length: 9 }, (_, i) => ({ id: `q${i}`, store_id: STORE, pinned: false, is_demo: false })));
  assert.equal(db.products.filter((p) => !p.is_demo).length, 50);
  assert.equal((await add()).status, 403);
});

test("a higher Store plan: no item cap, and options and sale prices for a co-owner of a Basic stall", async () => {
  reset("stall-basic", "premium-store", 60);
  const list = await read();
  assert.deepEqual([list.itemCap, list.unlimitedItems, list.limits.allowOptions, list.limits.allowSalePrice], [null, true, true, true]);
  assert.deepEqual((await shellStore()).item_room, { maxItems: null });
  assert.equal((await add({ compareAtPrice: "12" })).status, 201);
  // Pins are not part of any Store plan: they stay as the stall had them, as for the owner.
  assert.equal((await add({ pinned: true })).body.code, "PIN_REQUIRES_PLUS");
});

test("a stall that has not upgraded keeps the stall plan's cap", async () => {
  reset("stall-plus", "stall-plus", 40);
  Object.assign(db.stores[0], { lane: "stall", stall_upgrade: null });
  assert.equal((await read()).itemCap, 40);
  assert.equal((await add()).status, 403);
});

test("billing, upgrading and payouts still refuse the co-owner", async () => {
  reset("stall-pro", "starter-store", 0);
  for (const call of [() => billing.GET(request(), props), () => upgrade.GET(request(), props), () => upgrade.POST(request("POST"), props), () => connect.GET(request(), props)]) {
    assert.equal((await call())!.status, 403);
  }
});
