/**
 * Admin "Unlimited items" override for one stall: the plan cap holds by default, an admin can lift
 * it for one stall, owners and non-admins cannot, and owners see "Unlimited" instead of the cap.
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

const { stallItemCap, stallItemCapLabel, validateStallItemForPlan } = await import("../lib/stalls/plans");
const { checkProductLimit, getStoreEntitlements, isUnlimitedItemsStore } = await import("../lib/billing/enforcement");
const { planDowngrade } = await import("../lib/stalls/downgrade");
const { computeUsageSummary } = await import("../lib/billing/usage");
const { StallItemMeter } = await import("../components/stalls/StallItemMeter");
const { POST } = await import("../app/api/admin/stalls/[id]/unlimited-items/route");

const base = {
  isNewItem: true,
  existingPinnedCount: 0,
  photoCount: 1,
  itemType: "physical" as const,
  hasSizeOrColourOptions: false,
  hasSalePrice: false,
  pinned: false,
};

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
  unlimited_items: false,
  ...over,
});

const post = (enabled: unknown, id = "s1") =>
  POST({ json: async () => ({ enabled }) } as any, { params: Promise.resolve({ id }) });

test("the plan cap is enforced by default and lifted only by the override", () => {
  assert.equal(stallItemCap("stall-basic"), 10);
  assert.equal(stallItemCap("stall-plus", false), 40);
  assert.equal(stallItemCap("stall-pro", null), 75);
  assert.equal(stallItemCap("stall-basic", true), null);
  assert.equal(stallItemCapLabel("stall-basic", true), "Unlimited");
  assert.equal(stallItemCapLabel("stall-basic", false), "10");

  const full = { ...base, planName: "stall-basic", existingItemCount: 10 };
  const blocked = validateStallItemForPlan(full);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "ITEM_LIMIT_REACHED");
  assert.equal(validateStallItemForPlan({ ...full, unlimitedItems: false }).code, "ITEM_LIMIT_REACHED");
  assert.equal(validateStallItemForPlan({ ...full, unlimitedItems: true }).ok, true);
  assert.equal(validateStallItemForPlan({ ...full, existingItemCount: 500, unlimitedItems: true }).ok, true);
});

test("the override lifts only the item count, not other plan limits", () => {
  const r = validateStallItemForPlan({ ...base, planName: "stall-basic", existingItemCount: 50, unlimitedItems: true, photoCount: 9 });
  assert.equal(r.ok, false);
  assert.equal(r.code, "PHOTO_LIMIT_EXCEEDED");
});

test("billing checks: product limit holds by default and is lifted for an unlimited stall", async () => {
  const { admin } = fakeDb({ stores: [stall()], products: [] });
  const capped = await checkProductLimit(admin, "s1", "stall-basic");
  assert.equal(capped.allowed, true);
  assert.equal(capped.maxAllowed, 10);

  const lifted = fakeDb({ stores: [stall({ unlimited_items: true })], products: [] }).admin;
  const open = await checkProductLimit(lifted, "s1", "stall-basic");
  assert.deepEqual({ allowed: open.allowed, max: open.maxAllowed }, { allowed: true, max: -1 });
  assert.equal(await isUnlimitedItemsStore(lifted, "s1"), true);
  assert.equal(await isUnlimitedItemsStore(admin, "s1"), false);
  assert.equal(await isUnlimitedItemsStore(admin, "missing"), false);
});

test("entitlements report no product cap for an unlimited stall", async () => {
  // Database function says 10 (a database without the migration): the app still lifts the cap.
  const withRpc = (tbl: Record<string, any[]>) => {
    const { admin } = fakeDb(tbl);
    (admin as any).rpc = async (fn: string) =>
      fn === "get_store_entitlements"
        ? { data: [{ plan_slug: "stall-basic", max_products: 10, current_products: 3 }], error: null }
        : { data: null, error: null };
    return admin;
  };
  const lifted = withRpc({ stores: [stall({ unlimited_items: true })], products: [] });
  assert.equal((await getStoreEntitlements(lifted, "s1", "stall-basic")).maxProducts, null);
  const normal = withRpc({ stores: [stall()], products: [] });
  assert.equal((await getStoreEntitlements(normal, "s1", "stall-basic")).maxProducts, 10);
});

test("a plan downgrade keeps every item of an unlimited stall visible", () => {
  const items = Array.from({ length: 14 }, (_, i) => ({
    id: `i${i}`,
    status: "active",
    item_type: "physical",
    pinned: false,
    created_at: `2026-01-${String(i + 1).padStart(2, "0")}`,
  }));
  assert.equal(planDowngrade(items as any, "basic").hide.size, 4);
  assert.equal(planDowngrade(items as any, "basic", { unlimitedItems: true }).hide.size, 0);
});

test("usage summary shows no product limit and no alert for an unlimited stall", () => {
  const input = { planSlug: "stall-basic", productCount: 30, pageCount: 1, storageMb: 1, estBandwidthBytes: 0 };
  const lifted = computeUsageSummary({ ...input, unlimitedProducts: true });
  assert.equal(lifted.products.limit, null);
  const normal = computeUsageSummary(input);
  assert.notEqual(normal.products.limit, null);
});

test("owners see Unlimited instead of the cap, with no upgrade nudge", () => {
  const html = renderToStaticMarkup(React.createElement(StallItemMeter, { planName: "stall-basic", count: 9, unlimited: true }));
  assert.match(html, /9 items/);
  assert.match(html, /Unlimited/);
  assert.doesNotMatch(html, /of 10/);
  assert.doesNotMatch(html, /Upgrade|Store|more room/i);
  const capped = renderToStaticMarkup(React.createElement(StallItemMeter, { planName: "stall-basic", count: 9 }));
  assert.match(capped, /9 of 10 items/);
  assert.doesNotMatch(capped, /Unlimited/);
});

test("an admin sets the override and it is logged with who and when", async () => {
  reset([stall()]);
  sessionUser = { id: "admin-1" };
  const res = await post(true);
  assert.equal(res.status, 200);
  const row = tables.stores[0];
  assert.equal(row.unlimited_items, true);
  assert.equal(row.unlimited_items_by, "admin-1");
  assert.ok(row.unlimited_items_at);
  const log = tables.stall_admin_audit_log[0];
  assert.equal(log.action, "unlimited_items_on");
  assert.equal(log.admin_id, "admin-1");

  const off = await post(false);
  assert.equal(off.status, 200);
  assert.equal(tables.stores[0].unlimited_items, false);
  assert.equal(tables.stall_admin_audit_log[1].action, "unlimited_items_off");
});

test("a non-admin and a signed-out visitor cannot set the override", async () => {
  reset([stall()]);
  sessionUser = { id: "owner-1" };
  const forbidden = await post(true);
  assert.equal(forbidden.status, 403);
  sessionUser = null;
  const anon = await post(true);
  assert.equal(anon.status, 401);
  assert.equal(tables.stores[0].unlimited_items, false);
  assert.equal(tables.stall_admin_audit_log.length, 0);
});

test("the override only applies to a real stall and needs a true or false", async () => {
  reset([stall({ id: "w1", lane: "store" })]);
  sessionUser = { id: "admin-1" };
  assert.equal((await post(true, "w1")).status, 404);
  assert.equal((await post(true, "nope")).status, 404);
  assert.equal((await post("yes", "w1")).status, 400);
});

test("the database blocks owners from changing the flag and lifts the cap in the entitlement function", () => {
  const sql = fs.readFileSync("supabase/migrations/20261220280000_stall_unlimited_items.sql", "utf8");
  assert.match(sql, /unlimited_items boolean NOT NULL DEFAULT false/);
  assert.match(sql, /IS DISTINCT FROM OLD\.unlimited_items/);
  assert.match(sql, /v_max := NULL/);
});
