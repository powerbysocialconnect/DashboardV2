/**
 * STALL 7-day payout hold & backward-compatible buyer issue-deadline tests.
 * Covers tracked, untracked (short & long service), digital, no-hold, buyer confirms early,
 * open issue/dispute/freeze, existing +2 orders (deadline & payout date unchanged),
 * new orders (deadline & payout_hold_days), and the daily payout job just before and after release_at.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import type { IssueOrder, IssuePolicy } from "../lib/issues/rules";

process.env.CRON_SECRET = "test-cron-secret";
process.env.STRIPE_SECRET_KEY = "sk_test_fake";

const LAFAMOUS = "9b5469b4-ddaf-4f41-b3de-b7ace2b74e54";
const STALL_ID = "22222222-2222-4222-8222-222222222222";
const OWNER_ID = "aaaaaaaa-0000-4000-8000-000000000001";
const ORDER_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const DAY = 86_400_000;

type Row = Record<string, any>;
let db: Record<string, Row[]> = {};
let transfers: Row[] = [];
let updateHistory: Array<{ table: string; patch: Row }> = [];

function query(table: string) {
  const filters: Array<(r: Row) => boolean> = [];
  let patch: Row | null = null;
  let max = Infinity;
  let from = 0;
  const where = (f: (r: Row) => boolean) => (filters.push(f), q);
  const run = () => {
    const rows = (db[table] ??= []).filter((r) => filters.every((f) => f(r))).slice(from, from + max);
    if (patch) {
      updateHistory.push({ table, patch: structuredClone(patch) });
      for (const row of rows) Object.assign(row, patch);
    }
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
    const item = (db.products ?? []).find((p) => p.id === args.p_product_id);
    if (fn === "decrement_product_stock_atomic") {
      if (!item || item.stock < args.p_qty) return { data: false, error: null };
      item.stock -= args.p_qty;
      return { data: true, error: null };
    }
    if (fn === "increment_product_stock_atomic") {
      if (item) item.stock += args.p_qty;
      return { data: true, error: null };
    }
    return { data: null, error: null };
  },
  auth: { admin: { getUserById: async () => ({ data: { user: { email: "seller@example.test" } }, error: null }) } },
};

mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      paymentIntents: { retrieve: async () => ({ latest_charge: "ch_test_1" }) },
      disputes: { list: async () => ({ data: [] }) },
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
      auth: { getUser: async () => ({ data: { user: { id: OWNER_ID, email: "seller@example.test" } } }) },
    }),
    createAdminClient: () => supabase,
  },
});

const shipping = await import("../lib/stalls/shipping");
const { addWorkingDaysUtc, computeStallReleaseAt, hashBuyerAccessToken, parseMaxDeliveryDays } = await import("../lib/stalls/moneyRules");
const { issueDeadline } = await import("../lib/issues/rules");
const { canReportProblem } = await import("../components/stalls/buyer/orderActions");
const { handleStallCheckoutCompleted } = await import("../lib/stalls/webhooks");
const { POST: sellerAction } = await import("../app/api/dashboard/stores/[id]/stall-orders/route");
const { POST: buyerAction } = await import("../app/api/stalls/orders/[orderId]/route");
const { GET: dailyPayoutJob } = await import("../app/api/cron/stall-payouts/route");
const { NextRequest } = await import("next/server");

const policy: IssuePolicy = {
  trader_return_days: 14,
  store_return_days: 14,
  delivery_allowance_days: 7,
  problem_window_days: 30,
  max_age_days: 120,
  evidence_retention_days: 150,
  max_photos: 5,
};

const baseOrder: IssueOrder = {
  id: ORDER_ID,
  store_id: STALL_ID,
  is_stall_order: true,
  created_at: "2026-12-01T00:00:00Z",
  fulfilled_at: null,
  delivered_at: null,
  buyer_confirmed_at: null,
  currency: "GBP",
  total: 25,
  subtotal: 20,
  shipping_cost: 3,
  tax_minor: 0,
  refunded_amount: 0,
  seller_payout_minor: 2300,
  issue_seller_deduction_minor: 0,
  release_at: null,
  payout_hold_days: null,
  shipping_tracked: null,
  products: [{ name: "Ceramic Mug", quantity: 1, price: 20 }],
};

const isoDay = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const RAW_TOKEN = "buyer-secret-token-for-hold-tests-1234";

function seed(storeId: string, overrides: Row = {}, storeOverrides: Row = {}) {
  transfers = [];
  updateHistory = [];
  db = {
    stores: [
      {
        id: storeId,
        owner_id: OWNER_ID,
        name: storeId === LAFAMOUS ? "Lafamousboutique" : "Clay Studio",
        lane: "stall",
        current_plan_name: "stall",
        country: "GB",
        stripe_account_id: "acct_seller_1",
        stripe_payouts_enabled: true,
        payouts_frozen: false,
        stall_shipping_config: {
          countryCode: "GB",
          currency: "GBP",
          freeOverMinor: null,
          services: [
            { id: "s1", carrierName: "Royal Mail", serviceName: "Tracked 48", speed: "Standard", tracked: true, priceMinor: 350, days: "2-3 working days" },
            { id: "s2", carrierName: "Royal Mail", serviceName: "2nd Class", speed: "Standard", tracked: false, priceMinor: 250, days: "2-3 working days" },
            { id: "s3", carrierName: "Slow Post", serviceName: "Economy", speed: "Standard", tracked: false, priceMinor: 150, days: "8-10 working days" },
          ],
        },
        ...storeOverrides,
      },
    ],
    products: [{ id: ITEM_ID, store_id: storeId, stock: 5, active: true, name: "Ceramic Mug" }],
    orders: [
      {
        id: ORDER_ID,
        store_id: storeId,
        buyer_user_id: "buyer-1",
        is_stall_order: true,
        status: "paid",
        payment_status: "paid",
        payout_status: "held",
        fulfillment_status: "unfulfilled",
        currency: "GBP",
        total: 25,
        subtotal: 20,
        shipping_cost: 3,
        seller_payout_minor: 2300,
        shipping_tracked: true,
        shipping_speed: "Standard",
        shipping_service_name: "Royal Mail — Tracked 48",
        release_at: null,
        payout_hold_days: null,
        fulfilled_at: null,
        delivered_at: null,
        buyer_confirmed_at: null,
        problem_reported_at: null,
        withdrawal_requested_at: null,
        stripe_payment_intent_id: "pi_test_1",
        stripe_transfer_id: null,
        products: [{ product_id: ITEM_ID, name: "Ceramic Mug", quantity: 1, price: 20, stock_decremented: true }],
        ...overrides,
      },
    ],
    order_issue_requests: [],
    stall_order_tokens: [{ order_id: ORDER_ID, token_hash: hashBuyerAccessToken(RAW_TOKEN) }],
    stall_audit_log: [],
  };
}

beforeEach(() => {
  transfers = [];
  updateHistory = [];
});

test("constants and computeStallReleaseAt use 7-day hold for tracked, untracked (+ delivery days), and digital", () => {
  assert.equal(shipping.TRACKED_AUTO_RELEASE_DAYS, 7);
  assert.equal(shipping.UNTRACKED_AUTO_RELEASE_DAYS, 7);
  assert.equal((shipping as any).DIGITAL_HOLD_DAYS, 7);
  assert.equal((shipping as any).LEGACY_TRACKED_AUTO_RELEASE_DAYS, 2);

  const base = new Date("2026-12-20T12:00:00.000Z");

  // Tracked: dispatch + expectedMaxDeliveryDays (3) + 7 = +10 days
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: true, shippedAt: base, expectedMaxDeliveryDays: 3 })?.toISOString(),
    new Date(base.getTime() + 10 * DAY).toISOString()
  );

  // Untracked: same delivery-days logic as tracked! dispatch + expectedMaxDeliveryDays (3) + 7 = +10 days
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: false, shippedAt: base, expectedMaxDeliveryDays: 3 })?.toISOString(),
    new Date(base.getTime() + 10 * DAY).toISOString()
  );

  // Untracked with long service (10 working days from Sun Dec 20 = Fri Jan 1, +7 = Jan 8 = +19 cal days)
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: false, shippedAt: base, expectedMaxDeliveryDays: 10 })?.toISOString(),
    "2027-01-08T12:00:00.000Z"
  );

  // Untracked fallback when expectedMaxDeliveryDays omitted: Express=2+7=9, Standard=5+7=12
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: false, shippedAt: base, speed: "Express" })?.toISOString(),
    new Date(base.getTime() + 9 * DAY).toISOString()
  );
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: false, shippedAt: base, speed: "Standard" })?.toISOString(),
    new Date(base.getTime() + 12 * DAY).toISOString()
  );

  // Digital: paidAt + 7 days
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: true, tracked: false, paidAt: base })?.toISOString(),
    new Date(base.getTime() + 7 * DAY).toISOString()
  );
});

test("issueDeadline preserves old +2 orders and computes accurate deadlines for new tracked, untracked (short & long), no-hold, digital, and Store orders", () => {
  const shipped = "2026-12-03T00:00:00Z";

  // 1. Existing tracked order stored with +2 (payout_hold_days = null): expected = Dec 6, +30 = Jan 5
  const oldTracked: IssueOrder = {
    ...baseOrder,
    fulfilled_at: shipped,
    shipping_tracked: true,
    release_at: "2026-12-08T00:00:00Z",
    payout_hold_days: null,
  };
  assert.equal(isoDay(issueDeadline(oldTracked, "damaged", policy, 14)), "2027-01-05");
  assert.equal(isoDay(issueDeadline(oldTracked, "changed_mind", policy, 14)), "2026-12-20");

  // 2. Existing untracked order (payout_hold_days = null): stays on fulfilled_at + delivery_allowance_days (Dec 10)
  const oldUntracked: IssueOrder = {
    ...baseOrder,
    fulfilled_at: shipped,
    shipping_tracked: false,
    release_at: "2026-12-10T00:00:00Z",
    payout_hold_days: null,
  };
  assert.equal(isoDay(issueDeadline(oldUntracked, "damaged", policy, 14)), "2027-01-09");

  // 3. New tracked order (payout_hold_days = 7): release_at = Dec 13 (3 + 7), expected = Dec 6, +30 = Jan 5
  const newTracked: IssueOrder = {
    ...baseOrder,
    fulfilled_at: shipped,
    shipping_tracked: true,
    release_at: "2026-12-13T00:00:00Z",
    payout_hold_days: 7,
  };
  assert.equal(isoDay(issueDeadline(newTracked, "damaged", policy, 14)), "2027-01-05");
  assert.equal(isoDay(issueDeadline(newTracked, "changed_mind", policy, 14)), "2026-12-20");

  // 3b. payout_hold_days = 0 uses nullish coalescing (??), NOT || (does not fall back to 2)
  const zeroHoldTracked: IssueOrder = {
    ...baseOrder,
    fulfilled_at: shipped,
    shipping_tracked: true,
    release_at: "2026-12-06T00:00:00Z",
    payout_hold_days: 0,
  };
  assert.equal(isoDay(issueDeadline(zeroHoldTracked, "damaged", policy, 14)), "2027-01-05");

  // 4. New untracked order with SHORT service (3d < 7d allowance): max(Dec 6, Dec 10) = Dec 10 -> Jan 9 (never shortened)
  const newUntrackedShort: IssueOrder = {
    ...baseOrder,
    fulfilled_at: shipped,
    shipping_tracked: false,
    release_at: "2026-12-13T00:00:00Z",
    payout_hold_days: 7,
  };
  assert.equal(isoDay(issueDeadline(newUntrackedShort, "damaged", policy, 14)), "2027-01-09");

  // 5. New untracked order with LONG service (10d > 7d allowance): max(Dec 13, Dec 10) = Dec 13 -> Jan 12
  const newUntrackedLong: IssueOrder = {
    ...baseOrder,
    fulfilled_at: shipped,
    shipping_tracked: false,
    release_at: "2026-12-20T00:00:00Z",
    payout_hold_days: 7,
  };
  assert.equal(isoDay(issueDeadline(newUntrackedLong, "damaged", policy, 14)), "2027-01-12");

  // 6. No-hold stall: release_at = payment (before fulfilled_at), payout_hold_days = null -> fulfilled_at + 7 = Dec 10
  const noHoldOrder: IssueOrder = {
    ...baseOrder,
    store_id: LAFAMOUS,
    fulfilled_at: shipped,
    shipping_tracked: true,
    release_at: "2026-12-01T00:00:00Z",
    payout_hold_days: null,
  };
  assert.equal(isoDay(issueDeadline(noHoldOrder, "damaged", policy, 14)), "2027-01-09");

  // 7. Digital order: delivered_at = paidAt -> delivered_at + 30
  const digitalOrder: IssueOrder = {
    ...baseOrder,
    delivered_at: "2026-12-01T00:00:00Z",
    release_at: "2026-12-08T00:00:00Z",
    payout_hold_days: 7,
  };
  assert.equal(isoDay(issueDeadline(digitalOrder, "damaged", policy, 14)), "2026-12-31");

  // 8. Store order: ignores release_at -> fulfilled_at + delivery_allowance_days (Dec 10 -> Jan 9)
  const storeOrder: IssueOrder = {
    ...baseOrder,
    is_stall_order: false,
    fulfilled_at: shipped,
    shipping_tracked: true,
    release_at: "2026-12-13T00:00:00Z",
    payout_hold_days: null,
  };
  assert.equal(isoDay(issueDeadline(storeOrder, "damaged", policy, 14)), "2027-01-09");

  // 9. canReportProblem passes payout_hold_days through (Dec 3 + 3 + 30 = Jan 5; on Jan 3 old +2 order is STILL open!)
  const jan3 = Date.parse("2027-01-03T12:00:00Z");
  assert.equal(
    canReportProblem(
      {
        ...oldTracked,
        currency: "GBP",
        products: [{ name: "Ceramic Mug" }],
        payment_status: "paid",
        fulfillment_status: "shipped",
        payout_status: "released",
        problem_reported_at: null,
        withdrawal_status: null,
        status: "paid",
      },
      policy,
      jan3
    ),
    true,
    "existing +2 tracked order must still allow reporting a problem on Jan 3"
  );
  // New tracked order with payout_hold_days=7 closes on Jan 5, NOT Jan 10 (would be Jan 10 if 2 were subtracted)
  const jan7 = Date.parse("2027-01-07T12:00:00Z");
  assert.equal(
    canReportProblem(
      {
        ...newTracked,
        currency: "GBP",
        products: [{ name: "Ceramic Mug" }],
        payment_status: "paid",
        fulfillment_status: "shipped",
        payout_status: "released",
        problem_reported_at: null,
        withdrawal_status: null,
        status: "paid",
      },
      policy,
      jan7
    ),
    false,
    "new +7 tracked order must pass payout_hold_days=7 so Jan 7 is past its Jan 5 deadline"
  );
});

test("ship route writes release_at and payout_hold_days together for tracked and untracked, and skips both for no-hold", async () => {
  // Tracked (2-3 working days -> 3 + 7 = 10 days)
  seed(STALL_ID, { shipping_tracked: true, shipping_service_name: "Royal Mail — Tracked 48" });
  const tBefore = Date.now();
  const res1 = await sellerAction(
    new NextRequest("http://localhost/api/dashboard/stores/x/stall-orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: ORDER_ID, action: "ship", trackingNumber: "RM123456GB", carrier: "Royal Mail" }),
    }),
    { params: Promise.resolve({ id: STALL_ID }) }
  );
  assert.ok(res1); assert.equal(res1.status, 200, await res1.clone().text());
  const shipPatch1 = updateHistory.find((u) => u.table === "orders" && u.patch.fulfillment_status === "shipped")?.patch;
  assert.ok(shipPatch1?.release_at, "tracked ship must write release_at");
  assert.equal(shipPatch1?.payout_hold_days, 7, "tracked ship must write payout_hold_days=7 in same update");
  assert.equal(shipPatch1.release_at, new Date(addWorkingDaysUtc(new Date(shipPatch1.fulfilled_at), 3).getTime() + 7 * DAY).toISOString());
  assert.ok(Date.parse(shipPatch1.fulfilled_at) >= tBefore - 5000);

  // Untracked long service (8-10 working days -> 10 + 7 = 17 days)
  seed(STALL_ID, { shipping_tracked: false, shipping_service_name: "Slow Post — Economy" });
  const res2 = await sellerAction(
    new NextRequest("http://localhost/api/dashboard/stores/x/stall-orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: ORDER_ID, action: "ship" }),
    }),
    { params: Promise.resolve({ id: STALL_ID }) }
  );
  assert.ok(res2); assert.equal(res2.status, 200);
  const shipPatch2 = updateHistory.find((u) => u.table === "orders" && u.patch.fulfillment_status === "shipped")?.patch;
  assert.equal(shipPatch2?.payout_hold_days, 7);
  assert.equal(shipPatch2!.release_at, new Date(addWorkingDaysUtc(new Date(shipPatch2!.fulfilled_at), 10).getTime() + 7 * DAY).toISOString());

  // No-hold stall: release_at untouched, payout_hold_days not set
  const paidAt = "2026-12-20T10:00:00.000Z";
  seed(LAFAMOUS, { payout_status: "released", release_at: paidAt, shipping_tracked: true });
  const res3 = await sellerAction(
    new NextRequest("http://localhost/api/dashboard/stores/x/stall-orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: ORDER_ID, action: "ship", trackingNumber: "RM999GB", carrier: "Royal Mail" }),
    }),
    { params: Promise.resolve({ id: LAFAMOUS }) }
  );
  assert.ok(res3); assert.equal(res3.status, 200);
  assert.equal(db.orders[0].release_at, paidAt);
  assert.equal(db.orders[0].payout_hold_days, null);
});

test("digital checkout webhook sets release_at = paidAt + 7 days and payout_hold_days = 7; no-hold pays immediately", async () => {
  seed(STALL_ID, { status: "pending", payment_status: "pending", payout_status: "pending", products: [{ product_id: ITEM_ID, name: "Zine PDF", quantity: 1, price: 10, digital: true }] });
  await handleStallCheckoutCompleted(supabase, {
    id: "cs_dig_1",
    payment_status: "paid",
    payment_intent: "pi_dig_1",
    amount_total: 1100,
    total_details: { amount_tax: 0 },
    customer_details: { email: "buyer@example.test", name: "Buyer", address: { country: "GB" } },
    metadata: { is_stall_order: "true", order_id: ORDER_ID, store_id: STALL_ID, is_digital_only: "true", buyer_country: "GB" },
  } as any);
  assert.equal(db.orders[0].payout_status, "held");
  assert.equal(db.orders[0].payout_hold_days, 7);
  assert.equal(Date.parse(db.orders[0].release_at) - Date.parse(db.orders[0].delivered_at), 7 * DAY);
  assert.equal(transfers.length, 0);

  seed(LAFAMOUS, { status: "pending", payment_status: "pending", payout_status: "pending", products: [{ product_id: ITEM_ID, name: "Zine PDF", quantity: 1, price: 10, digital: true }] });
  await handleStallCheckoutCompleted(supabase, {
    id: "cs_dig_2",
    payment_status: "paid",
    payment_intent: "pi_dig_2",
    amount_total: 1100,
    total_details: { amount_tax: 0 },
    customer_details: { email: "buyer@example.test", name: "Buyer", address: { country: "GB" } },
    metadata: { is_stall_order: "true", order_id: ORDER_ID, store_id: LAFAMOUS, is_digital_only: "true", buyer_country: "GB" },
  } as any);
  assert.equal(db.orders[0].payout_status, "released");
  assert.equal(db.orders[0].payout_hold_days, null);
  assert.equal(transfers.length, 1);
});

test("buyer confirming early releases payout before the 7-day release_at", async () => {
  const futureRelease = new Date(Date.now() + 6 * DAY).toISOString();
  seed(STALL_ID, {
    fulfillment_status: "shipped",
    fulfilled_at: new Date(Date.now() - 2 * DAY).toISOString(),
    release_at: futureRelease,
    payout_hold_days: 7,
  }, { early_payout_policy: "always" });
  const res = await buyerAction(
    new NextRequest(`http://localhost/api/stalls/orders/${ORDER_ID}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-order-token": RAW_TOKEN },
      body: JSON.stringify({ action: "confirm", token: RAW_TOKEN }),
    }),
    { params: Promise.resolve({ orderId: ORDER_ID }) }
  );
  assert.ok(res); assert.equal(res.status, 200);
  assert.equal(db.orders[0].payout_status, "released");
  assert.equal(transfers.length, 1);
});

test("daily payout job: holds just before release_at, releases just after, respects old +2 release_at, and stops on open issue, dispute, or frozen stall", async () => {
  const now = Date.now();
  const runCron = () =>
    dailyPayoutJob(
      new NextRequest("http://localhost/api/cron/stall-payouts", {
        headers: { authorization: "Bearer test-cron-secret" },
      })
    );

  // Just BEFORE release_at (1 minute in future): stays held
  seed(STALL_ID, { fulfillment_status: "shipped", release_at: new Date(now + 60_000).toISOString(), payout_hold_days: 7 });
  await runCron();
  assert.equal(db.orders[0].payout_status, "held");
  assert.equal(transfers.length, 0);

  // Just AFTER release_at (1 minute in past): released
  seed(STALL_ID, { fulfillment_status: "shipped", release_at: new Date(now - 60_000).toISOString(), payout_hold_days: 7 });
  await runCron();
  assert.equal(db.orders[0].payout_status, "released");
  assert.equal(transfers.length, 1);

  // Existing +2 order (payout_hold_days = null) past its original release_at: released without rewriting release_at
  const oldRelease = new Date(now - 60_000).toISOString();
  seed(STALL_ID, { fulfillment_status: "shipped", release_at: oldRelease, payout_hold_days: null });
  await runCron();
  assert.equal(db.orders[0].release_at, oldRelease);
  assert.equal(db.orders[0].payout_status, "released");
  assert.equal(transfers.length, 1);

  // Open issue stops release
  seed(STALL_ID, {
    fulfillment_status: "shipped",
    release_at: new Date(now - DAY).toISOString(),
    payout_hold_days: 7,
    problem_reported_at: new Date(now - 2 * DAY).toISOString(),
  });
  await runCron();
  assert.equal(db.orders[0].payout_status, "held");
  assert.equal(transfers.length, 0);

  // Dispute stops release
  seed(STALL_ID, {
    fulfillment_status: "shipped",
    release_at: new Date(now - DAY).toISOString(),
    payout_hold_days: 7,
    payout_status: "disputed",
  });
  await runCron();
  assert.equal(db.orders[0].payout_status, "disputed");
  assert.equal(transfers.length, 0);

  // Frozen stall stops release
  seed(
    STALL_ID,
    { fulfillment_status: "shipped", release_at: new Date(now - DAY).toISOString(), payout_hold_days: 7 },
    { payouts_frozen: true }
  );
  await runCron();
  assert.equal(db.orders[0].payout_status, "held");
  assert.equal(transfers.length, 0);
});

test("working-day delivery counting: Mon/Fri/Sat/Sun x 1/5/9/30 working days, fallbacks, time-of-day, month/year end, and issueDeadline never shorter", () => {
  // Exact UTC time-of-day preserved across every calculation
  const tod = "T15:42:19.123Z";
  const mon = new Date("2026-12-21" + tod); // Monday
  const fri = new Date("2026-12-25" + tod); // Friday
  const sat = new Date("2026-12-26" + tod); // Saturday
  const sun = new Date("2026-12-27" + tod); // Sunday

  // Mon + 1/5/9/30 working days
  assert.equal(addWorkingDaysUtc(mon, 1).toISOString(), "2026-12-22" + tod);
  assert.equal(addWorkingDaysUtc(mon, 5).toISOString(), "2026-12-28" + tod);
  assert.equal(addWorkingDaysUtc(mon, 9).toISOString(), "2027-01-01" + tod);
  assert.equal(addWorkingDaysUtc(mon, 30).toISOString(), "2027-02-01" + tod);

  // Fri + 1/5/9/30 working days
  assert.equal(addWorkingDaysUtc(fri, 1).toISOString(), "2026-12-28" + tod);
  assert.equal(addWorkingDaysUtc(fri, 5).toISOString(), "2027-01-01" + tod);
  assert.equal(addWorkingDaysUtc(fri, 9).toISOString(), "2027-01-07" + tod);
  assert.equal(addWorkingDaysUtc(fri, 30).toISOString(), "2027-02-05" + tod);

  // Sat + 1/5/9/30 working days (posting day skipped; first working day is Mon)
  assert.equal(addWorkingDaysUtc(sat, 1).toISOString(), "2026-12-28" + tod);
  assert.equal(addWorkingDaysUtc(sat, 5).toISOString(), "2027-01-01" + tod);
  assert.equal(addWorkingDaysUtc(sat, 9).toISOString(), "2027-01-07" + tod);
  assert.equal(addWorkingDaysUtc(sat, 30).toISOString(), "2027-02-05" + tod);

  // Sun + 1/5/9/30 working days (posting day skipped; first working day is Mon)
  assert.equal(addWorkingDaysUtc(sun, 1).toISOString(), "2026-12-28" + tod);
  assert.equal(addWorkingDaysUtc(sun, 5).toISOString(), "2027-01-01" + tod);
  assert.equal(addWorkingDaysUtc(sun, 9).toISOString(), "2027-01-07" + tod);
  assert.equal(addWorkingDaysUtc(sun, 30).toISOString(), "2027-02-05" + tod);

  // Month end (Fri Jan 29, 2027 + 1 = Mon Feb 1, 2027) and year end (Thu Dec 31, 2026 + 1 = Fri Jan 1, 2027)
  assert.equal(addWorkingDaysUtc(new Date("2027-01-29" + tod), 1).toISOString(), "2027-02-01" + tod);
  assert.equal(addWorkingDaysUtc(new Date("2026-12-31" + tod), 1).toISOString(), "2027-01-01" + tod);

  // Express (2 working days) & Standard (5 working days) fallbacks on Friday dispatch + 7 calendar hold days
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: true, shippedAt: fri, speed: "Express" })?.toISOString(),
    "2027-01-05" + tod // Fri Dec 25 + 2 wd = Tue Dec 29 + 7 cal = Tue Jan 5
  );
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: false, shippedAt: fri, speed: "Standard" })?.toISOString(),
    "2027-01-08" + tod // Fri Dec 25 + 5 wd = Fri Jan 1 + 7 cal = Fri Jan 8
  );

  // Cap at 30 working days (50 -> 30 working days + 7 cal = 49 cal days max from Fri/Sat/Sun)
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: false, tracked: true, shippedAt: mon, expectedMaxDeliveryDays: 50 })?.toISOString(),
    "2027-02-08" + tod // Mon Dec 21 + 30 wd = Mon Feb 1 + 7 cal = Mon Feb 8 (49 cal days)
  );

  // Digital stays calendar days (Fri + 7 cal = Fri Jan 1)
  assert.equal(
    computeStallReleaseAt({ isDigitalOnly: true, tracked: false, paidAt: fri })?.toISOString(),
    "2027-01-01" + tod
  );

  // issueDeadline never gets shorter with working-day release_at (tracked or untracked)
  for (const tracked of [true, false]) {
    for (const wd of [1, 3, 5, 9]) {
      const calRelease = new Date(fri.getTime() + (wd + 7) * DAY).toISOString();
      const wdRelease = computeStallReleaseAt({ isDigitalOnly: false, tracked, shippedAt: fri, expectedMaxDeliveryDays: wd })!.toISOString();
      const calDl = issueDeadline({ ...baseOrder, fulfilled_at: fri.toISOString(), shipping_tracked: tracked, release_at: calRelease, payout_hold_days: 7 }, "damaged", policy, 14)!;
      const wdDl = issueDeadline({ ...baseOrder, fulfilled_at: fri.toISOString(), shipping_tracked: tracked, release_at: wdRelease, payout_hold_days: 7 }, "damaged", policy, 14)!;
      assert.ok(wdDl.getTime() >= calDl.getTime(), `working-day deadline (${wdDl.toISOString()}) must be >= calendar deadline (${calDl.toISOString()}) for tracked=${tracked} wd=${wd}`);
    }
  }
});

test("parseMaxDeliveryDays handles weeks, months, mixed ranges, uppercase, no-space, en-dash, and matches every built-in carrier label", async () => {
  assert.equal(parseMaxDeliveryDays("1-2 weeks"), 10);
  assert.equal(parseMaxDeliveryDays("1–2 weeks"), 10);
  assert.equal(parseMaxDeliveryDays("1 WEEK"), 5);
  assert.equal(parseMaxDeliveryDays("1 week"), 5);
  assert.equal(parseMaxDeliveryDays("2wks"), 10);
  assert.equal(parseMaxDeliveryDays("8 weeks"), 30);
  assert.equal(parseMaxDeliveryDays("5 days to 2 weeks"), 10);
  assert.equal(parseMaxDeliveryDays("2+ weeks"), 10);
  assert.equal(parseMaxDeliveryDays("2-week delivery"), 10);
  assert.equal(parseMaxDeliveryDays("1-2 working weeks"), 10);
  assert.equal(parseMaxDeliveryDays("1-2 business weeks"), 10);
  assert.equal(parseMaxDeliveryDays("1\u20132+ weeks"), 10);
  assert.equal(parseMaxDeliveryDays("1 month"), 30);
  assert.equal(parseMaxDeliveryDays("2 mths"), 30);
  assert.equal(parseMaxDeliveryDays("1 mo"), 30);
  // Non-empty unreadable text -> 10 working days (Express and Standard)
  assert.equal(parseMaxDeliveryDays("ask me", "Express"), 10);
  assert.equal(parseMaxDeliveryDays("ask me", "Standard"), 10);
  assert.equal(parseMaxDeliveryDays("no numbers", "Express"), 10);
  assert.equal(parseMaxDeliveryDays("no numbers", "Standard"), 10);
  // Empty / whitespace / null -> Express 2, Standard 5
  assert.equal(parseMaxDeliveryDays("", "Express"), 2);
  assert.equal(parseMaxDeliveryDays("   ", "Standard"), 5);
  // Number words, fortnights, case-insensitivity, and traps
  assert.equal(parseMaxDeliveryDays("two weeks"), 10);
  assert.equal(parseMaxDeliveryDays("Two Weeks"), 10);
  assert.equal(parseMaxDeliveryDays("TWO WEEKS"), 10);
  assert.equal(parseMaxDeliveryDays("a fortnight"), 10);
  assert.equal(parseMaxDeliveryDays("two fortnights"), 20);
  assert.equal(parseMaxDeliveryDays("a week"), 5);
  assert.equal(parseMaxDeliveryDays("one to two weeks"), 10);
  assert.equal(parseMaxDeliveryDays("a week or two"), 10);
  assert.equal(parseMaxDeliveryDays("a week, maybe two"), 10);
  assert.equal(parseMaxDeliveryDays("a week or maybe two"), 10);
  assert.equal(parseMaxDeliveryDays("a week, maybe 2"), 10);
  assert.equal(parseMaxDeliveryDays("a day or two"), 2);
  assert.equal(parseMaxDeliveryDays("a day, maybe two"), 2);
  assert.equal(parseMaxDeliveryDays("a day, maybe 2"), 2);
  // Mixed units must not be multiplied by day/week "maybe/or/up to" idioms
  assert.equal(parseMaxDeliveryDays("a week or 10 days"), 10);
  assert.equal(parseMaxDeliveryDays("a week, maybe 10 days"), 10);
  assert.equal(parseMaxDeliveryDays("1 week, up to 10 days"), 10);
  assert.equal(parseMaxDeliveryDays("a week or 3 days"), 5);
  assert.equal(parseMaxDeliveryDays("1 day or 24 hours"), 1);
  assert.equal(parseMaxDeliveryDays("1 day, up to 48 hours"), 2);
  assert.equal(parseMaxDeliveryDays("2 weeks or 20 days"), 20);
  assert.equal(parseMaxDeliveryDays("5-7"), 7);
  // Order cut-off wording suggests posting time; unified rule fails closed to 10 when no delivery word is present
  assert.equal(parseMaxDeliveryDays("Orders before 2pm, 1-2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Order by 1pm, 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Orders by 2pm, 1-2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Posted by 1pm, 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatched by 5pm, 2 days"), 10);
  // Delivery deadline "by <clock time>" stays neutral
  assert.equal(parseMaxDeliveryDays("1 working day (by 1pm)"), 1);
  assert.equal(parseMaxDeliveryDays("Next day delivery by 1pm"), 1);
  assert.equal(parseMaxDeliveryDays("Delivery in 1 day by 10:30am"), 1);
  // Hours as days (including "/" ranges) and carrier 24/48 service names
  assert.equal(parseMaxDeliveryDays("24 hours"), 1);
  assert.equal(parseMaxDeliveryDays("24h"), 1);
  assert.equal(parseMaxDeliveryDays("48 hours"), 2);
  assert.equal(parseMaxDeliveryDays("24-48 hours"), 2);
  assert.equal(parseMaxDeliveryDays("24/48 hours"), 2);
  assert.equal(parseMaxDeliveryDays("24–48 hrs"), 2);
  assert.equal(parseMaxDeliveryDays("72 hours"), 3);
  assert.equal(parseMaxDeliveryDays("12 hours"), 1);
  assert.equal(parseMaxDeliveryDays("36 hours"), 2);
  assert.equal(parseMaxDeliveryDays("Tracked 24"), 10);
  assert.equal(parseMaxDeliveryDays("Tracked 48"), 10);
  assert.equal(parseMaxDeliveryDays("Tracked 24/48"), 10);
  assert.equal(parseMaxDeliveryDays("Tracked 24 or 48"), 10);
  assert.equal(parseMaxDeliveryDays("Tracked 24 (1-2 days)"), 2);
  assert.equal(parseMaxDeliveryDays("Royal Mail 48"), 10);
  assert.equal(parseMaxDeliveryDays("DPD 24"), 10);
  assert.equal(parseMaxDeliveryDays("Tracked 48, 2-3 days"), 3);
  assert.equal(parseMaxDeliveryDays("Royal Mail Tracked 48 (2-3 working days)"), 3);
  assert.equal(parseMaxDeliveryDays("Tracked 24, 1-2 days"), 2);
  assert.equal(parseMaxDeliveryDays("Express 24 hours"), 1);
  assert.equal(parseMaxDeliveryDays("Express 48"), 10);
  // Carrier-name strip spares explicit days/weeks/months (with any single describing word)
  assert.equal(parseMaxDeliveryDays("Tracked 24 working days"), 24);
  assert.equal(parseMaxDeliveryDays("Tracked 24 calendar days"), 24);
  assert.equal(parseMaxDeliveryDays("Express 24 business days"), 24);
  assert.equal(parseMaxDeliveryDays("Royal Mail 24 full days"), 24);
  assert.equal(parseMaxDeliveryDays("Tracked 48 days"), 30);
  assert.equal(parseMaxDeliveryDays("Tracked 48 weeks"), 30);
  // Posting/dispatch/handling/making/unknown hours do not count as delivery time (allowlist -> default 10)
  assert.equal(parseMaxDeliveryDays("Posted within 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("24h dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatched within 48 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Ships in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Sent within 24hrs"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatch 24-48 hours"), 10);
  assert.equal(parseMaxDeliveryDays("24 hour processing"), 10);
  assert.equal(parseMaxDeliveryDays("Ready to post in 48 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Leaves us in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("24 hours handling"), 10);
  assert.equal(parseMaxDeliveryDays("Made in 48 hours, then posted"), 10);
  assert.equal(parseMaxDeliveryDays("Orders go out within 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Out the door in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Collected by courier in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Printed in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Within 24 hours of payment"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery: dispatched within 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Handmade in 48 hours"), 10);
  // Nonsense or unusual verbs with hours always fail closed to 10
  assert.equal(parseMaxDeliveryDays("Baked in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Sorted in 48 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Engraved within 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Painted in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Wrapped in 48 hours"), 10);
  // Punctuated / bracketed posting & payment-received labels must fail closed to 10
  assert.equal(parseMaxDeliveryDays("Dispatch (24 hours)"), 10);
  assert.equal(parseMaxDeliveryDays("24 hours (dispatch)"), 10);
  assert.equal(parseMaxDeliveryDays("Posting, 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatched, 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("24 hours, then posted"), 10);
  assert.equal(parseMaxDeliveryDays("24 hours. Dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("Payment received, 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Once payment received 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Order received within 24 hours goes out next"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery company collects within 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Handed to delivery driver in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("24 hours then delivery"), 10);
  assert.equal(parseMaxDeliveryDays("Free delivery. Out in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery starts after 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatch time: 24 hours"), 10);
  // Delivery word near packing/posting/handling/negation must fail closed to 10
  assert.equal(parseMaxDeliveryDays("Free delivery - 24 hour dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("Free delivery: 24hr dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("Free delivery 24h dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("Tracked delivery 24hr dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery - 24 hours to pack"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery: 24 hours to dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery in 24 hours once made"), 10);
  assert.equal(parseMaxDeliveryDays("With you - 24 hours to make"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery – 48 hours handling time"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery / 24h dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("24 hours - delivery takes longer"), 10);
  assert.equal(parseMaxDeliveryDays("Not delivered in 24 hours"), 10);
  assert.equal(parseMaxDeliveryDays("24 hours delivery prep"), 10);
  assert.equal(parseMaxDeliveryDays("Delivered within 24 hours of dispatch"), 1);
  assert.equal(parseMaxDeliveryDays("Delivered 48 hours after posting"), 2);
  // Posting/handling times in days also fail closed to 10 under the unified rule
  assert.equal(parseMaxDeliveryDays("Posted within 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatched in 1-2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Posted next day"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatched same day"), 10);
  assert.equal(parseMaxDeliveryDays("Ships in 2 days"), 10);
  assert.equal(parseMaxDeliveryDays("1 day handling"), 10);
  assert.equal(parseMaxDeliveryDays("Posted in 1 working day"), 10);
  assert.equal(parseMaxDeliveryDays("2 days to make"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery: posted in 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Free delivery, posted in 2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Delivery. 1 day to pack"), 10);
  assert.equal(parseMaxDeliveryDays("Posted: 1-2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Posted same day"), 10);
  assert.equal(parseMaxDeliveryDays("Dispatched, 1 day"), 10);
  // Trusted delivery clauses keep their delivery time
  assert.equal(parseMaxDeliveryDays("3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("3 - 5 days"), 5);
  assert.equal(parseMaxDeliveryDays("Delivery 3 to 5 working days"), 5);
  assert.equal(parseMaxDeliveryDays("Delivery – 3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("Posted within 1 day, delivery 3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("2-3 working days via Royal Mail"), 3);
  // Common honest postage/delivery labels
  assert.equal(parseMaxDeliveryDays("Special Delivery, next day"), 1);
  assert.equal(parseMaxDeliveryDays("Next day delivery"), 1);
  assert.equal(parseMaxDeliveryDays("Royal Mail First Class 1-2 days"), 2);
  assert.equal(parseMaxDeliveryDays("Courier, 1-2 days"), 2);
  assert.equal(parseMaxDeliveryDays("Royal Mail 2nd Class 2-3 days"), 3);
  assert.equal(parseMaxDeliveryDays("Second class 2-3 days"), 3);
  assert.equal(parseMaxDeliveryDays("2nd class post, 2-3 days"), 3);
  assert.equal(parseMaxDeliveryDays("UK shipping 2-3 days"), 3);
  assert.equal(parseMaxDeliveryDays("Standard shipping 3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("Standard postage 3-5 working days"), 5);
  assert.equal(parseMaxDeliveryDays("Shipping: 3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("Delivery time: 3-5 working days"), 5);
  assert.equal(parseMaxDeliveryDays("Please allow 3-5 working days for delivery"), 5);
  assert.equal(parseMaxDeliveryDays("Allow up to 5 days for delivery"), 5);
  assert.equal(parseMaxDeliveryDays("Free delivery on all orders, 3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("UK Mainland 3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("3-5 working days Mon-Fri"), 5);
  // Caution cases that must still default to 10
  assert.equal(parseMaxDeliveryDays("Shipping in 2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Shipped in 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Standard shipping within 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Postage within 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Standard dispatch 1-2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Posted first class within 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("First class post out in 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Courier collects in 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("Processing time 1-2 days"), 10);
  assert.equal(parseMaxDeliveryDays("Ready for delivery in 1 day"), 10);
  assert.equal(parseMaxDeliveryDays("No next day delivery"), 10);
  assert.equal(parseMaxDeliveryDays("Sorry no next day delivery"), 10);
  assert.equal(parseMaxDeliveryDays("Next day delivery extra"), 10);
  assert.equal(parseMaxDeliveryDays("Next day delivery unavailable, posted second class"), 10);
  assert.equal(parseMaxDeliveryDays("Posted next day delivery"), 10);
  // Real delivery part is still read alongside posting hours
  assert.equal(parseMaxDeliveryDays("Posted within 24 hours, delivery 3-5 days"), 5);
  assert.equal(parseMaxDeliveryDays("Dispatched in 48h, arrives in 2 weeks"), 10);
  assert.equal(parseMaxDeliveryDays("Posted within 24 hours for next day delivery"), 1);
  // Pure bare duration / delivery-word / free-delivery hours remain delivery times
  assert.equal(parseMaxDeliveryDays("within 48 hours"), 2);
  assert.equal(parseMaxDeliveryDays("Evri 48 hours"), 2);
  assert.equal(parseMaxDeliveryDays("Delivery in 24 hours"), 1);
  assert.equal(parseMaxDeliveryDays("24 hour delivery"), 1);
  assert.equal(parseMaxDeliveryDays("Arrives within 24 hours"), 1);
  assert.equal(parseMaxDeliveryDays("Free delivery in 24 hours"), 1);
  assert.equal(parseMaxDeliveryDays("couple of weeks"), 10);
  assert.equal(parseMaxDeliveryDays("a couple weeks"), 10);
  assert.ok(parseMaxDeliveryDays("a few weeks") >= 10);
  assert.ok(parseMaxDeliveryDays("twenty-one days") >= 10);
  assert.ok(parseMaxDeliveryDays("twenty one days") >= 10);
  assert.equal(parseMaxDeliveryDays("next day"), 1);
  assert.equal(parseMaxDeliveryDays("next working day"), 1);
  assert.equal(parseMaxDeliveryDays("same day"), 1);
  assert.equal(parseMaxDeliveryDays("1st class"), 10);
  assert.equal(parseMaxDeliveryDays("2nd class"), 10);
  assert.equal(parseMaxDeliveryDays("2nd class, 2-3 days"), 3);
  assert.equal(parseMaxDeliveryDays("someone"), 10);
  assert.equal(parseMaxDeliveryDays("often"), 10);
  assert.equal(parseMaxDeliveryDays("weekend"), 10);
  assert.equal(parseMaxDeliveryDays("Posted next day, takes 5-7"), 7);
  assert.equal(parseMaxDeliveryDays("Sent within 1 day, usually 10-14"), 14);
  assert.equal(parseMaxDeliveryDays("fourteen days"), 14);
  assert.equal(parseMaxDeliveryDays("fifteen working days"), 15);
  assert.equal(parseMaxDeliveryDays("ten to fourteen days"), 14);
  assert.equal(parseMaxDeliveryDays("same day dispatch"), 10);
  assert.equal(parseMaxDeliveryDays("next day dispatch"), 10);
  assert.equal(parseMaxDeliveryDays(null, "Express"), 2);
  assert.equal(parseMaxDeliveryDays(null, "Standard"), 5);

  // Every built-in carrier label in shippingCarriers.json gives the exact same result as before
  const { getAllCarrierCountries } = await import("../lib/stalls/shipping");
  let checked = 0;
  for (const country of getAllCarrierCountries()) {
    for (const carrier of country.carriers) {
      for (const svc of carrier.services) {
        const legacy = Math.min(30, Math.max(...(svc.days.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0)));
        assert.equal(
          parseMaxDeliveryDays(svc.days, svc.speed),
          legacy,
          `carrier label mismatch for ${country.countryCode} ${carrier.name} ${svc.name} (${svc.days})`
        );
        checked++;
      }
    }
  }
  assert.ok(checked > 100, `expected >100 built-in carrier services, checked ${checked}`);
});
