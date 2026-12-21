/** Refund requests from click to money: the real routes and the real database functions, with a pretend Stripe. */
import { after as afterAll, before, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import * as nextServer from "next/server";
import sharp from "sharp";
import { pgDb } from "./helpers-pg-db";

 
process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";
process.env.ADMIN_NOTIFICATION_EMAIL = "team@example.test";
process.env.CRON_SECRET = "cron-secret";

const [OWNER, CO_OWNER, BUYER, OTHER, STAFF] = Array.from({ length: 5 }, () => randomUUID());
const [STALL, STORE, OTHER_STORE] = Array.from({ length: 3 }, () => randomUUID());
let db: Awaited<ReturnType<typeof pgDb>>;
let who: string | null = null;
let mail: Array<{ to: string; subject: string }> = [];
let later: Promise<unknown>[] = [];

mock.module("next/server", {
  namedExports: {
    ...nextServer,
    after: (work: () => Promise<unknown>) => void later.push(Promise.resolve().then(work)),
  },
});
mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => db.admin,
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: who ? { id: who, email: `${who}@example.test` } : null }, error: null }) },
    }),
  },
});
mock.module("@/lib/stalls/buyer", {
  namedExports: { getStallBuyer: async () => (who ? { userId: who, email: `${who}@example.test`, name: "Buyer" } : null) },
});
mock.module("@/lib/email/resend", {
  namedExports: { sendResendEmail: async (m: { to: string; subject: string }) => (mail.push(m), { id: "mail" }) },
});

// ─── Pretend Stripe ─────────────────────────────────────────────────────────
const bank = {
  refunds: [] as any[],
  reversals: [] as any[],
  transfers: [] as any[],
  calls: [] as any[],
  disputes: [] as any[],
  keys: new Map<string, any>(),
  /** Name of a call that should fail, and how. */
  fail: {} as Record<string, "refuse" | "lost" | "lost-after" | undefined>,
};
function once(name: string, key: string, make: () => any) {
  const how = bank.fail[name];
  if (how === "refuse") throw Object.assign(new Error("Stripe says no"), { type: "StripeInvalidRequestError" });
  if (how === "lost") throw Object.assign(new Error("connection lost"), { type: "StripeConnectionError" });
  if (!bank.keys.has(key)) bank.keys.set(key, make());
  if (how === "lost-after") throw Object.assign(new Error("connection lost"), { type: "StripeConnectionError" });
  return bank.keys.get(key);
}
const charge = (pi: string) => ({
  id: `ch_${pi}`,
  amount_refunded: bank.refunds.filter((r) => r.payment_intent === pi).reduce((t, r) => t + r.amount, 0),
  payment_intent: pi,
});

let r: Record<string, any> = {};
before(async () => {
  db = await pgDb("20261221140000_order_issue_requests.sql", [
    "20261220110000_stalls_chat_hardening.sql",
    "20261221110000_stall_co_owners.sql",
    "20261219180000_stalls_foundation.sql",
  ]);
  for (const id of [OWNER, CO_OWNER, BUYER, OTHER, STAFF]) {
    await db.sql("INSERT INTO auth.users (id, email) VALUES ($1, $2)", [id, `${id}@example.test`]);
    await db.sql(
      "INSERT INTO profiles (id, email, full_name, is_admin) VALUES ($1, $2, 'Test', $3) ON CONFLICT (id) DO UPDATE SET is_admin = EXCLUDED.is_admin",
      [id, `${id}@example.test`, id === STAFF]
    );
  }
  for (const [id, lane, name] of [[STALL, "stall", "Clay"], [STORE, "store", "Tees"], [OTHER_STORE, "stall", "Other"]]) {
    await db.sql(
      `INSERT INTO stores (id, owner_id, name, subdomain, branding, stripe_account_id, current_plan_name, lane)
       VALUES ($1, $2, $3, $4, $5, 'acct_shop', $6, $7)`,
      [id, id === OTHER_STORE ? OTHER : OWNER, name, `s-${id.slice(0, 8)}`, lane === "stall" ? { kind: "stall" } : {}, lane === "stall" ? "stall-plus" : "pro", lane]
    );
  }
  await db.sql("INSERT INTO stall_members (store_id, user_id, role, status, invited_by) VALUES ($1, $2, 'co_owner', 'active', $3)", [STALL, CO_OWNER, OWNER]);
  await db.sql("INSERT INTO stall_buyer_accounts (user_id, proven_email) VALUES ($1, 'buyer@example.test')", [BUYER]);

  const { stripe } = await import("@/lib/stripe");
  const s = stripe as any;
  s.refunds.list = async (q: any) => ({
    data: bank.refunds.filter((x) => x.payment_intent === q.payment_intent || `ch_${x.payment_intent}` === q.charge).slice().reverse(),
  });
  s.refunds.create = async (p: any, o: any) => {
    bank.calls.push({ name: "refund", p, o });
    return once("refund", o.idempotencyKey, () => {
      const made = { id: `re_${bank.refunds.length + 1}`, status: "succeeded", ...p };
      bank.refunds.push(made);
      return made;
    });
  };
  s.paymentIntents.retrieve = async (pi: string) => ({ id: pi, latest_charge: { ...charge(pi), transfer: null } });
  s.disputes.list = async (q: any, o: any) => {
    if (bank.fail.disputes) throw new Error("connection lost");
    return { data: bank.disputes.filter((d) => d.payment_intent === q.payment_intent && d.account === o?.stripeAccount) };
  };
  s.transfers.list = async () => ({ data: [] });
  s.transfers.create = async (p: any, o: any) =>
    once("transfer", o.idempotencyKey, () => {
      const made = { id: `tr_${randomUUID()}`, amount_reversed: 0, ...p };
      bank.transfers.push(made);
      return made;
    });
  s.transfers.retrieve = async (id: string) => bank.transfers.find((t) => t.id === id);
  s.transfers.listReversals = async (id: string) => ({ data: bank.reversals.filter((x) => x.transfer === id) });
  s.transfers.createReversal = async (id: string, p: any, o: any) => {
    bank.calls.push({ name: "reversal", p, o });
    return once("reversal", o.idempotencyKey, () => {
      const t = bank.transfers.find((x) => x.id === id);
      const amount = p.amount ?? t.amount - t.amount_reversed;
      t.amount_reversed += amount;
      const made = { id: `trr_${bank.reversals.length + 1}`, transfer: id, ...p, amount };
      bank.reversals.push(made);
      return made;
    });
  };
  r = {
    buyerOrder: await import("../app/api/buying/orders/[orderId]/issues/route"),
    buyerIssue: await import("../app/api/buying/issues/[requestId]/route"),
    photos: await import("../app/api/buying/issues/[requestId]/photos/route"),
    list: await import("../app/api/dashboard/stores/[id]/issues/route"),
    seller: await import("../app/api/dashboard/stores/[id]/issues/[requestId]/route"),
    settings: await import("../app/api/dashboard/stores/[id]/issues/settings/route"),
    adminList: await import("../app/api/admin/issues/route"),
    admin: await import("../app/api/admin/issues/[requestId]/route"),
    refund: await import("../lib/issues/refund"),
    jobs: await import("../lib/issues/maintenance"),
    money: await import("../lib/stalls/money"),
    hooks: await import("../lib/stalls/webhooks"),
  };
});
afterAll(() => db?.close());
beforeEach(async () => {
  await db.sql("DELETE FROM order_issue_events");
  await db.sql("DELETE FROM order_issue_photos");
  await db.sql("DELETE FROM order_issue_requests");
  await db.sql("DELETE FROM orders");
  await db.sql("DELETE FROM store_issue_settings");
  await db.sql("UPDATE stores SET seller_type = 'private'");
  await db.sql("DELETE FROM stall_rate_hits").catch(() => undefined);
  Object.assign(bank, { refunds: [], reversals: [], transfers: [], calls: [], disputes: [], keys: new Map(), fail: {} });
  db.files.clear();
  mail = [];
});

// ─── Small helpers ──────────────────────────────────────────────────────────
async function call(handler: any, params: Record<string, string>, body?: unknown, as: string | null = who, headers: Record<string, string> = {}) {
  who = as;
  const raw = body instanceof Uint8Array;
  const request = new NextRequest("http://localhost/api/x" + (params.query ?? ""), {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(raw ? { "content-length": String(body.length) } : {}), ...headers },
    ...(body === undefined ? {} : { body: raw ? (body as any) : JSON.stringify(body) }),
  });
  const res = await handler(request, { params: Promise.resolve(params) });
  const out = await res.json();
  await Promise.all(later.splice(0));
  return { status: res.status as number, body: out };
}
/** Stall: item 20.00, postage 3.00, Buyer Protection 1.70. Store: two tees, 24.00. */
async function newOrder(kind: "stall" | "store", extra: Record<string, unknown> = {}) {
  const id = randomUUID();
  const row: Record<string, unknown> = {
    id,
    store_id: kind === "stall" ? STALL : STORE,
    buyer_user_id: BUYER,
    status: "paid",
    payment_status: "paid",
    currency: "GBP",
    stripe_payment_intent_id: `pi_${id}`,
    ...(kind === "stall"
      ? {
          is_stall_order: true, total: 24.7, subtotal: 20, shipping_cost: 3, seller_payout_minor: 2300,
          buyer_protection_fee_minor: 170, payout_status: "held",
          products: [{ name: "Cup", quantity: 2, price: 5 }, { name: "Vase", quantity: 1, price: 10 }],
        }
      : { total: 24, products: [{ name: "Tee", quantity: 2, price: 24, unit_price: 12 }] }),
    ...extra,
  };
  const keys = Object.keys(row);
  await db.sql(
    `INSERT INTO orders (${keys.join(",")}) SELECT ${keys.join(",")} FROM jsonb_populate_record(NULL::orders, $1::text::jsonb)`,
    [JSON.stringify(row)]
  );
  return id;
}
const orderRow = async (id: string) => (await db.sql("SELECT * FROM orders WHERE id = $1", [id]))[0];
const issueRow = async (id: string) => (await db.sql("SELECT * FROM order_issue_requests WHERE id = $1", [id]))[0];
const STORY = { reason: "damaged", description: "It arrived in two pieces." };
async function open(orderId: string, extra: Record<string, unknown> = {}) {
  const res = await call(r.buyerOrder.POST, { orderId }, { ...STORY, ...extra }, BUYER);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id as string;
}
const seller = (requestId: string, body: unknown, as = OWNER, id = STALL) => call(r.seller.POST, { id, requestId }, body, as);
const staff = (requestId: string, body: unknown, as: string | null = STAFF) => call(r.admin.POST, { requestId }, body, as);
const age = (id: string, set: string) => db.sql(`UPDATE order_issue_requests SET ${set} WHERE id = $1`, [id]);
const soon = () => Date.now() + 60_000;

// ─── Who may do what ────────────────────────────────────────────────────────
test("only the buyer of the order can see or open a request, and nothing they send sets the amount", async () => {
  const order = await newOrder("stall");
  const denied = await call(r.buyerOrder.POST, { orderId: order }, { ...STORY, user_id: BUYER, buyer_user_id: BUYER }, OTHER);
  const missing = await call(r.buyerOrder.POST, { orderId: randomUUID() }, STORY, OTHER);
  assert.deepEqual([denied.status, denied.body], [404, missing.body], "someone else's order looks like no order");
  assert.equal((await call(r.buyerOrder.GET, { orderId: order }, undefined, OTHER)).status, 404);
  assert.equal((await call(r.buyerOrder.GET, { orderId: order }, undefined, null)).status, 401);
  assert.equal((await call(r.buyerOrder.GET, { orderId: "x' or 1=1" }, undefined, BUYER)).status, 404);
  assert.equal((await call(r.buyerOrder.POST, { orderId: order }, STORY, BUYER, { origin: "https://evil.test" })).status, 403);

  const before = await call(r.buyerOrder.GET, { orderId: order }, undefined, BUYER);
  assert.equal(before.body.canRequest, true);
  assert.equal(before.body.wholeOrderMinor, 2470);
  const id = await open(order, { items: [{ index: 0, quantity: 1 }], requestedMinor: 999999, amount: 999999, store_id: STORE });
  const row = await issueRow(id);
  assert.deepEqual([row.requested_minor, row.store_id, row.buyer_user_id, row.status], [500, STALL, BUYER, "requested"]);
  assert.equal((await orderRow(order)).payout_status, "frozen");
  assert.equal((await call(r.buyerOrder.POST, { orderId: order }, STORY, BUYER)).status, 409);
  assert.equal((await call(r.buyerIssue.POST, { requestId: id }, { action: "cancel" }, OTHER)).status, 404);
  assert.equal((await call(r.buyerIssue.POST, { requestId: id }, { action: "reject", message: "x" }, BUYER)).status, 400);
  assert.deepEqual(mail.map((m) => m.to).sort(), [`${OWNER}@example.test`, `${CO_OWNER}@example.test`].sort());
});

test("bad or late requests are refused", async () => {
  const order = await newOrder("stall");
  for (const bad of [{ reason: "constructor" }, { reason: null }, { description: "short" }, { description: "x".repeat(2001) }, { items: [{ index: 9, quantity: 1 }] }]) {
    assert.equal((await call(r.buyerOrder.POST, { orderId: order }, { ...STORY, ...bad }, BUYER)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  const late = await newOrder("stall", { created_at: "2026-01-01T00:00:00Z", delivered_at: "2026-01-05T00:00:00Z" });
  assert.equal((await call(r.buyerOrder.POST, { orderId: late }, STORY, BUYER)).status, 409);
  const unpaid = await newOrder("stall", { payment_status: "pending" });
  assert.equal((await call(r.buyerOrder.POST, { orderId: unpaid }, STORY, BUYER)).status, 409);
});

test("sellers reach only their own requests; co-owners reply but never decide; staff use the admin page", async () => {
  const id = await open(await newOrder("stall"));
  assert.equal((await call(r.seller.GET, { id: OTHER_STORE, requestId: id }, undefined, OTHER)).status, 404, "right owner, wrong stall");
  assert.equal((await seller(id, { action: "approve", refund: "full" }, OTHER, OTHER_STORE)).status, 404);
  assert.ok([403, 404].includes((await seller(id, { action: "approve", refund: "full" }, OTHER)).status));
  assert.ok([401, 403].includes((await call(r.list.GET, { id: STALL }, undefined, null)).status));
  assert.equal((await seller(id, { action: "approve", refund: "full" }, CO_OWNER)).status, 403);
  assert.equal((await seller(id, { action: "reject", note: "No" }, CO_OWNER)).status, 403);
  assert.equal((await seller(id, { action: "approve", refund: "full" }, STAFF)).status, 403);
  assert.equal((await staff(id, { action: "approve", refund: "full" }, OWNER)).status, 403);
  assert.equal((await staff(id, { action: "approve", refund: "full" }, null)).status, 401);
  assert.equal((await call(r.adminList.GET, {}, undefined, BUYER)).status, 403);
  assert.equal(bank.calls.length, 0);

  mail = [];
  assert.equal((await seller(id, { action: "reply", note: "Between us: check the box", audience: "seller" }, CO_OWNER)).status, 200);
  assert.equal(mail.length, 0, "an internal note is not emailed");
  assert.equal((await issueRow(id)).status, "requested", "an internal note is not an answer");
  assert.equal((await seller(id, { action: "reply", note: "Sorry! Can you send a photo?" }, CO_OWNER)).body.status, "under_review");
  mail = [];
  assert.equal((await staff(id, { action: "reply", note: "For you alone", audience: "buyer" })).status, 400, "no such choice");
  assert.equal((await staff(id, { action: "reply", note: "Staff only", audience: "admin" })).status, 200);
  assert.equal(mail.length, 0, "a staff note is not emailed");
  assert.equal((await staff(id, { action: "reply", note: "Between us", audience: "seller" })).status, 200);
  assert.ok(mail.length > 0 && mail.every((m) => m.to !== "buyer@example.test"));
  const order = (await issueRow(id)).order_id;
  const text = JSON.stringify((await call(r.buyerOrder.GET, { orderId: order }, undefined, BUYER)).body);
  assert.ok(text.includes("Can you send a photo") && !/Between us|Staff only|co_owner|Deduction|refundError/.test(text), text);
  const forSeller = JSON.stringify((await call(r.list.GET, { id: STALL }, undefined, OWNER)).body);
  assert.ok(forSeller.includes("Between us") && !forSeller.includes("Staff only"));
  assert.equal((await call(r.adminList.GET, { query: "?status=all" }, undefined, STAFF)).body.requests.length, 1);
});

// ─── Money ──────────────────────────────────────────────────────────────────
test("stall part refund before payout: the buyer gets it once and the seller is paid the rest", async () => {
  const order = await newOrder("stall");
  const id = await open(order, { items: [{ index: 0, quantity: 1 }] });
  assert.equal((await r.money.releaseStallOrderPayout(db.admin, order, { allowFromFrozen: true })).ok, false, "no payout while it is open");
  assert.equal((await seller(id, { action: "approve", refund: "requested", expectedMinor: 1 })).status, 409);
  assert.equal((await seller(id, { action: "approve", refund: { amountMinor: 2471 } })).status, 409);
  assert.equal((await seller(id, { action: "approve" })).status, 400);

  // Two clicks at once.
  const clicks = await Promise.all([1, 2].map(() => seller(id, { action: "approve", refund: "requested", expectedMinor: 500 })));
  assert.deepEqual(clicks.map((c) => c.status).sort(), [200, 409]);
  assert.deepEqual(bank.refunds.map((x) => x.amount), [500]);
  let row = await orderRow(order);
  assert.deepEqual([row.refunded_amount, row.payout_status, row.payment_status, row.issue_seller_deduction_minor], [5, "held", "paid", 500]);
  assert.equal(await r.hooks.handleStallChargeRefunded(db.admin, charge(`pi_${order}`)), true);
  assert.equal((await orderRow(order)).payout_status, "held", "Stripe's own message does not freeze it again");

  const paid = await r.money.releaseStallOrderPayout(db.admin, order);
  assert.equal(paid.ok, true, paid.error);
  assert.deepEqual(bank.transfers.map((t) => t.amount), [1800]);
  row = await orderRow(order);
  assert.equal(row.payout_status, "released");
  assert.ok(mail.some((m) => m.to === "buyer@example.test" && /Your refund/.test(m.subject)));
  assert.equal((await db.sql("SELECT 1 FROM stall_audit_log WHERE entity_id = $1", [id])).length, 1);
});

test("stall refunds after payout take the seller's part back, and never more than was paid", async () => {
  const order = await newOrder("stall");
  assert.equal((await r.money.releaseStallOrderPayout(db.admin, order, {})).ok, true);
  const first = await open(order, { items: [{ index: 1, quantity: 1 }] });
  assert.equal((await seller(first, { action: "approve", refund: "requested" })).status, 200);
  assert.deepEqual(bank.reversals.map((x) => x.amount), [1000]);
  const second = await open(order);
  assert.equal((await issueRow(second)).requested_minor, 1470);
  assert.equal((await seller(second, { action: "approve", refund: { amountMinor: 1471 } })).status, 409);
  assert.equal((await seller(second, { action: "approve", refund: "full" })).body.refundMinor, 1470);
  assert.deepEqual(bank.reversals.map((x) => x.amount), [1000, 1300]);
  assert.equal(bank.refunds.reduce((t, x) => t + x.amount, 0), 2470);
  const row = await orderRow(order);
  assert.deepEqual([row.payment_status, row.payout_status, row.refunded_amount], ["refunded", "refunded", 24.7]);
  assert.equal((await call(r.buyerOrder.POST, { orderId: order }, STORY, BUYER)).status, 409);
});

test("when a seller's payout cannot be taken back, PixeoCommerce decides", async () => {
  const order = await newOrder("stall");
  await r.money.releaseStallOrderPayout(db.admin, order, {});
  const id = await open(order);
  bank.fail.reversal = "refuse";
  const res = await seller(id, { action: "approve", refund: "full" });
  assert.deepEqual([res.status, res.body.ok, bank.refunds.length], [502, false, 0]);
  assert.equal((await issueRow(id)).status, "escalated");
  assert.equal((await orderRow(order)).issue_refunded_minor, 0, "the amount set aside is given back");
  assert.ok(mail.some((m) => m.to === "team@example.test"));
  assert.equal((await staff(id, { action: "approve", refund: "full", note: "We cover it" })).status, 200);
  assert.deepEqual(bank.refunds.map((x) => x.amount), [2470]);
});

test("a lost connection never refunds twice and is finished later", async () => {
  const order = await newOrder("stall");
  const id = await open(order);
  bank.fail.refund = "lost-after";
  assert.equal((await seller(id, { action: "approve", refund: "full" })).body.state, "processing");
  assert.equal((await issueRow(id)).status, "approved");
  assert.equal((await r.money.refundStallOrder(db.admin, order, "admin")).ok, false, "no second refund next to it");
  assert.equal((await r.money.releaseStallOrderPayout(db.admin, order, { allowFromFrozen: true })).ok, false);
  bank.fail = {};
  await age(id, "updated_at = now() - interval '1 hour'");
  const jobs = await r.jobs.runIssueJobs(db.admin, soon());
  assert.equal(jobs.refunds.handled, 1);
  assert.equal(bank.refunds.length, 1);
  assert.equal((await issueRow(id)).status, "refunded");
  assert.deepEqual(await r.refund.executeIssueRefund(db.admin, id), { state: "refunded", refundMinor: 2470 });
  assert.equal(bank.refunds.length, 1);
});

test("a store refund goes through the store's own Stripe account; staff can only advise", async () => {
  const order = await newOrder("store");
  const id = await open(order, { items: [{ index: 0, quantity: 1 }] });
  assert.equal((await staff(id, { action: "approve", refund: "full" })).status, 403);
  assert.equal((await staff(id, { action: "reject", note: "no" })).status, 403);
  assert.equal((await seller(id, { action: "reject", note: "Sold as seen" }, OWNER, STORE)).status, 200);
  assert.equal((await call(r.buyerIssue.POST, { requestId: id }, { action: "escalate", message: "Not fair" }, BUYER)).body.status, "escalated");
  assert.equal((await staff(id, { action: "advise", note: "The photo shows a hole. We suggest a refund." })).body.status, "under_review");
  assert.equal((await seller(id, { action: "approve", refund: "requested" }, OWNER, STORE)).status, 200);
  const [refund] = bank.calls;
  assert.deepEqual([refund.p.amount, refund.o.stripeAccount, bank.reversals.length], [1200, "acct_shop", 0]);
  let row = await orderRow(order);
  assert.deepEqual([row.payment_status, row.refunded_amount, row.refund_status], ["partially_refunded", 12, "partial"]);
  const rest = await open(order);
  assert.equal((await seller(rest, { action: "approve", refund: "full" }, OWNER, STORE)).body.refundMinor, 1200);
  row = await orderRow(order);
  assert.deepEqual([row.payment_status, row.status, row.refunded_amount], ["refunded", "refunded", 24]);
  assert.equal(await r.refund.isIssueRefund(charge(`pi_${order}`), "acct_shop"), true);
});

// ─── No answers, late answers ───────────────────────────────────────────────
test("a stall no: 7 days to ask for a review, then the payout goes; a review is final", async () => {
  const order = await newOrder("stall");
  const id = await open(order);
  assert.equal((await call(r.buyerIssue.POST, { requestId: id }, { action: "escalate" }, BUYER)).status, 409, "the seller still has time");
  assert.equal((await seller(id, { action: "reject" })).status, 400, "a no needs a reason");
  assert.equal((await seller(id, { action: "reject", note: "It left here whole" })).status, 200);
  assert.equal((await r.money.releaseStallOrderPayout(db.admin, order, { allowFromFrozen: true })).ok, false);
  await age(id, "escalate_until = now() - interval '1 minute'");
  assert.equal((await r.jobs.closeExpiredRejections(db.admin, soon())).handled, 1);
  assert.equal((await r.money.releaseStallOrderPayout(db.admin, order)).ok, true);

  const other = await newOrder("stall");
  const again = await open(other);
  await age(again, "respond_by = now() - interval '1 minute'");
  mail = [];
  assert.equal((await r.jobs.runIssueJobs(db.admin, soon())).escalated.handled, 1);
  assert.deepEqual(mail.map((m) => m.to), ["team@example.test"]);
  assert.equal((await seller(again, { action: "reject", note: "Too late" })).status, 409);
  assert.equal((await staff(again, { action: "reject", note: "The photos show normal wear" })).status, 200);
  assert.equal((await orderRow(other)).payout_status, "held");
  assert.equal((await call(r.buyerIssue.POST, { requestId: again }, { action: "escalate" }, BUYER)).status, 409);
  assert.equal((await call(r.buyerOrder.POST, { orderId: other }, STORY, BUYER)).status, 409);
});

test("a reply does not stop the 48 hours: PixeoCommerce takes over, once", async () => {
  const id = await open(await newOrder("stall"));
  assert.equal((await seller(id, { action: "reply", note: "I will look into it" })).body.status, "under_review");
  assert.equal((await r.jobs.runIssueJobs(db.admin, Date.now() + 60_000)).escalated.handled, 0, "still in time");
  await age(id, "respond_by = now() - interval '1 minute'");
  assert.equal((await r.jobs.runIssueJobs(db.admin, soon())).escalated.handled, 1);
  assert.equal((await issueRow(id)).status, "escalated");
  // Staff reply: back under review, but it stays with staff and is not handed over again.
  await staff(id, { action: "reply", note: "One more question", audience: "all" });
  mail = [];
  assert.deepEqual((await r.jobs.runIssueJobs(db.admin, soon())).escalated, { handled: 0, stuck: 0, timedOut: false });
  assert.equal(mail.length, 0);
});

test("a refund that is stuck is tried again daily but emailed once", async () => {
  const order = await newOrder("stall");
  await r.money.releaseStallOrderPayout(db.admin, order, {});
  const id = await open(order);
  bank.fail.refund = "refuse";
  mail = [];
  assert.equal((await seller(id, { action: "approve", refund: "full" })).body.state, "processing");
  const alerts = () => mail.filter((m) => m.to === "team@example.test").length;
  assert.equal(alerts(), 1);
  for (let day = 0; day < 2; day++) {
    await age(id, "updated_at = now() - interval '1 day'");
    await r.jobs.runIssueJobs(db.admin, soon());
  }
  assert.equal(alerts(), 1);
  assert.ok(bank.calls.filter((c) => c.name === "refund").length >= 3, "it did try again");
  bank.fail = {};
  await age(id, "updated_at = now() - interval '1 day'");
  await r.jobs.runIssueJobs(db.admin, soon());
  assert.equal((await issueRow(id)).status, "refunded");
  assert.deepEqual([bank.refunds.length, bank.reversals.length], [1, 1]);
});

// ─── Photos ─────────────────────────────────────────────────────────────────
const photo = (colour: string) =>
  sharp({ create: { width: 30, height: 20, channels: 3, background: colour } }).withExif({ IFD0: { Make: "SECRET" } }).jpeg().toBuffer();

test("photos: buyer only, cleaned, limited, private links, and deleted 150 days after the end but never before", async () => {
  const order = await newOrder("stall");
  const id = await open(order);
  const send = (data: Uint8Array, as: string | null = BUYER, headers = {}) => call(r.photos.POST, { requestId: id }, data, as, headers);
  assert.equal((await send(await photo("red"), OTHER)).status, 404);
  assert.equal((await send(await photo("red"), OWNER)).status, 404);
  assert.equal((await send(await photo("red"), null)).status, 401);
  assert.equal((await send(Buffer.from("<svg onload=alert(1)>"))).status, 415);
  assert.equal((await send(await photo("red"), BUYER, { "content-length": String(5 * 1024 * 1024) })).status, 413);
  assert.equal((await send(Buffer.alloc(4 * 1024 * 1024 + 1), BUYER, { "content-length": "10" })).status, 413, "a false length does not help");
  assert.equal(db.files.size, 0);

  const first = await send(await photo("red"));
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal((await send(await photo("red"))).body.id, first.body.id, "the same photo twice is one photo");
  for (const c of ["green", "blue", "black", "white"]) assert.equal((await send(await photo(c))).status, 201);
  assert.equal((await send(await photo("pink"))).status, 409, "five at most");
  assert.ok([...db.files.values()].every((f) => !f.includes("SECRET")));
  const seen = (await call(r.list.GET, { id: STALL }, undefined, OWNER)).body.requests[0].photos;
  assert.equal(seen.length, 5);
  assert.match(seen[0].url, /^https:\/\/files\.test\/.+\?for=300$/);

  // However old: open, escalated or still open to review means the photos stay.
  await db.sql("UPDATE order_issue_photos SET created_at = now() - interval '400 days'");
  for (const status of ["requested", "under_review", "escalated"]) {
    await age(id, `status = '${status}', respond_by = now() + interval '1 day', created_at = now() - interval '400 days', updated_at = now() - interval '400 days'`);
    await r.jobs.runIssueJobs(db.admin, soon());
    assert.equal(db.files.size, 5, status);
  }
  await staff(id, { action: "reject", note: "Normal wear" });
  await age(id, "resolved_at = now() - interval '149 days'");
  await r.jobs.runIssueJobs(db.admin, soon());
  assert.equal(db.files.size, 5);
  await age(id, "resolved_at = now() - interval '151 days'");
  bank.disputes = [{ payment_intent: `pi_${order}`, status: "under_review" }];
  await r.jobs.runIssueJobs(db.admin, soon());
  assert.equal(db.files.size, 5, "kept while the bank is looking");
  bank.disputes[0].status = "lost";
  bank.fail.disputes = "lost";
  await r.jobs.runIssueJobs(db.admin, soon());
  assert.equal(db.files.size, 5, "kept while Stripe cannot say");
  bank.fail = {};
  assert.equal((await r.jobs.runIssueJobs(db.admin, soon())).purged.handled, 1);
  assert.equal(db.files.size, 0);
  const row = await issueRow(id);
  assert.ok(row.evidence_purged_at);
  assert.equal(row.description, STORY.description, "the written record stays");
  assert.equal((await send(await photo("red"))).status, 409);
});

test("photos: a half-finished upload is cleaned up", async () => {
  const id = await open(await newOrder("stall"));
  const upload = db.admin.storage.from("x").upload;
  const storage = db.admin.storage as any;
  const real = storage.from;
  storage.from = () => ({ ...real(), upload: async (...a: any[]) => (await (upload as any)(...a), { error: new Error("cut off") }) });
  assert.equal((await call(r.photos.POST, { requestId: id }, await photo("red"), BUYER)).status, 500);
  storage.from = real;
  assert.equal((await call(r.list.GET, { id: STALL }, undefined, OWNER)).body.requests[0].photos.length, 0);
  await db.sql("UPDATE order_issue_photos SET created_at = now() - interval '2 days'");
  assert.equal((await r.jobs.runIssueJobs(db.admin, soon())).leftovers.handled, 1);
  assert.equal(db.files.size, 0);
});

test("limits: five new requests an hour", async () => {
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) codes.push((await call(r.buyerOrder.POST, { orderId: await newOrder("stall") }, STORY, BUYER)).status);
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
});

test("photos: an open bank dispute on a Store order keeps them, asked on the store's own Stripe account", async () => {
  const order = await newOrder("store");
  const id = await open(order);
  assert.equal((await call(r.photos.POST, { requestId: id }, await photo("red"), BUYER)).status, 201);
  assert.equal((await seller(id, { action: "approve", refund: "full" }, OWNER, STORE)).status, 200);
  await age(id, "resolved_at = now() - interval '151 days'");
  bank.disputes = [{ payment_intent: `pi_${order}`, status: "needs_response", account: "acct_shop" }];
  assert.equal((await r.jobs.runIssueJobs(db.admin, soon())).purged.handled, 0);
  assert.equal(db.files.size, 1);
  bank.disputes[0].status = "won";
  assert.equal((await r.jobs.runIssueJobs(db.admin, soon())).purged.handled, 1);
  assert.equal(db.files.size, 0);
});

test("time limits: 30 days for a problem everywhere; a change of mind depends on who sells", async () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  /** Opens a request on a new order delivered n days ago, and checks the page offers the reason exactly when it works. */
  const tryIt = async (kind: "stall" | "store", reason: string, n: number) => {
    await db.sql("DELETE FROM stall_rate_hits");
    const orderId = await newOrder(kind, { created_at: daysAgo(n + 5), delivered_at: daysAgo(n) });
    const page = await call(r.buyerOrder.GET, { orderId }, undefined, BUYER);
    const { status } = await call(r.buyerOrder.POST, { orderId }, { ...STORY, reason }, BUYER);
    assert.equal(page.body.reasons.some((x: any) => x.code === reason), status === 201, `${kind} ${reason} ${n}`);
    return status;
  };
  const sells = (type: string) => db.sql("UPDATE stores SET seller_type = $2 WHERE id = $1", [STALL, type]);
  for (const type of ["private", "trader"]) {
    await sells(type);
    assert.deepEqual([await tryIt("stall", "damaged", 29), await tryIt("stall", "damaged", 31)], [201, 409], type);
  }
  assert.deepEqual([await tryIt("stall", "changed_mind", 13), await tryIt("stall", "changed_mind", 15)], [201, 409]);
  await sells("private");
  assert.equal(await tryIt("stall", "changed_mind", 1), 409);

  assert.deepEqual([await tryIt("store", "changed_mind", 13), await tryIt("store", "changed_mind", 15)], [201, 409]);
  assert.deepEqual([await tryIt("store", "damaged", 29), await tryIt("store", "damaged", 31)], [201, 409]);
  assert.equal((await call(r.settings.PATCH, { id: STORE }, { returnDays: 60 }, OWNER)).status, 200);
  assert.deepEqual([await tryIt("store", "changed_mind", 59), await tryIt("store", "changed_mind", 61)], [201, 409]);
  assert.deepEqual([await tryIt("store", "damaged", 29), await tryIt("store", "damaged", 31)], [201, 409]);
});

test("a Store picks 14, 28, 30 or 60 days for a change of mind; stalls cannot change it", async () => {
  const patch = (id: string, returnDays: unknown, as = OWNER) => call(r.settings.PATCH, { id }, { returnDays }, as);
  const read = async () => (await call(r.settings.GET, { id: STORE }, undefined, OWNER)).body;
  assert.deepEqual(await read(), { returnDays: 14, choices: [14, 28, 30, 60], problemDays: 30 });
  for (const days of [28, 30, 60, 14]) {
    assert.equal((await patch(STORE, days)).status, 200);
    assert.equal((await read()).returnDays, days);
  }
  for (const bad of [0, 13, 15, 20.5, 90, "30", null]) assert.equal((await patch(STORE, bad)).status, 400);
  await assert.rejects(db.sql("UPDATE store_issue_settings SET return_days = 45"), /check/);
  assert.equal((await patch(STALL, 30)).status, 400);
  assert.ok([403, 404].includes((await patch(STORE, 30, OTHER)).status));
});
