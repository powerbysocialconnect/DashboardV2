import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

const mockResult = {
  approvalsExpired: 1,
  refundsRetried: 1,
  refundsSucceeded: 1,
  expiryEmailsSent: 1,
};

let sweepCalls = 0;
let lastSweepBudgetMs: number | undefined;
let callOrder: string[] = [];
let mockAdminImpl: () => unknown;
let mockStripeRetrieve: (id: string) => Promise<unknown>;
let mockStripeUpdate: (id: string, params: Record<string, unknown>) => Promise<unknown>;

function makeEmptyAdmin() {
  return {
    from() {
      const chain: Record<string, unknown> = {
        select: () => chain,
        not: () => chain,
        neq: () => chain,
        eq: () => chain,
        limit: () => Promise.resolve({ data: [], error: null }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
      };
      return chain;
    },
    rpc: () => Promise.resolve({ data: null, error: null }),
  };
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => mockAdminImpl(),
  },
});

mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      subscriptions: {
        retrieve: (id: string) => mockStripeRetrieve(id),
        update: (id: string, params: Record<string, unknown>) => mockStripeUpdate(id, params),
        cancel: async () => ({}),
      },
      checkout: {
        sessions: {
          expire: async () => ({}),
        },
      },
      refunds: { create: async () => ({}) },
      invoices: { retrieve: async () => ({}) },
    },
  },
});

mock.module("@/lib/bookings/payments", {
  namedExports: {
    sweepPendingBookingWork: async (_admin: unknown, deps?: { sweepBudgetMs?: number }) => {
      callOrder.push("bookings");
      sweepCalls += 1;
      lastSweepBudgetMs = deps?.sweepBudgetMs;
      return mockResult;
    },
  },
});

const { GET } = await import("../app/api/cron/bookings/route");

const originalCronSecret = process.env.CRON_SECRET;

beforeEach(() => {
  sweepCalls = 0;
  lastSweepBudgetMs = undefined;
  callOrder = [];
  mockAdminImpl = makeEmptyAdmin;
  mockStripeRetrieve = async () => {
    throw new Error("unexpected stripe retrieve");
  };
  mockStripeUpdate = async () => {
    throw new Error("unexpected stripe update");
  };
  process.env.CRON_SECRET = "test-cron-secret-value";
});

afterEach(() => {
  if (originalCronSecret === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = originalCronSecret;
  }
});

function makeReq(authHeader?: string): NextRequest {
  const headers = new Headers();
  if (authHeader !== undefined) {
    headers.set("authorization", authHeader);
  }
  return new NextRequest("http://localhost:3000/api/cron/bookings", {
    method: "GET",
    headers,
  });
}

test("GET /api/cron/bookings returns 200 and runs sweeper with valid Bearer secret", async () => {
  const res = await GET(makeReq("Bearer test-cron-secret-value"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, {
    ok: true,
    bookingsAddons: { stopped: 0, resumed: 0, failed: 0 },
    ...mockResult,
  });
  assert.equal(sweepCalls, 1);
});

test("GET /api/cron/bookings sets cancel_at_period_end on a lapsed website plan before running booking sweep", async () => {
  const storeRow = {
    id: "store-lapsed-1",
    owner_id: "owner-1",
    lane: "website",
    current_plan_name: "pro-site",
    branding: null,
    public_status: "active",
    billing_status: "canceled",
    bookings_addon_active: true,
    bookings_addon_status: "active",
    bookings_addon_subscription_id: "sub_addon_lapsed_1",
    bookings_addon_customer_id: "cus_addon_1",
    bookings_addon_price_id: "price_monthly",
    bookings_addon_interval: "monthly",
    bookings_addon_period_end: new Date(Date.now() + 7 * 864e5).toISOString(),
    bookings_addon_cancel_at_period_end: false,
    bookings_addon_checkout_session_id: null,
    bookings_addon_admin_grant: false,
  };

  const stripeUpdates: Array<{ id: string; params: Record<string, unknown> }> = [];
  const rpcCalls: string[] = [];

  mockAdminImpl = () => ({
    from() {
      const chain: Record<string, unknown> = {
        select: () => chain,
        not: () => chain,
        neq: () => chain,
        eq: () => chain,
        limit: () => {
          callOrder.push("addon");
          return Promise.resolve({ data: [storeRow], error: null });
        },
        maybeSingle: () => Promise.resolve({ data: storeRow, error: null }),
      };
      return chain;
    },
    rpc: (fn: string) => {
      rpcCalls.push(fn);
      return Promise.resolve({ data: [{ outcome: "updated" }], error: null });
    },
  });

  const periodEndSec = Math.floor((Date.now() + 7 * 864e5) / 1000);
  mockStripeRetrieve = async (id: string) => ({
    id,
    status: "active",
    cancel_at_period_end: false,
    current_period_end: periodEndSec,
    customer: "cus_addon_1",
    metadata: { pixeo_addon: "bookings", bookings_store_id: storeRow.id },
    items: { data: [{ price: { id: "price_monthly", recurring: { interval: "month" } } }] },
  });
  mockStripeUpdate = async (id: string, params: Record<string, unknown>) => {
    stripeUpdates.push({ id, params });
    return {
      id,
      status: "active",
      cancel_at_period_end: true,
      current_period_end: periodEndSec,
      customer: "cus_addon_1",
      metadata: { pixeo_addon: "bookings", bookings_store_id: storeRow.id, ...(params.metadata as Record<string, string>) },
      items: { data: [{ price: { id: "price_monthly", recurring: { interval: "month" } } }] },
    };
  };

  const res = await GET(makeReq("Bearer test-cron-secret-value"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.bookingsAddons, { stopped: 1, resumed: 0, failed: 0 });
  assert.equal(stripeUpdates.length, 1);
  assert.equal(stripeUpdates[0].id, "sub_addon_lapsed_1");
  assert.equal(stripeUpdates[0].params.cancel_at_period_end, true);
  assert.ok(rpcCalls.includes("sync_bookings_addon"));
  assert.deepEqual(callOrder, ["addon", "bookings"]);
  assert.equal(sweepCalls, 1);
});

test("GET /api/cron/bookings continues to booking refunds if sweepBookingsAddons throws", async () => {
  mockAdminImpl = () => ({
    from() {
      throw new Error("simulated addon sweep crash");
    },
  });

  const res = await GET(makeReq("Bearer test-cron-secret-value"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, {
    ok: true,
    bookingsAddons: { error: "sweep_failed" },
    ...mockResult,
  });
  assert.equal(sweepCalls, 1);
});

test("GET /api/cron/bookings returns 401 when Authorization header is missing", async () => {
  const res = await GET(makeReq());
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.deepEqual(body, { error: "Unauthorized" });
  assert.equal(sweepCalls, 0);
});

test("GET /api/cron/bookings returns 401 when secret is wrong", async () => {
  const res = await GET(makeReq("Bearer wrong-secret"));
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.deepEqual(body, { error: "Unauthorized" });
  assert.equal(sweepCalls, 0);
});

test("GET /api/cron/bookings returns 401 when CRON_SECRET is unset", async () => {
  delete process.env.CRON_SECRET;
  const res = await GET(makeReq("Bearer test-cron-secret-value"));
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.deepEqual(body, { error: "Unauthorized" });
  assert.equal(sweepCalls, 0);
});

test("vercel.json schedules /api/cron/bookings once a day without clashing with existing crons", () => {
  const vercelPath = path.join(process.cwd(), "vercel.json");
  const config = JSON.parse(fs.readFileSync(vercelPath, "utf8")) as {
    crons?: Array<{ path: string; schedule: string }>;
  };
  const crons = config.crons ?? [];
  const bookingsCrons = crons.filter((c) => c.path === "/api/cron/bookings");
  assert.equal(bookingsCrons.length, 1, "expected exactly one /api/cron/bookings cron entry");

  const schedule = bookingsCrons[0].schedule;
  const parts = schedule.trim().split(/\s+/);
  assert.equal(parts.length, 5, "expected standard 5-field cron expression");
  assert.deepEqual(parts.slice(2), ["*", "*", "*"], "expected a once-a-day schedule");

  const otherSchedules = new Set(
    crons.filter((c) => c.path !== "/api/cron/bookings").map((c) => c.schedule)
  );
  assert.equal(otherSchedules.has(schedule), false, "schedule must not clash with existing crons");
});


test("GET /api/cron/bookings enforces shared deadline so slow Stripe in addon sweep cannot starve booking sweep", async () => {
  const stores = Array.from({ length: 5 }, (_, i) => ({
    id: `store-slow-${i}`,
    owner_id: `owner-${i}`,
    lane: "website",
    current_plan_name: "pro-site",
    branding: null,
    public_status: "active",
    billing_status: "canceled",
    bookings_addon_active: true,
    bookings_addon_status: "active",
    bookings_addon_subscription_id: `sub_slow_${i}`,
    bookings_addon_customer_id: `cus_slow_${i}`,
    bookings_addon_price_id: "price_monthly",
    bookings_addon_interval: "monthly",
    bookings_addon_period_end: new Date(Date.now() + 7 * 864e5).toISOString(),
    bookings_addon_cancel_at_period_end: false,
    bookings_addon_checkout_session_id: null,
    bookings_addon_admin_grant: false,
  }));

  const storeById = new Map(stores.map((s) => [s.id, s]));
  mockAdminImpl = () => ({
    from() {
      let eqId: string | null = null;
      const chain: Record<string, unknown> = {
        select: () => chain,
        not: () => chain,
        neq: () => chain,
        eq: (col: string, val: string) => {
          if (col === "id") eqId = val;
          return chain;
        },
        limit: () => {
          callOrder.push("addon");
          return Promise.resolve({ data: stores, error: null });
        },
        maybeSingle: () => Promise.resolve({ data: eqId ? storeById.get(eqId) ?? null : null, error: null }),
      };
      return chain;
    },
    rpc: () => Promise.resolve({ data: [{ outcome: "updated" }], error: null }),
  });

  const realNow = Date.now;
  let fakeNow = 1_750_000_000_000;
  Date.now = () => fakeNow;

  let stripeCalls = 0;
  const periodEndSec = Math.floor((fakeNow + 7 * 864e5) / 1000);
  mockStripeRetrieve = async (id: string) => {
    stripeCalls += 1;
    // Simulate a slow 8-second Stripe call per store
    fakeNow += 8_000;
    const idx = id.split("_").pop();
    return {
      id,
      status: "active",
      cancel_at_period_end: false,
      current_period_end: periodEndSec,
      customer: `cus_slow_${idx}`,
      metadata: { pixeo_addon: "bookings", bookings_store_id: `store-slow-${idx}` },
      items: { data: [{ price: { id: "price_monthly", recurring: { interval: "month" } } }] },
    };
  };
  mockStripeUpdate = async (id: string, params: Record<string, unknown>) => {
    const idx = id.split("_").pop();
    return {
      id,
      status: "active",
      cancel_at_period_end: true,
      current_period_end: periodEndSec,
      customer: `cus_slow_${idx}`,
      metadata: { pixeo_addon: "bookings", bookings_store_id: `store-slow-${idx}`, ...(params.metadata as Record<string, string>) },
      items: { data: [{ price: { id: "price_monthly", recurring: { interval: "month" } } }] },
    };
  };

  try {
    const res = await GET(makeReq("Bearer test-cron-secret-value"));
    assert.equal(res.status, 200);
    const body = await res.json();
    // Store 1 took 8s (<15s) and stopped; store 2's 8s retrieve crossed the 15s cap (16s), so it
    // aborted before starting a late Stripe update (stopped: 1, failed: 1, timedOut: true).
    assert.equal(stripeCalls, 2);
    assert.deepEqual(body.bookingsAddons, { stopped: 1, resumed: 0, failed: 1, timedOut: true });
    // Booking sweep still ran with the remaining shared budget (45s - 16s = 29s)
    assert.equal(sweepCalls, 1);
    assert.equal(lastSweepBudgetMs, 29_000);
    assert.deepEqual(callOrder, ["addon", "bookings"]);
  } finally {
    Date.now = realNow;
  }
});


test("sweepBookingsAddons per-store timeout prevents a hung Stripe call from consuming the whole cron budget", async () => {
  const { sweepBookingsAddons } = await import("../lib/billing/bookingsAddon");
  const storeRow = {
    id: "store-hung-1",
    owner_id: "owner-hung-1",
    lane: "website",
    current_plan_name: "pro-site",
    branding: null,
    public_status: "active",
    billing_status: "canceled",
    bookings_addon_active: true,
    bookings_addon_status: "active",
    bookings_addon_subscription_id: "sub_hung_1",
    bookings_addon_customer_id: "cus_hung_1",
    bookings_addon_price_id: "price_monthly",
    bookings_addon_interval: "monthly",
    bookings_addon_period_end: new Date(Date.now() + 7 * 864e5).toISOString(),
    bookings_addon_cancel_at_period_end: false,
    bookings_addon_checkout_session_id: null,
    bookings_addon_admin_grant: false,
  };
  const db: any = {
    from() {
      const chain: any = {
        select: () => chain,
        not: () => chain,
        neq: () => chain,
        eq: () => chain,
        limit: async () => ({ data: [storeRow], error: null }),
        maybeSingle: async () => ({ data: storeRow, error: null }),
      };
      return chain;
    },
    rpc: async () => ({ data: [{ outcome: "updated" }], error: null }),
  };
  const hungStripe: any = {
    subscriptions: {
      retrieve: () => new Promise(() => {}), // hangs forever
      update: () => new Promise(() => {}),
      cancel: () => new Promise(() => {}),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };
  const started = Date.now();
  const res = await sweepBookingsAddons(db, hungStripe, {
    deadlineMs: started + 80,
    perStoreTimeoutMs: 40,
  });
  const elapsed = Date.now() - started;
  assert.equal(res.timedOut, true);
  assert.equal(res.failed, 1);
  assert.ok(elapsed < 1000, `expected fast timeout, took ${elapsed}ms`);
});
