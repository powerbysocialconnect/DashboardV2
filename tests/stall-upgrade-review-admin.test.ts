/**
 * A store that was a stall keeps the stall's tax export, buyer reports and admin tools.
 * A store that never was a stall gets no tax export or early payout; reports and moderation cover it too.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest, NextResponse } from "next/server";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

let db: FakeDb = {};
const sent: Array<Record<string, any>> = [];

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => fakeSupabase(db),
    createServerSupabaseClient: async () => fakeSupabase(db),
  },
});
mock.module("@/lib/domains/auth", {
  namedExports: {
    requireAdminUser: async () => ({ user: { id: "admin-1", email: "admin@example.test" } }),
    domainErrorResponse: (err: unknown) => NextResponse.json({ error: String(err) }, { status: 500 }),
  },
});
mock.module("@/lib/email/resend", {
  namedExports: { sendResendEmail: async (message: Record<string, any>) => (sent.push(message), { ok: true }) },
});

const dac7 = await import("../app/api/admin/stalls/dac7-export/route");
const list = await import("../app/api/admin/stalls/route");
const moderate = await import("../app/api/admin/stalls/[id]/moderate/route");
const earlyPayout = await import("../app/api/admin/stalls/[id]/early-payout/route");
const report = await import("../app/api/storefront/stalls/report/route");
const upload = await import("../app/api/storefront/stalls/report/upload/route");
const { evaluateStallAutoFlag } = await import("../lib/stalls/moderation");
const { loadPublicStall } = await import("../lib/stalls/publicStall");

const UPGRADE = { plan: "stall-pro", theme: "rose-reverie" };
const store = (id: string, extra: Record<string, unknown>) => ({
  id,
  name: id,
  subdomain: id,
  owner_id: `owner-${id}`,
  lane: null,
  current_plan_name: "starter-store",
  branding: { kind: "store" },
  stall_upgrade: null,
  stall_open: true,
  ...extra,
});
const orders = (storeId: string, count: number, stallOrder: boolean) =>
  Array.from({ length: count }, (_, i) => ({
    id: `${storeId}-${stallOrder ? "stall" : "store"}-${i}`,
    store_id: storeId,
    subtotal: 10,
    shipping_cost: 0,
    currency: "GBP",
    status: "paid",
    payment_status: "paid",
    is_stall_order: stallOrder,
    created_at: "2026-06-01T00:00:00.000Z",
  }));

beforeEach(() => {
  sent.length = 0;
  db = {
    stores: [
      store("moved", { stall_upgrade: UPGRADE }),
      store("stall", { lane: "stall", current_plan_name: "stall-plus", branding: { kind: "stall" } }),
      store("plain", {}),
    ],
    orders: [...orders("moved", 31, true), ...orders("moved", 5, false), ...orders("plain", 40, false)],
    profiles: [{ id: "owner-moved", email: "seller@example.test", full_name: "Seller" }],
  };
});

const call = (body: unknown) =>
  new NextRequest("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

test("the tax export counts an upgraded seller's stall orders and not their store orders", async () => {
  const res = await dac7.GET(new NextRequest("http://localhost/api?year=2026&format=json"));
  const { rows } = await res.json();
  assert.deepEqual(
    rows.map((r: any) => [r.store_id, r.completed_orders_count, r.gross_consideration]),
    [["moved", 31, "310.00"]]
  );
});

test("a buyer can report an upgraded store", async () => {
  const ok = await report.POST(call({ storeId: "moved", reason: "other", details: "Never arrived" }));
  assert.ok(ok.status < 300, `status ${ok.status}`);
  assert.equal(db.stall_reports.length, 1);
});

test("report photos upload for an upgraded store", async () => {
  const photo = (storeId: string) => {
    const form = new FormData();
    form.set("storeId", storeId);
    form.set("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0])], "a.png", { type: "image/png" }));
    return upload.POST(new NextRequest("http://localhost/api", { method: "POST", body: form }));
  };
  assert.equal((await photo("moved")).status, 201);
  assert.equal((await photo("nobody")).status, 404);
});

test("reports flag an upgraded store for review", async () => {
  db.stall_reports = ["a", "b", "c"].map((n) => ({
    id: n,
    store_id: "moved",
    reporter_email: `${n}@example.test`,
    created_at: new Date().toISOString(),
  }));
  assert.equal((await evaluateStallAutoFlag(fakeSupabase(db) as never, "moved")).flagged, true);
});

test("admin can moderate an upgraded store, and the owner is told about their store", async () => {
  const ok = await moderate.POST(call({ action: "warn", note: "Please reply to buyers" }), params("moved"));
  assert.equal(ok.status, 200, await ok.clone().text());
  assert.match(JSON.stringify(sent), /your store/i);
  assert.doesNotMatch(JSON.stringify(sent), /dashboard\/stall|your stall/i);
  const no = await moderate.POST(call({ action: "warn", note: "x" }), params("nobody"));
  assert.equal(no.status, 404);
});

test("admin can set early payout on an upgraded store only", async () => {
  assert.equal((await earlyPayout.POST(call({ policy: "never" }), params("moved"))).status, 200);
  assert.equal((await earlyPayout.POST(call({ policy: "never" }), params("plain"))).status, 404);
});

test("the admin list has upgraded stores and their open reports, marked as upgraded", async () => {
  db.stall_reports = [{ id: "r1", store_id: "moved", status: "open", reason: "other", created_at: new Date().toISOString() }];
  const res = await list.GET(new NextRequest("http://localhost/api?filter=reported"));
  const body = await res.json();
  assert.deepEqual(body.stalls.map((s: any) => [s.id, s.upgraded, s.open_reports_count]), [["moved", true, 1]]);
  assert.deepEqual([body.reports[0].shop.name, body.reports[0].shop.kind], ["moved", "store"]);
  const all = await (await list.GET(new NextRequest("http://localhost/api"))).json();
  assert.deepEqual(all.stalls.map((s: any) => s.id).sort(), ["moved", "stall"]);
});

test("admin says Open or Closed as buyers get it: a switch left off before the upgrade closes nothing", async () => {
  for (const s of db.stores) s.stall_open = false;
  const shown = async (query = "") =>
    Object.fromEntries(
      (await (await list.GET(new NextRequest(`http://localhost/api${query}`))).json()).stalls.map((s: any) => [
        s.id,
        s.status_label,
      ])
    );
  assert.deepEqual(await shown(), { moved: "Open", stall: "Closed" });
  assert.deepEqual(await shown("?filter=closed"), { stall: "Closed" });
  assert.equal((await loadPublicStall(fakeSupabase(db) as never, "moved"))?.open, true);
  assert.equal((await loadPublicStall(fakeSupabase(db) as never, "stall"))?.open, false);

  const moved = db.stores.find((s) => s.id === "moved")!;
  for (const [change, label] of [
    [{ stall_paused: true }, "Paused"],
    [{ stall_paused: false, public_status: "paused_checkout" }, "Checkout paused"],
    [{ public_status: null, billing_status: "suspended" }, "Billing suspended"],
  ] as const) {
    Object.assign(moved, change);
    assert.equal((await shown()).moved, label);
  }
});
