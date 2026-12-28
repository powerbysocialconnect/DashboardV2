/**
 * Buyer reports and admin moderation cover every shop that sells: stalls, stores, upgraded stores and
 * websites with products. A pause or close is our own hold and never touches billing or the owner's state.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest, NextResponse } from "next/server";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

let db: FakeDb = {};
let isAdmin = true;
const sent: Array<Record<string, any>> = [];

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => fakeSupabase(db),
    createServerSupabaseClient: async () => fakeSupabase(db),
  },
});
mock.module("@/lib/domains/auth", {
  namedExports: {
    requireAdminUser: async () => {
      if (!isAdmin) throw new Error("FORBIDDEN");
      return { user: { id: "admin-1", email: "admin@example.test" } };
    },
    domainErrorResponse: (err: unknown) => NextResponse.json({ error: String(err) }, { status: 403 }),
  },
});
mock.module("@/lib/email/resend", {
  namedExports: { sendResendEmail: async (message: Record<string, any>) => (sent.push(message), { ok: true }) },
});

const list = await import("../app/api/admin/stalls/route");
const moderate = await import("../app/api/admin/stalls/[id]/moderate/route");
const report = await import("../app/api/storefront/stalls/report/route");
const upload = await import("../app/api/storefront/stalls/report/upload/route");
const { evaluateStallAutoFlag, isStallBlocked } = await import("../lib/stalls/moderation");
const { canStoreAcceptCheckout } = await import("../lib/stores/storeState");
const { reportableKind } = await import("../lib/stalls/shopKind");

const shop = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: id,
  subdomain: id,
  owner_id: `owner-${id}`,
  lane: null,
  current_plan_name: "starter-store",
  branding: { kind: "store" },
  stall_upgrade: null,
  stall_open: true,
  public_status: "active",
  billing_status: "active",
  is_disabled: false,
  ...extra,
});
const SHOPS = ["plain", "moved", "stall"] as const;
const WORD = { plain: "store", moved: "store", stall: "stall" } as const;

beforeEach(() => {
  isAdmin = true;
  sent.length = 0;
  db = {
    stores: [
      shop("plain"),
      shop("moved", { stall_upgrade: { plan: "stall-pro", theme: "rose-reverie" } }),
      shop("stall", { lane: "stall", current_plan_name: "stall-plus", branding: { kind: "stall" } }),
      shop("site", { current_plan_name: "basic-site", branding: { kind: "site" } }),
    ],
    products: SHOPS.map((id) => ({ id: `item-${id}`, store_id: id, name: "Item", active: true, status: "active" })),
    profiles: SHOPS.map((id) => ({ id: `owner-${id}`, email: `${id}@example.test`, full_name: "Owner" })),
    orders: [{ id: "o1", store_id: "moved", is_stall_order: true, payout_status: "held" }],
  };
});

const request = (body: unknown, ip = "203.0.113.1") =>
  new NextRequest("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
const send = (storeId: string, extra: Record<string, unknown> = {}, ip?: string) =>
  report.POST(request({ storeId, reason: "scam", ...extra }, ip));
const act = (id: string, action: string, extra: Record<string, unknown> = {}) =>
  moderate.POST(request({ action, ...extra }), { params: Promise.resolve({ id }) });
const row = (id: string) => db.stores.find((s) => s.id === id)!;

test("a buyer can report a normal store, an upgraded store and a stall, and one of their items", async () => {
  for (const [i, id] of SHOPS.entries()) {
    assert.equal((await send(id, { productId: `item-${id}` }, `198.51.100.${i}`)).status, 201, id);
  }
  assert.equal(db.stall_reports.length, 3);
});

test("unknown shops, websites that sell nothing and another shop's item are refused", async () => {
  assert.equal((await send("nobody")).status, 404);
  assert.equal((await send("site")).status, 404);
  assert.equal((await send("plain", { productId: "item-stall" })).status, 404);
  assert.equal(db.stall_reports?.length ?? 0, 0);
});

test("a website that sells products is reportable and called a website", () => {
  assert.equal(reportableKind(shop("w", { current_plan_name: "website-store-blog" })), "website");
  assert.equal(reportableKind(shop("w", { current_plan_name: "website-bookings-blog" })), null);
});

test("the report limits hold for a store as for a stall", async () => {
  for (const id of ["plain", "stall"]) {
    db.stall_reports = [];
    for (let i = 0; i < 3; i++) assert.equal((await send(id)).status, 201);
    assert.equal((await send(id)).status, 429, `${id}: fourth report on one shop`);
  }
  db.stall_reports = [];
  for (const id of ["plain", "plain", "moved", "moved", "stall"]) assert.equal((await send(id)).status, 201);
  assert.equal((await send("stall")).status, 429, "sixth report from one address");
});

test("the photo limit holds for a store", async () => {
  const photo = () => {
    const form = new FormData();
    form.set("storeId", "plain");
    form.set("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0])], "a.png", { type: "image/png" }));
    return upload.POST(
      new NextRequest("http://localhost/api", { method: "POST", headers: { "x-forwarded-for": "203.0.113.9" }, body: form })
    );
  };
  for (let i = 0; i < 15; i++) assert.equal((await photo()).status, 201);
  assert.equal((await photo()).status, 429);
});

test("auto-flag puts a store or stall in the queue and closes nothing", async () => {
  for (const id of ["plain", "stall"]) {
    db.stall_reports = ["a", "b", "c"].map((n) => ({
      id: n,
      store_id: id,
      reporter_email: `${n}@example.test`,
      created_at: new Date().toISOString(),
    }));
    assert.equal((await evaluateStallAutoFlag(fakeSupabase(db) as never, id)).flagged, true, id);
    assert.equal(row(id).auto_flagged, true);
    assert.equal(isStallBlocked(row(id)), false);
  }
  const body = await (await list.GET(new NextRequest("http://localhost/api"))).json();
  assert.deepEqual(body.queue.map((s: any) => [s.store_id, s.kind]), [["plain", "store"], ["stall", "stall"]]);
});

for (const id of SHOPS) {
  test(`admin actions on ${id}: warn, hide, pause, close, reopen and dismiss, each logged`, async () => {
    db.stall_reports = [{ id: "r1", store_id: id, status: "open", reason: "scam", created_at: new Date().toISOString() }];

    assert.equal((await act(id, "warn", { reason: "Please reply to buyers" })).status, 200);
    assert.match(sent.at(-1)!.subject, new RegExp(`your ${WORD[id]}`, "i"));

    assert.equal((await act(id, "hide_item", { productId: `item-${id}` })).status, 200);
    assert.equal(db.products.find((p) => p.id === `item-${id}`)!.active, false);

    assert.equal((await act(id, "pause")).status, 200);
    assert.equal(canStoreAcceptCheckout(row(id)).allowed, false);
    assert.match(sent.at(-1)!.subject, new RegExp(`your ${WORD[id]}`, "i"));
    assert.equal((await act(id, "reopen")).status, 200);
    assert.equal(canStoreAcceptCheckout(row(id)).allowed, true);

    assert.equal((await act(id, "close", { reason: "Fake goods", reportId: "r1" })).status, 200);
    assert.equal(canStoreAcceptCheckout(row(id)).allowed, false);
    assert.equal(db.stall_reports[0].status, "resolved");
    assert.equal((await act(id, "dismiss_report", { reportId: "r1" })).status, 200);
    assert.equal(db.stall_reports[0].status, "dismissed");

    assert.deepEqual(
      db.stall_admin_audit_log.map((a) => a.action),
      ["warn", "hide_item", "pause", "reopen", "close", "dismiss_report"]
    );
    if (id !== "stall") assert.doesNotMatch(JSON.stringify(sent), /dashboard\/stall|your stall/i);
  });
}

test("reopening lifts only our hold: billing, the owner's pause, disable and trash stay", async () => {
  const cases: Array<[Record<string, unknown>, string]> = [
    [{ billing_status: "suspended", is_disabled: true }, "suspended_unpaid"],
    [{ public_status: "paused_full" }, "paused_full"],
    [{ is_disabled: true, disabled_reason: "owner_request" }, "disabled"],
    [{ public_status: "trashed" }, "trashed"],
  ];
  for (const [state, expected] of cases) {
    Object.assign(row("plain"), { public_status: "active", billing_status: "active", is_disabled: false }, state);
    await act("plain", "close", { reason: "Check" });
    await act("plain", "reopen");
    assert.deepEqual(canStoreAcceptCheckout(row("plain")), { allowed: false, state: expected });
  }
});

test("freeze payouts is only for money we hold", async () => {
  assert.equal((await act("plain", "freeze_payouts")).status, 400);
  assert.notEqual(row("plain").payouts_frozen, true);
  for (const id of ["moved", "stall"]) {
    assert.equal((await act(id, "freeze_payouts")).status, 200, id);
    assert.equal(row(id).payouts_frozen, true);
    assert.equal((await act(id, "unfreeze_payouts")).status, 200, id);
  }
  db.stall_reports = SHOPS.map((id) => ({ id, store_id: id, status: "open", reason: "scam", created_at: new Date().toISOString() }));
  const body = await (await list.GET(new NextRequest("http://localhost/api"))).json();
  const canFreeze = Object.fromEntries(body.reports.map((r: any) => [r.store_id, r.shop.can_freeze]));
  assert.deepEqual(canFreeze, { plain: false, moved: true, stall: true });
});

test("a flag with no report can be cleared", async () => {
  Object.assign(row("plain"), { auto_flagged: true, auto_flag_reason: "Low ratings" });
  assert.equal((await act("plain", "dismiss_report")).status, 200);
  assert.equal(row("plain").auto_flagged, false);
});

test("someone who is not an admin is refused every action and the list", async () => {
  isAdmin = false;
  for (const action of ["warn", "pause", "close", "reopen", "hide_item", "freeze_payouts", "dismiss_report"]) {
    assert.equal((await act("plain", action, { reason: "x", productId: "item-plain" })).status, 403, action);
  }
  assert.equal((await list.GET(new NextRequest("http://localhost/api"))).status, 403);
  assert.equal(isStallBlocked(row("plain")), false);
  assert.equal(db.stall_admin_audit_log?.length ?? 0, 0);
});
