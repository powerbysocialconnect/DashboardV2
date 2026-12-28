/**
 * STALL 10-completed-sales "All good" early-payout rule & admin control tests.
 * Covers 0/9/10 sales, refunded/part-refunded/disputed exclusions, all 3 admin policies,
 * seller/co-owner blocked on admin route, count & policy read failures (fail closed),
 * double-tap, confirmed-at-9 then tapped-at-10, concurrent taps at 10, confirmed-before-ship,
 * problem reported after All good, no-hold stall, daily job single release, admin release, and wording.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

process.env.CRON_SECRET = "test-cron-secret";
process.env.STRIPE_SECRET_KEY = "sk_test_fake";

const LAFAMOUS = "9b5469b4-ddaf-4f41-b3de-b7ace2b74e54";
const STALL_ID = "22222222-2222-4222-8222-222222222222";
const OWNER_ID = "aaaaaaaa-0000-4000-8000-000000000001";
const ADMIN_ID = "aaaaaaaa-0000-4000-8000-000000000099";
const ORDER_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const DAY = 86_400_000;

type Row = Record<string, any>;
let db: Record<string, Row[]> = {};
let transfers: Row[] = [];
let sentEmails: Row[] = [];
let failNextStorePolicyRead = false;
let failNextOrdersCountRead = false;
let failNextMembersRead = false;
let failNextAuthLookup = false;
const CO_OWNER_ID = "aaaaaaaa-0000-4000-8000-000000000002";
const REVOKED_CO_OWNER_ID = "aaaaaaaa-0000-4000-8000-000000000003";
const USER_EMAILS: Record<string, string> = {
  [OWNER_ID]: "seller@example.test",
  [CO_OWNER_ID]: "coowner@example.test",
  [REVOKED_CO_OWNER_ID]: "former-coowner@example.test",
};
let currentUser: { id: string; email: string; isAdmin: boolean } = {
  id: OWNER_ID,
  email: "seller@example.test",
  isAdmin: false,
};

function query(table: string) {
  const filters: Array<(r: Row) => boolean> = [];
  let patch: Row | null = null;
  let selectCols = "";
  let max = Infinity;
  let from = 0;
  const where = (f: (r: Row) => boolean) => (filters.push(f), q);
  const run = () => {
    if (table === "stores" && selectCols.includes("early_payout_policy") && !patch && failNextStorePolicyRead) {
      failNextStorePolicyRead = false;
      return { data: null, error: { message: "simulated store policy read failure" } };
    }
    if (table === "orders" && selectCols.includes("issue_refunded_minor") && !patch && failNextOrdersCountRead) {
      failNextOrdersCountRead = false;
      return { data: null, error: { message: "simulated count query failure" } };
    }
    if (table === "stall_members" && !patch && failNextMembersRead) {
      failNextMembersRead = false;
      return { data: null, error: { message: "simulated stall_members read failure" } };
    }
    const rows = (db[table] ??= []).filter((r) => filters.every((f) => f(r))).slice(from, from + max);
    if (patch) {
      for (const row of rows) Object.assign(row, patch);
    }
    return { data: rows.map((r) => structuredClone(r)), error: null };
  };
  const one = async () => {
    const r = run();
    if (r.error) return { data: null, error: r.error };
    return { data: r.data[0] ?? null, error: null };
  };
  const q: any = {
    select: (cols = "*") => ((selectCols = cols), q),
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
  rpc: async () => ({ data: true, error: null }),
  auth: {
    admin: {
      getUserById: async (uid: string) => {
        if (failNextAuthLookup) {
          failNextAuthLookup = false;
          return { data: { user: null }, error: { message: "simulated auth lookup failure" } };
        }
        return { data: { user: { email: USER_EMAILS[uid] ?? "seller@example.test" } }, error: null };
      },
    },
  },
};

let transfersCapability = "active";
mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      paymentIntents: { retrieve: async () => ({ latest_charge: "ch_test_1" }) },
      disputes: { list: async () => ({ data: [] }) },
      accounts: { retrieve: async () => ({ capabilities: { transfers: transfersCapability } }) },
      transfers: {
        list: async ({ transfer_group }: Row) => ({ data: transfers.filter((t) => t.transfer_group === transfer_group) }),
        create: async (args: Row) => {
          const tr = { id: `tr_${transfers.length + 1}`, amount_reversed: 0, ...args };
          transfers.push(tr);
          return tr;
        },
        retrieve: async () => transfers[0],
      },
      refunds: { create: async () => ({ id: "re_1" }) },
    },
  },
});
mock.module("@/lib/email/resend", {
  namedExports: {
    sendResendEmail: async (payload: Row) => {
      sentEmails.push(payload);
      return { ok: true, id: `em_${sentEmails.length}` };
    },
  },
});
mock.module("@/lib/stalls/rateLimit", {
  namedExports: { checkStallRateLimit: async () => true, extractClientIp: () => "127.0.0.1" },
});
mock.module("@/lib/issues/maintenance", {
  namedExports: { closeExpiredRejections: async () => null, runIssueJobs: async () => ({}) },
});
mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: currentUser.id, email: currentUser.email } }, error: null }) },
    }),
    createAdminClient: () => supabase,
  },
});
mock.module("@/lib/domains/auth", {
  namedExports: {
    requireAdminUser: async () => {
      if (!currentUser.isAdmin) {
        const err = new Error("Forbidden");
        (err as any).status = 403;
        throw err;
      }
      return { user: { id: currentUser.id, email: currentUser.email } };
    },
    domainErrorResponse: (err: any) =>
      new Response(JSON.stringify({ error: err?.message || "Forbidden" }), { status: err?.status || 500 }),
  },
});

const {
  STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES,
  sellerEarlyPayoutRuleCopy,
  sellerShipHintCopy,
  adminEarlyPayoutActiveLabel,
} = await import("../lib/stalls/shipping");
const { hashBuyerAccessToken } = await import("../lib/stalls/moneyRules");
const {
  countCompletedStallSales,
  countCompletedStallSalesByStore,
  releaseStallOrderPayout,
} = await import("../lib/stalls/money");
const { POST: buyerAction } = await import("../app/api/stalls/orders/[orderId]/route");
const { POST: sellerAction } = await import("../app/api/dashboard/stores/[id]/stall-orders/route");
const { GET: dailyPayoutJob } = await import("../app/api/cron/stall-payouts/route");
const { POST: adminEarlyPayout } = await import("../app/api/admin/stalls/[id]/early-payout/route");
const { NextRequest } = await import("next/server");

const RAW_TOKEN = "buyer-secret-token-early-payout-1234";

function makeCompletedOrders(storeId: string, count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    store_id: storeId,
    is_stall_order: true,
    status: "paid",
    payment_status: "paid",
    payout_status: "released",
    refunded_amount: 0,
    refund_status: null,
    issue_refunded_minor: 0,
  }));
}

function seed(opts: {
  storeId?: string;
  policy?: string | null;
  completedSales?: number;
  extraOrders?: Row[];
  orderOverrides?: Row;
} = {}) {
  const storeId = opts.storeId ?? STALL_ID;
  transfers = [];
  sentEmails = [];
  failNextStorePolicyRead = false;
  failNextOrdersCountRead = false;
  failNextMembersRead = false;
  failNextAuthLookup = false;
  currentUser = { id: OWNER_ID, email: "seller@example.test", isAdmin: false };
  db = {
    stores: [
      {
        id: storeId,
        owner_id: OWNER_ID,
        name: "Clay Studio",
        lane: "stall",
        current_plan_name: "stall",
        country: "GB",
        currency: "GBP",
        stripe_account_id: "acct_seller_1",
        stripe_payouts_enabled: true,
        payouts_frozen: false,
        early_payout_policy: opts.policy ?? null,
      },
    ],
    products: [{ id: ITEM_ID, store_id: storeId, stock: 5, name: "Mug" }],
    orders: [
      {
        id: ORDER_ID,
        store_id: storeId,
        is_stall_order: true,
        status: "paid",
        payment_status: "paid",
        payout_status: "held",
        fulfillment_status: "shipped",
        currency: "GBP",
        total: 25,
        subtotal: 20,
        shipping_cost: 3,
        seller_payout_minor: 2300,
        shipping_tracked: true,
        shipping_speed: "Standard",
        release_at: new Date(Date.now() + 5 * DAY).toISOString(),
        payout_hold_days: 7,
        fulfilled_at: new Date(Date.now() - 2 * DAY).toISOString(),
        buyer_confirmed_at: null,
        problem_reported_at: null,
        withdrawal_requested_at: null,
        stripe_payment_intent_id: "pi_test_1",
        stripe_transfer_id: null,
        products: [{ product_id: ITEM_ID, name: "Mug", quantity: 1, price: 20, stock_decremented: true }],
        ...(opts.orderOverrides ?? {}),
      },
      ...makeCompletedOrders(storeId, opts.completedSales ?? 0),
      ...(opts.extraOrders ?? []),
    ],
    stall_order_tokens: [{ order_id: ORDER_ID, token_hash: hashBuyerAccessToken(RAW_TOKEN) }],
    stall_admin_audit_log: [],
    stall_audit_log: [],
    order_issue_requests: [],
  };
}

const tapAllGood = async () =>
  (await buyerAction(
    new NextRequest(`http://localhost/api/stalls/orders/${ORDER_ID}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "confirm", token: RAW_TOKEN }),
    }),
    { params: Promise.resolve({ orderId: ORDER_ID }) }
  ))!;

beforeEach(() => {
  transfers = [];
  sentEmails = [];
});

test("automatic policy: 0 and 9 completed sales wait; 10 completed sales pay early (with payout email only on release)", async () => {
  assert.equal(STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES, 10);

  // 0 sales -> waits, 0 transfers, 0 payout emails
  seed({ completedSales: 0 });
  const r0 = await tapAllGood();
  assert.equal(r0.status, 200);
  const j0 = await r0.json();
  assert.equal(j0.payoutStatus, "held");
  assert.equal(j0.releasedEarly, false);
  assert.ok(db.orders[0].buyer_confirmed_at);
  assert.equal(transfers.length, 0);
  assert.equal(sentEmails.length, 0);

  // 9 sales -> still waits
  seed({ completedSales: 9 });
  const r9 = await tapAllGood();
  assert.equal((await r9.json()).payoutStatus, "held");
  assert.equal(transfers.length, 0);

  // 10 sales -> pays early, 1 transfer
  seed({ completedSales: 10 });
  const r10 = await tapAllGood();
  const j10 = await r10.json();
  assert.equal(j10.payoutStatus, "released");
  assert.equal(j10.releasedEarly, true);
  assert.equal(transfers.length, 1);
});

test("refunded, part-refunded, disputed, and frozen orders are excluded from completed sales count", async () => {
  seed({
    completedSales: 9,
    extraOrders: [
      { id: "ex-1", store_id: STALL_ID, is_stall_order: true, payment_status: "refunded", payout_status: "released", refunded_amount: 25 },
      { id: "ex-2", store_id: STALL_ID, is_stall_order: true, payment_status: "paid", payout_status: "released", refunded_amount: 5 },
      { id: "ex-3", store_id: STALL_ID, is_stall_order: true, payment_status: "paid", payout_status: "released", refund_status: "partial" },
      { id: "ex-4", store_id: STALL_ID, is_stall_order: true, payment_status: "paid", payout_status: "released", issue_refunded_minor: 500 },
      { id: "ex-5", store_id: STALL_ID, is_stall_order: true, payment_status: "paid", payout_status: "disputed" },
      { id: "ex-6", store_id: STALL_ID, is_stall_order: true, payment_status: "paid", payout_status: "frozen" },
    ],
  });
  const res = await tapAllGood();
  assert.equal((await res.json()).payoutStatus, "held");
  assert.equal(transfers.length, 0);
});

test("admin policies: always pays at 0 sales; never waits at 15 sales; non-admin blocked; admin writes audit log", async () => {
  // Always at 0 sales -> releases immediately
  seed({ policy: "always", completedSales: 0 });
  assert.equal((await (await tapAllGood()).json()).payoutStatus, "released");
  assert.equal(transfers.length, 1);

  // Never at 15 sales -> waits
  seed({ policy: "never", completedSales: 15 });
  assert.equal((await (await tapAllGood()).json()).payoutStatus, "held");
  assert.equal(transfers.length, 0);

  // Seller / co-owner blocked on admin route (403)
  currentUser = { id: OWNER_ID, email: "seller@example.test", isAdmin: false };
  const badRes = await adminEarlyPayout(
    new NextRequest(`http://localhost/api/admin/stalls/${STALL_ID}/early-payout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ policy: "always" }),
    }),
    { params: Promise.resolve({ id: STALL_ID }) }
  );
  assert.equal(badRes.status, 403);
  assert.equal(db.stores[0].early_payout_policy, "never");

  // Admin succeeds and writes stall_admin_audit_log
  currentUser = { id: ADMIN_ID, email: "admin@example.test", isAdmin: true };
  const okRes = await adminEarlyPayout(
    new NextRequest(`http://localhost/api/admin/stalls/${STALL_ID}/early-payout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ policy: "always" }),
    }),
    { params: Promise.resolve({ id: STALL_ID }) }
  );
  assert.equal(okRes.status, 200);
  assert.equal(db.stores[0].early_payout_policy, "always");
  assert.equal(db.stall_admin_audit_log.length, 1);
  assert.equal(db.stall_admin_audit_log[0].admin_id, ADMIN_ID);
  assert.deepEqual(db.stall_admin_audit_log[0].metadata, { previous: "never", next: "always" });
});

test("count failure and policy read failure both fail closed (wait, 0 transfers)", async () => {
  seed({ policy: "always", completedSales: 15 });
  failNextStorePolicyRead = true;
  assert.equal((await (await tapAllGood()).json()).payoutStatus, "held");
  assert.equal(transfers.length, 0);

  seed({ policy: "automatic", completedSales: 15 });
  failNextOrdersCountRead = true;
  assert.equal((await (await tapAllGood()).json()).payoutStatus, "held");
  assert.equal(transfers.length, 0);
});

test("double-tap, confirmed at 9 then tapped at 10, and concurrent taps at 10 never release twice", async () => {
  // Confirmed at 9 -> reaches 10 -> tapped again -> still held, 0 transfers!
  seed({ completedSales: 9 });
  assert.equal((await (await tapAllGood()).json()).payoutStatus, "held");
  db.orders.push(...makeCompletedOrders(STALL_ID, 1)); // now 10 completed sales
  const second = await (await tapAllGood()).json();
  assert.equal(second.alreadyConfirmed, true);
  assert.equal(second.payoutStatus, "held");
  assert.equal(transfers.length, 0);

  // Two concurrent taps at 10 sales -> exactly 1 transfer!
  seed({ completedSales: 10 });
  const [a, b] = await Promise.all([tapAllGood(), tapAllGood()]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(transfers.length, 1);
});

test("confirmed before seller marks shipped: seller can still ship, release_at is set, daily job pays once", async () => {
  seed({
    completedSales: 2,
    orderOverrides: { fulfillment_status: "unfulfilled", fulfilled_at: null, release_at: null },
  });
  const confirmJson = await (await tapAllGood()).json();
  assert.equal(confirmJson.payoutStatus, "held");
  assert.ok(db.orders[0].buyer_confirmed_at);

  // Seller marks shipped -> sets release_at
  const shipRes = await sellerAction(
    new NextRequest(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: ORDER_ID, action: "ship", trackingNumber: "RM123GB", carrier: "Royal Mail" }),
    }),
    { params: Promise.resolve({ id: STALL_ID }) }
  );
  assert.ok(shipRes); assert.equal(shipRes.status, 200);
  assert.ok(db.orders[0].release_at);

  // Move release_at into the past -> daily job pays once, second run does not pay again
  db.orders[0].release_at = new Date(Date.now() - 60_000).toISOString();
  const runCron = () =>
    dailyPayoutJob(new NextRequest("http://localhost/api/cron/stall-payouts", { headers: { authorization: "Bearer test-cron-secret" } }));
  await runCron();
  await runCron();
  assert.equal(db.orders[0].payout_status, "released");
  assert.equal(transfers.length, 1);
});

test("problem reported after All good stops daily payout job; no-hold and deliberate admin release still work", async () => {
  // Problem reported after All good stops release
  seed({ completedSales: 2, orderOverrides: { release_at: new Date(Date.now() - 60_000).toISOString() } });
  await tapAllGood();
  db.orders[0].problem_reported_at = new Date().toISOString();
  await dailyPayoutJob(new NextRequest("http://localhost/api/cron/stall-payouts", { headers: { authorization: "Bearer test-cron-secret" } }));
  assert.equal(db.orders[0].payout_status, "held");
  assert.equal(transfers.length, 0);

  // Deliberate admin release works even under policy=never and 0 sales
  seed({ policy: "never", completedSales: 0 });
  const adminRel = await releaseStallOrderPayout(supabase, ORDER_ID);
  assert.equal(adminRel.ok, true);
  assert.equal(transfers.length, 1);

  // No-hold stall confirm saves buyer_confirmed_at without touching payout
  seed({ storeId: LAFAMOUS, orderOverrides: { payout_status: "released", fulfillment_status: "delivered" } });
  const nhRes = await tapAllGood();
  assert.equal(nhRes.status, 200);
  assert.ok(db.orders[0].buyer_confirmed_at);
  assert.equal(transfers.length, 0);
});

test("seller and admin wording matches the rule in force and never promises 10 sales under never/always", () => {
  const autoNew = sellerEarlyPayoutRuleCopy({ policy: "automatic", completedSales: 4 });
  assert.ok(autoNew.includes("7 days after the expected delivery date"));
  assert.ok(autoNew.includes("10 completed sales"));
  assert.ok(autoNew.includes("4 of 10"));

  const neverCopy = sellerEarlyPayoutRuleCopy({ policy: "never", completedSales: 4 });
  assert.ok(neverCopy.includes("7 days after the expected delivery date"));
  assert.ok(!neverCopy.includes("10 completed sales") && !neverCopy.includes("All good"));

  const alwaysCopy = sellerEarlyPayoutRuleCopy({ policy: "always", completedSales: 0 });
  assert.ok(alwaysCopy.includes("All good") && !alwaysCopy.includes("10 completed sales"));

  const shipNever = sellerShipHintCopy({ tracked: true, noHold: false, policy: "never", completedSales: 2 });
  assert.ok(shipNever.includes("7 days") && !shipNever.includes("10 completed sales"));

  assert.ok(adminEarlyPayoutActiveLabel({ policy: "automatic", completedSales: 4 }).includes("4 of 10"));
  assert.ok(adminEarlyPayoutActiveLabel({ policy: "never", completedSales: 12 }).includes("Never allow"));

  // Wording never runs past 10 of 10 completed sales
  const autoOver = sellerEarlyPayoutRuleCopy({ policy: "automatic", completedSales: 12 });
  assert.ok(autoOver.includes("10 of 10 completed sales"));
  assert.ok(!autoOver.includes("12 of 10"));

  const shipOver = sellerShipHintCopy({ tracked: true, noHold: false, policy: "automatic", completedSales: 25 });
  assert.ok(shipOver.includes("10 of 10 completed sales"));
  assert.ok(!shipOver.includes("25 of 10"));

  const adminOver = adminEarlyPayoutActiveLabel({ policy: "automatic", completedSales: 12 });
  assert.ok(adminOver.includes("10 of 10 completed sales"));
  assert.ok(!adminOver.includes("12 of 10"));
});

test("self-bought orders (guest owner/co-owner email, case-insensitive, and removed co-owners) are excluded from the 10-sales count and lookup failures fail closed", async () => {
  const selfBoughtRows: Row[] = [
    // Guest order with owner email
    {
      id: "self-owner-email",
      store_id: STALL_ID,
      is_stall_order: true,
      status: "paid",
      payment_status: "paid",
      payout_status: "released",
      refunded_amount: 0,
      refund_status: null,
      issue_refunded_minor: 0,
      buyer_user_id: null,
      address: { email: "seller@example.test" },
    },
    // Guest order with owner email in different case + whitespace
    {
      id: "self-owner-email-case",
      store_id: STALL_ID,
      is_stall_order: true,
      status: "paid",
      payment_status: "paid",
      payout_status: "released",
      refunded_amount: 0,
      refund_status: null,
      issue_refunded_minor: 0,
      buyer_user_id: null,
      address: { email: "  SELLER@Example.TEST  " },
    },
    // Guest order with active co-owner email in different case
    {
      id: "self-coowner-email",
      store_id: STALL_ID,
      is_stall_order: true,
      status: "paid",
      payment_status: "paid",
      payout_status: "released",
      refunded_amount: 0,
      refund_status: null,
      issue_refunded_minor: 0,
      buyer_user_id: null,
      address: { email: "  CoOwner@EXAMPLE.test " },
    },
    // Past (removed/revoked) co-owner purchase by email and by account
    {
      id: "self-revoked-coowner-email",
      store_id: STALL_ID,
      is_stall_order: true,
      status: "paid",
      payment_status: "paid",
      payout_status: "released",
      refunded_amount: 0,
      refund_status: null,
      issue_refunded_minor: 0,
      buyer_user_id: null,
      address: { email: "FORMER-COOWNER@example.test" },
    },
    {
      id: "self-revoked-coowner-account",
      store_id: STALL_ID,
      is_stall_order: true,
      status: "paid",
      payment_status: "paid",
      payout_status: "released",
      refunded_amount: 0,
      refund_status: null,
      issue_refunded_minor: 0,
      buyer_user_id: REVOKED_CO_OWNER_ID,
      address: { email: "other-email@example.test" },
    },
  ];

  // 9 real sales + 5 self-bought orders must stay at 9 and NOT unlock early payout
  seed({ completedSales: 9, extraOrders: selfBoughtRows });
  db.stall_members = [
    { id: "m1", store_id: STALL_ID, user_id: CO_OWNER_ID, role: "co_owner", status: "active" },
    { id: "m2", store_id: STALL_ID, user_id: REVOKED_CO_OWNER_ID, role: "co_owner", status: "revoked" },
  ];

  const singleRes = await countCompletedStallSales(supabase, STALL_ID);
  assert.deepEqual(singleRes, { ok: true, count: 9 });
  const batchMap = await countCompletedStallSalesByStore(supabase, [STALL_ID]);
  assert.equal(batchMap.get(STALL_ID), 9);

  const tapAt9 = await (await tapAllGood()).json();
  assert.equal(tapAt9.payoutStatus, "held");
  assert.equal(transfers.length, 0);

  // Lookup failure on stall_members fails closed (does NOT unlock early payout even with 10 real sales)
  seed({ completedSales: 10 });
  failNextMembersRead = true;
  const tapMembersErr = await (await tapAllGood()).json();
  assert.equal(tapMembersErr.payoutStatus, "held");
  assert.equal(transfers.length, 0);

  // Lookup failure on owner/co-owner email lookup fails closed (single + batch)
  seed({ completedSales: 10 });
  failNextAuthLookup = true;
  const tapAuthErr = await (await tapAllGood()).json();
  assert.equal(tapAuthErr.payoutStatus, "held");
  assert.equal(transfers.length, 0);

  failNextAuthLookup = true;
  const batchAuthErr = await countCompletedStallSalesByStore(supabase, [STALL_ID]);
  assert.equal(batchAuthErr.get(STALL_ID) ?? 0, 0);
});

test("unfinished Stripe setup makes no transfer attempt, so the next run after setup pays", async () => {
  seed({});
  transfersCapability = "inactive";
  const blocked = await releaseStallOrderPayout(supabase, ORDER_ID, { allowFromFrozen: false });
  assert.equal(blocked.ok, false);
  assert.equal(transfers.length, 0);
  assert.equal(db.orders[0].payout_status, "held");

  transfersCapability = "active";
  const paid = await releaseStallOrderPayout(supabase, ORDER_ID, { allowFromFrozen: false });
  assert.equal(paid.ok, true);
  assert.equal(transfers.length, 1);
});
