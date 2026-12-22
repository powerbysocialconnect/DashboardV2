/**
 * One stall is paid as soon as the buyer pays. Every other stall keeps the hold.
 * Stripe, email, the session and Supabase are fakes; the webhook, the daily job and the order routes are the real ones.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

process.env.CRON_SECRET = "test-cron-secret";
process.env.STRIPE_SECRET_KEY = "sk_test_fake";

const LAFAMOUS = "9b5469b4-ddaf-4f41-b3de-b7ace2b74e54";
const OTHER = "22222222-2222-4222-8222-222222222222";
const OWNER = "aaaaaaaa-0000-4000-8000-000000000001";
const ORDER = "55555555-5555-4555-8555-555555555555";
const ITEM = "66666666-6666-4666-8666-666666666666";
const DAY = 86_400_000;

type Row = Record<string, any>;
let db: Record<string, Row[]> = {};
let calls: string[] = [];
let transfers: Row[] = [];
let stripeRefuses = false;
let reversalRefused = false;

/** Enough of the Supabase query builder for these paths. Filters run when the query is awaited, like the database. */
function query(table: string) {
  const filters: Array<(r: Row) => boolean> = [];
  let patch: Row | null = null;
  let max = Infinity;
  let from = 0;
  const where = (f: (r: Row) => boolean) => (filters.push(f), q);
  const run = () => {
    const rows = (db[table] ??= []).filter((r) => filters.every((f) => f(r))).slice(from, from + max);
    if (patch) for (const row of rows) Object.assign(row, patch);
    return { data: rows.map((r) => structuredClone(r)), error: null };
  };
  const one = async () => ({ data: run().data[0] ?? null, error: null });
  const q: any = {
    select: () => q,
    order: () => q,
    update: (values: Row) => ((patch = values), q),
    insert: (values: Row) => ((db[table] ??= []).push({ ...values }), q),
    eq: (c: string, v: unknown) => where((r) => (r[c] ?? null) === v),
    neq: (c: string, v: unknown) => where((r) => r[c] !== v),
    is: (c: string, v: unknown) => where((r) => (r[c] ?? null) === v),
    in: (c: string, v: unknown[]) => where((r) => v.includes(r[c])),
    gte: (c: string, v: any) => where((r) => r[c] != null && r[c] >= v),
    lte: (c: string, v: any) => where((r) => r[c] != null && r[c] <= v),
    lt: (c: string, v: any) => where((r) => r[c] != null && r[c] < v),
    ilike: (c: string, v: string) => where((r) => String(r[c] ?? "").startsWith(v.replace("%", ""))),
    limit: (n: number) => ((max = n), q),
    range: (a: number, b: number) => ((from = a), (max = b - a + 1), q),
    maybeSingle: one,
    single: one,
    then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
  };
  return q;
}

const supabase: any = {
  from: query,
  rpc: async (fn: string, args: Row) => {
    const item = db.products!.find((p) => p.id === args.p_product_id);
    if (fn === "decrement_product_stock_atomic") {
      if (!item || item.stock < args.p_qty) return { data: false, error: null };
      item.stock -= args.p_qty;
      return { data: true, error: null };
    }
    if (fn === "increment_product_stock_atomic") {
      item!.stock += args.p_qty;
      return { data: true, error: null };
    }
    return { data: null, error: null };
  },
  auth: { admin: { getUserById: async () => ({ data: { user: { email: "seller@example.test" } }, error: null }) } },
};

mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      paymentIntents: { retrieve: async () => ({ latest_charge: "ch_1" }) },
      disputes: { list: async () => ({ data: [] }) },
      transfers: {
        list: async ({ transfer_group }: Row) => ({ data: transfers.filter((t) => t.transfer_group === transfer_group) }),
        create: async (input: Row, options: Row) => {
          if (stripeRefuses) throw new Error("Stripe said no");
          calls.push("transfer");
          transfers.push({ id: "tr_1", amount_reversed: 0, ...input, options });
          return transfers.at(-1);
        },
        retrieve: async () => transfers[0],
        createReversal: async (_id: string, { amount }: Row) => {
          if (reversalRefused) throw Object.assign(new Error("Not enough balance"), { type: "StripeInvalidRequestError" });
          calls.push(`reversal ${amount}`);
          transfers[0]!.amount_reversed += amount;
          return { id: "trr_1" };
        },
      },
      refunds: { create: async () => (calls.push("refund"), { id: "re_1" }) },
    },
  },
});
mock.module("@/lib/email/resend", { namedExports: { sendResendEmail: async () => ({ ok: true, id: "em_1" }) } });
mock.module("@/lib/stalls/rateLimit", {
  namedExports: { checkStallRateLimit: async () => true, extractClientIp: () => "127.0.0.1" },
});
mock.module("@/lib/issues/maintenance", {
  namedExports: { closeExpiredRejections: async () => null, runIssueJobs: async () => ({}) },
});
mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: OWNER, email: "seller@example.test" } }, error: null }) },
    }),
    createAdminClient: () => supabase,
  },
});

const { handleStallCheckoutCompleted } = await import("../lib/stalls/webhooks");
const { noHoldStallIds } = await import("../lib/stalls/noHold");
const { hashBuyerAccessToken } = await import("../lib/stalls/moneyRules");
const { issueDeadline } = await import("../lib/issues/rules");
const { orderStatus } = await import("../components/stalls/buyer/orderStatus");
const { buyerProtectionStripeLines } = await import("../lib/stalls/pricing");
const cron = await import("../app/api/cron/stall-payouts/route");
const seller = await import("../app/api/dashboard/stores/[id]/stall-orders/route");
const buyer = await import("../app/api/stalls/orders/[orderId]/route");
const { NextRequest } = await import("next/server");

const order = () => db.orders![0]!;

function setUp(storeId: string, stock = 3) {
  calls = [];
  transfers = [];
  stripeRefuses = false;
  reversalRefused = false;
  const created = new Date(Date.now() - 60_000).toISOString();
  db = {
    stores: [LAFAMOUS, OTHER].map((id) => ({
      id, owner_id: OWNER, name: "Test stall", subdomain: "test-stall", lane: "stall", current_plan_name: "stall", country: "GB",
      currency: "GBP", seller_type: "private", stripe_account_id: "acct_1", stripe_payouts_enabled: true, payouts_frozen: false,
    })),
    products: [{ id: ITEM, store_id: storeId, name: "Bag", stock }],
    orders: [{
      id: ORDER, store_id: storeId, is_stall_order: true, status: "pending", payment_status: "pending", payout_status: "pending",
      fulfillment_status: "unfulfilled", total: 25, currency: "GBP", seller_payout_minor: 2000, buyer_country: "GB", shipping_tracked: true,
      products: [{ product_id: ITEM, name: "Bag", quantity: 1, price: 20 }], created_at: created, updated_at: created,
    }],
  };
}
beforeEach(() => setUp(LAFAMOUS));

const pay = () =>
  handleStallCheckoutCompleted(supabase, {
    payment_status: "paid", payment_intent: "pi_1", amount_total: 2500,
    metadata: { is_stall_order: "true", order_id: ORDER, buyer_country: "GB" },
    customer_details: { email: "buyer@example.test", name: "Test Buyer", address: { country: "GB" } },
  } as any);
const runCron = async () =>
  (await cron.GET(new NextRequest("http://localhost/api/cron/stall-payouts", { headers: { authorization: "Bearer test-cron-secret" } }))).json();
const sell = async (body: Row) =>
  (await seller.POST(
    new NextRequest("http://localhost/x", { method: "POST", body: JSON.stringify({ orderId: ORDER, ...body }) }),
    { params: Promise.resolve({ id: order().store_id }) }
  ))!;

test("only Lafamousboutique is on the list", () => {
  assert.deepEqual(noHoldStallIds(), [LAFAMOUS]);
});

test("the seller is paid as soon as the buyer pays, from that buyer's own payment", async () => {
  assert.equal(await pay(), true);
  assert.deepEqual([order().payment_status, order().payout_status, order().stripe_transfer_id], ["paid", "released", "tr_1"]);
  assert.equal(transfers.length, 1);
  const { amount, destination, source_transaction, transfer_group, options } = transfers[0]!;
  assert.deepEqual([amount, destination, source_transaction, transfer_group], [2000, "acct_1", "ch_1", ORDER]);
  assert.equal(options.idempotencyKey, `${ORDER}payout`);
  assert.equal(db.products![0]!.stock, 2);
});

test("another stall stays held, with no release date until it is posted", async () => {
  setUp(OTHER);
  await pay();
  assert.deepEqual([order().payout_status, order().release_at], ["held", undefined]);
  await runCron();
  assert.deepEqual([order().payout_status, transfers.length], ["held", 0]);

  assert.equal((await sell({ action: "ship", trackingNumber: "T1" })).status, 200);
  assert.ok(Date.parse(order().release_at) > Date.now() + DAY, "posting sets the date");
  await runCron();
  assert.equal(order().payout_status, "held");
  // A paid-out order on another stall still cannot be posted or cancelled here.
  Object.assign(order(), { payout_status: "released", fulfillment_status: "unfulfilled" });
  assert.equal((await sell({ action: "ship", trackingNumber: "T1" })).status, 400);
  assert.equal((await sell({ action: "cancel" })).status, 400);
});

test("when Stripe refuses, the webhook succeeds, the order stays held and the daily job pays it", async () => {
  stripeRefuses = true;
  assert.equal(await pay(), true);
  assert.deepEqual([order().payment_status, order().payout_status], ["paid", "held"]);
  assert.ok(Date.parse(order().release_at) <= Date.now(), "due already, although it is not posted");

  assert.equal((await runCron()).failed.length, 1);
  assert.equal(order().payout_status, "held");
  stripeRefuses = false;
  assert.deepEqual((await runCron()).released, [ORDER]);
  assert.deepEqual([order().payout_status, transfers.length], ["released", 1]);
});

test("a repeated webhook pays once and takes stock once", async () => {
  await pay();
  await pay();
  await pay();
  assert.deepEqual([transfers.length, db.products![0]!.stock, order().payout_status], [1, 2, "released"]);
});

test("a repeated webhook also pays an order the first one could not", async () => {
  stripeRefuses = true;
  await pay();
  stripeRefuses = false;
  await pay();
  assert.deepEqual([transfers.length, db.products![0]!.stock, order().payout_status], [1, 2, "released"]);
});

test("an oversold order is refunded and never paid out", async () => {
  setUp(LAFAMOUS, 0);
  await pay();
  assert.deepEqual([order().payout_status, order().payment_status], ["refunded", "refunded"]);
  await pay();
  await runCron();
  assert.deepEqual([calls, transfers], [["refund"], []]);
});

test("the daily job never pays an order before its stock is taken", async () => {
  const old = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const cutOff = () => Object.assign(order(), {
    status: "paid", payment_status: "paid", payout_status: "held", stripe_payment_intent_id: "pi_1", release_at: old, created_at: old, updated_at: old,
  });
  cutOff();
  await runCron();
  assert.deepEqual([order().payout_status, db.products![0]!.stock], ["released", 2]);

  setUp(LAFAMOUS, 0);
  cutOff();
  await runCron();
  assert.deepEqual([order().payout_status, calls], ["refunded", ["refund"]]);

  // Still inside the ten minutes where a webhook may be working on it: leave it alone.
  setUp(LAFAMOUS);
  cutOff().updated_at = new Date().toISOString();
  await runCron();
  assert.deepEqual([order().payout_status, transfers.length], ["held", 0]);
});

test("a payout cut off half way is picked up again without paying twice", async () => {
  await pay();
  const old = new Date(Date.now() - 2 * 3_600_000).toISOString();
  Object.assign(order(), { payout_status: "releasing", stripe_transfer_id: null, updated_at: old });
  await runCron();
  assert.deepEqual([order().payout_status, order().stripe_transfer_id, transfers.length], ["released", "tr_1", 1]);

  Object.assign(order(), { payout_status: "releasing", store_id: OTHER, updated_at: old });
  await runCron();
  assert.equal(order().payout_status, "releasing", "other stalls are not touched");
});

test("problems, returns, open refund requests and frozen payouts still stop the payout", async () => {
  const blocks: Array<() => void> = [
    () => (order().problem_reported_at = new Date().toISOString()),
    () => (order().withdrawal_requested_at = new Date().toISOString()),
    () => (order().payout_status = "disputed"),
    () => (db.order_issue_requests = [{ order_id: ORDER, final: false, status: "requested", escalate_until: null }]),
    () => (db.stores![0]!.payouts_frozen = true),
  ];
  for (const block of blocks) {
    setUp(LAFAMOUS);
    stripeRefuses = true;
    await pay();
    stripeRefuses = false;
    block();
    await runCron();
    assert.equal(transfers.length, 0, block.toString());
  }
});

test("posting works after the payout and leaves the payout alone", async () => {
  await pay();
  const before = structuredClone(order());
  assert.equal((await sell({ action: "ship" })).status, 400, "a tracked order still needs its number");
  const res = await sell({ action: "ship", trackingNumber: "T1", carrier: "Royal Mail" });
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  assert.deepEqual([order().fulfillment_status, order().tracking_number], ["shipped", "T1"]);
  for (const key of ["payout_status", "release_at", "stripe_transfer_id", "payout_released_at"]) assert.equal(order()[key], before[key], key);
  await runCron();
  assert.equal(transfers.length, 1);
});

test("posting waits while a refund request is open", async () => {
  await pay();
  db.order_issue_requests = [{ order_id: ORDER, final: false, status: "requested", escalate_until: null }];
  assert.equal((await sell({ action: "ship", trackingNumber: "T1" })).status, 400);
  assert.equal(order().fulfillment_status, "unfulfilled");
});

test("cancelling after the payout takes the seller's share back before the buyer is refunded", async () => {
  await pay();
  assert.equal((await sell({ action: "cancel" })).status, 200);
  assert.deepEqual(calls, ["transfer", "reversal 2000", "refund"]);
  assert.deepEqual([order().payout_status, order().payment_status, db.products![0]!.stock], ["refunded", "refunded", 3]);
});

test("when the share cannot be taken back, nothing is refunded", async () => {
  await pay();
  reversalRefused = true;
  assert.equal((await sell({ action: "cancel" })).status, 400);
  assert.deepEqual([calls, order().payout_status, order().payment_status], [["transfer"], "released", "paid"]);
});

test("the buyer confirming arrival is only a note and never moves money", async () => {
  stripeRefuses = true;
  await pay();
  stripeRefuses = false;
  const token = "test-buyer-link-token";
  db.stall_order_tokens = [{ order_id: ORDER, token_hash: hashBuyerAccessToken(token) }];
  const confirm = async () =>
    (await buyer.POST(
      new NextRequest(`http://localhost/api/stalls/orders/${ORDER}`, { method: "POST", body: JSON.stringify({ token, action: "confirm" }) }),
      { params: Promise.resolve({ orderId: ORDER }) }
    ))!;
  assert.equal((await confirm()).status, 400, "not posted yet");
  order().fulfillment_status = "shipped";
  assert.equal((await confirm()).status, 200);
  assert.ok(order().buyer_confirmed_at);
  assert.deepEqual([order().payout_status, transfers.length], ["held", 0]);
});

test("an early payout does not shorten the time a buyer has to ask for a refund", () => {
  const posted = "2026-06-10T10:00:00.000Z";
  const deadline = (release_at: string | null) =>
    issueDeadline(
      { is_stall_order: true, shipping_tracked: true, fulfilled_at: posted, delivered_at: null, release_at } as any,
      "not_received" as any,
      { problem_window_days: 30, delivery_allowance_days: 14 } as any,
      0
    );
  assert.equal(deadline("2026-06-09T10:00:00.000Z")?.getTime(), deadline(null)?.getTime());
});

test("the buyer's order follows the parcel, not the payout, and nothing says the money is held", () => {
  const paidOut = { paymentStatus: "paid", payoutStatus: "released", fulfillmentStatus: "unfulfilled" } as any;
  assert.equal(orderStatus({ ...paidOut, noHold: true }).label, "Paid");
  assert.equal(orderStatus({ ...paidOut, noHold: true, fulfillmentStatus: "shipped" }).label, "Posted");
  assert.equal(orderStatus({ ...paidOut, noHold: true, fulfillmentStatus: "shipped", buyerConfirmedAt: "2026-01-01" }).label, "Completed");
  assert.equal(orderStatus(paidOut).label, "Completed", "other stalls as before");
  assert.doesNotMatch(JSON.stringify(buyerProtectionStripeLines(150, true, "GBP", LAFAMOUS)), /held/i);
  assert.match(JSON.stringify(buyerProtectionStripeLines(150, true, "GBP", OTHER)), /Held-payment/);
});
