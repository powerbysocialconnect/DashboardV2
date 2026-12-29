/** A Pro stall keeps 75 items on the Entry Store plan: the app-side rule. The database side is in stalls-upgrade.db.test.ts. */
import test from "node:test";
import assert from "node:assert/strict";
import { fakeSupabase } from "./helpers/fakeSupabase";

const { proStallKeepsItemLimit, withKeptItemLimit } = await import("@/lib/billing/keptItemLimit");
const { checkProductLimit, getStoreEntitlements } = await import("@/lib/billing/enforcement");
const { computeUsageSummary } = await import("@/lib/billing/usage");

const db = (products: number, upgrade: Record<string, unknown> | null, extra: Record<string, unknown> = {}) =>
  fakeSupabase({
    stores: [{ id: "s", owner_id: "o", lane: null, stall_upgrade: upgrade, unlimited_items: false, ...extra }],
    products: [
      ...Array.from({ length: products }, (_, i) => ({ id: `p${i}`, store_id: "s", is_demo: false })), 
      { id: "sample-1", store_id: "s", is_demo: true },
    ],
  }) as any;
const KEPT = { plan: "stall-pro", keptItemLimit: 75 };

test("only a Pro stall, not on a gift that has run out, keeps the limit", () => {
  assert.equal(proStallKeepsItemLimit({ current_plan_name: "stall-pro", plan_source: "stripe" }), true);
  assert.equal(proStallKeepsItemLimit({ current_plan_name: "stall-plus" }), false);
  assert.equal(proStallKeepsItemLimit({ current_plan_name: "stall-basic" }), false);
  const gift = { current_plan_name: "stall-pro", plan_source: "admin_gift" };
  assert.equal(proStallKeepsItemLimit({ ...gift, gifted_until: null }), true);
  assert.equal(proStallKeepsItemLimit({ ...gift, gifted_until: new Date(Date.now() + 60_000).toISOString() }), true);
  assert.equal(proStallKeepsItemLimit({ ...gift, gifted_until: new Date(Date.now() - 60_000).toISOString() }), false);
});

test("the kept limit raises the Entry plan only and never lowers a limit", () => {
  assert.equal(withKeptItemLimit("starter-store", 50, 75), 75);
  assert.equal(withKeptItemLimit("starter-store", 50, null), 50);
  assert.equal(withKeptItemLimit("premium-store", null, 75), null);
  assert.equal(withKeptItemLimit("starter-store", 90, 75), 90);
  assert.equal(withKeptItemLimit("basic-site", 0, 75), 0);
});

test("on Entry the 75th product is allowed and the 76th is refused", async () => {
  assert.equal((await checkProductLimit(db(74, KEPT), "s", "starter-store")).allowed, true);
  const full = await checkProductLimit(db(75, KEPT), "s", "starter-store");
  assert.equal(full.allowed, false);
  assert.equal(full.maxAllowed, 75);
  assert.match(full.message!, /limit of 75 products/);
  assert.equal((await getStoreEntitlements(db(60, KEPT), "s", "starter-store")).maxProducts, 75);
});

test("Plus, Free and new stores get 50; admin unlimited stays unlimited", async () => {
  for (const upgrade of [{ plan: "stall-plus" }, { plan: "stall-basic" }, null]) {
    assert.equal((await checkProductLimit(db(50, upgrade), "s", "starter-store")).allowed, false);
    assert.equal((await getStoreEntitlements(db(0, upgrade), "s", "starter-store")).maxProducts, 50);
  }
  const lifted = await getStoreEntitlements(db(0, KEPT, { unlimited_items: true }), "s", "starter-store");
  assert.equal(lifted.maxProducts, null);
});

test("the usage summary shows the same number", () => {
  const input = { planSlug: "starter-store", productCount: 60, pageCount: 1, storageMb: 0, estBandwidthBytes: 0 };
  assert.equal(computeUsageSummary({ ...input, keptItemLimit: 75 }).products.limit, 75);
  assert.equal(computeUsageSummary(input).products.limit, 50);
});

test("checkProductLimit fails closed when counting products errors", async () => {
  const errDb = {
    from(table: string) {
      if (table === "admin_plan_overrides") {
        return {
          select: () => ({ eq: () => ({ gt: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }) }),
        };
      }
      if (table === "stores") {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { unlimited_items: false, stall_upgrade: null }, error: null }) }) }),
        };
      }
      if (table === "products") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ count: null, error: { message: "connection lost" } }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as any;

  const res = await checkProductLimit(errDb, "s", "starter-store");
  assert.equal(res.allowed, false);
  assert.equal(res.code, "count_error");
});