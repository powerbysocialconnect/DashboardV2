import assert from "node:assert/strict";
import test from "node:test";
import { sweepBookingsAddons, type AddonStoreRow } from "@/lib/billing/bookingsAddon";

const SITE = "11111111-1111-4111-8111-111111111111";
const OWNER = "22222222-2222-4222-8222-222222222222";
const CLOSED_MARK = "bookings_closed_site";

function makeStore(overrides: Partial<AddonStoreRow> = {}): AddonStoreRow {
  return {
    id: SITE,
    owner_id: OWNER,
    lane: "website",
    current_plan_name: "pro-site",
    branding: null,
    public_status: "active",
    billing_status: "active",
    bookings_addon_active: true,
    bookings_addon_status: "active",
    bookings_addon_subscription_id: "sub_1",
    bookings_addon_interval: "monthly",
    bookings_addon_period_end: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    bookings_addon_cancel_at_period_end: false,
    bookings_addon_checkout_session_id: null,
    bookings_addon_admin_grant: false,
    ...overrides,
  };
}

function makeFakeDb(initial: AddonStoreRow) {
  let state: AddonStoreRow = { ...initial };
  const rpcWrites: Array<Record<string, unknown>> = [];

  const db: any = {
    from() {
      const chain: any = {
        select: () => chain,
        not: () => chain,
        neq: () => chain,
        eq: () => chain,
        limit: async () => ({ data: [{ ...state }], error: null }),
        maybeSingle: async () => ({ data: { ...state }, error: null }),
      };
      return chain;
    },
    rpc: async (fn: string, params: Record<string, unknown>) => {
      rpcWrites.push({ fn, ...params });
      if (fn === "sync_bookings_addon") {
        state = {
          ...state,
          bookings_addon_subscription_id: (params.p_subscription_id as string) ?? state.bookings_addon_subscription_id,
          bookings_addon_status: (params.p_status as string) ?? state.bookings_addon_status,
          bookings_addon_active: params.p_status === "active" || params.p_status === "trialing",
          bookings_addon_cancel_at_period_end: Boolean(params.p_cancel_at_period_end),
          bookings_addon_period_end: (params.p_period_end as string | null) ?? state.bookings_addon_period_end,
        };
        
        return { data: { outcome: "applied" }, error: null };
      }
      return { data: null, error: null };
    },
  };

  return {
    db,
    rpcWrites,
    getState: () => ({ ...state }),
    patchState: (patch: Partial<AddonStoreRow>) => {
      state = { ...state, ...patch };
    },
  };
}

function makeSub(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_1",
    status: "active",
    cancel_at_period_end: false,
    current_period_end: Math.floor(Date.now() / 1000) + 7 * 86_400,
    metadata: { pixeo_addon: "bookings", bookings_store_id: SITE },
    items: { data: [{ price: { id: "price_monthly", recurring: { interval: "month" } } }] },
    ...overrides,
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("wrong stop prevented: timed-out sweep does not stop renewal after plan is restored", async () => {
  const { db, rpcWrites, patchState } = makeFakeDb(
    makeStore({ billing_status: "canceled", bookings_addon_cancel_at_period_end: false })
  );
  let stripeSub = makeSub({ cancel_at_period_end: false });
  let releaseRetrieve!: () => void;
  const updateCalls: Array<Record<string, unknown>> = [];

  const stripe: any = {
    subscriptions: {
      retrieve: () =>
        new Promise((resolve) => {
          releaseRetrieve = () => resolve({ ...stripeSub });
        }),
      update: async (_id: string, params: Record<string, unknown>) => {
        updateCalls.push(params);
        stripeSub = {
          ...stripeSub,
          cancel_at_period_end: Boolean(params.cancel_at_period_end),
          metadata: { ...stripeSub.metadata, ...(params.metadata as Record<string, string>) },
        };
        return { ...stripeSub };
      },
      cancel: async () => ({ ...stripeSub, status: "canceled" }),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  const res = await sweepBookingsAddons(db, stripe, {
    deadlineMs: Date.now() + 80,
    perStoreTimeoutMs: 30,
  });
  assert.equal(res.timedOut, true);
  assert.equal(res.failed, 1);

  // Plan is restored right as the sweep timed out
  patchState({ billing_status: "active" });

  // Slow Stripe retrieve finally resolves after timeout
  releaseRetrieve();
  await wait(40);

  assert.equal(updateCalls.length, 0, "Timed-out sweep must not start a late Stripe update");
  assert.equal(rpcWrites.length, 0, "Timed-out sweep must not start a late DB write");
  assert.equal(stripeSub.cancel_at_period_end, false, "Subscription must remain renewing");
});

test("wrong resume prevented: timed-out sweep does not resume renewal after plan is canceled", async () => {
  const { db, rpcWrites, patchState } = makeFakeDb(
    makeStore({ billing_status: "active", bookings_addon_cancel_at_period_end: true })
  );
  let stripeSub = makeSub({
    cancel_at_period_end: true,
    metadata: { pixeo_addon: "bookings", bookings_store_id: SITE, [CLOSED_MARK]: SITE },
  });
  let releaseRetrieve!: () => void;
  const updateCalls: Array<Record<string, unknown>> = [];

  const stripe: any = {
    subscriptions: {
      retrieve: () =>
        new Promise((resolve) => {
          releaseRetrieve = () => resolve({ ...stripeSub });
        }),
      update: async (_id: string, params: Record<string, unknown>) => {
        updateCalls.push(params);
        stripeSub = {
          ...stripeSub,
          cancel_at_period_end: Boolean(params.cancel_at_period_end),
          metadata: { ...stripeSub.metadata, ...(params.metadata as Record<string, string>) },
        };
        return { ...stripeSub };
      },
      cancel: async () => ({ ...stripeSub, status: "canceled" }),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  const res = await sweepBookingsAddons(db, stripe, {
    deadlineMs: Date.now() + 80,
    perStoreTimeoutMs: 30,
  });
  assert.equal(res.timedOut, true);
  assert.equal(res.failed, 1);

  // Plan is canceled right as the sweep timed out
  patchState({ billing_status: "canceled" });

  // Slow Stripe retrieve finally resolves after timeout
  releaseRetrieve();
  await wait(40);

  assert.equal(updateCalls.length, 0, "Timed-out sweep must not start a late Stripe resume");
  assert.equal(rpcWrites.length, 0, "Timed-out sweep must not start a late DB write");
  assert.equal(stripeSub.cancel_at_period_end, true, "Subscription must remain cancel_at_period_end=true");
});

test("re-reads plan state right before renewal change even without timeout (both directions)", async () => {
  // Direction 1: plan restored during Stripe retrieve -> skip stop
  {
    const { db, patchState } = makeFakeDb(
      makeStore({ billing_status: "canceled", bookings_addon_cancel_at_period_end: false })
    );
    const stripeSub = makeSub({ cancel_at_period_end: false });
    let updates = 0;
    const stripe: any = {
      subscriptions: {
        retrieve: async () => {
          patchState({ billing_status: "active" });
          return { ...stripeSub };
        },
        update: async () => {
          updates++;
          return { ...stripeSub, cancel_at_period_end: true };
        },
        cancel: async () => ({ ...stripeSub, status: "canceled" }),
      },
      checkout: { sessions: { expire: async () => ({}) } },
      refunds: { create: async () => ({}) },
      invoices: { retrieve: async () => ({}) },
    };
    const res = await sweepBookingsAddons(db, stripe);
    assert.equal(res.stopped, 0);
    assert.equal(updates, 0, "Must skip stop when re-read shows plan restored");
  }

  // Direction 2: plan canceled during Stripe retrieve -> skip resume
  {
    const { db, patchState } = makeFakeDb(
      makeStore({ billing_status: "active", bookings_addon_cancel_at_period_end: true })
    );
    const stripeSub = makeSub({
      cancel_at_period_end: true,
      metadata: { pixeo_addon: "bookings", bookings_store_id: SITE, [CLOSED_MARK]: SITE },
    });
    let updates = 0;
    const stripe: any = {
      subscriptions: {
        retrieve: async () => {
          patchState({ billing_status: "canceled" });
          return { ...stripeSub };
        },
        update: async () => {
          updates++;
          return { ...stripeSub, cancel_at_period_end: false };
        },
        cancel: async () => ({ ...stripeSub, status: "canceled" }),
      },
      checkout: { sessions: { expire: async () => ({}) } },
      refunds: { create: async () => ({}) },
      invoices: { retrieve: async () => ({}) },
    };
    const res = await sweepBookingsAddons(db, stripe);
    assert.equal(res.resumed, 0);
    assert.equal(updates, 0, "Must skip resume when re-read shows plan canceled");
  }
});

test("passes Stripe SDK per-request timeout and maxNetworkRetries=0 so retries never run past limit", async () => {
  const { db } = makeFakeDb(
    makeStore({ billing_status: "canceled", bookings_addon_cancel_at_period_end: false })
  );
  const stripeSub = makeSub({ cancel_at_period_end: false });
  const observedOpts: Array<Record<string, unknown> | undefined> = [];

  const stripe: any = {
    subscriptions: {
      retrieve: async (_id: string, opts?: Record<string, unknown>) => {
        observedOpts.push(opts);
        return { ...stripeSub };
      },
      update: async (_id: string, params: Record<string, unknown>, opts?: Record<string, unknown>) => {
        observedOpts.push(opts);
        return { ...stripeSub, cancel_at_period_end: Boolean(params.cancel_at_period_end) };
      },
      cancel: async () => ({ ...stripeSub, status: "canceled" }),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  const res = await sweepBookingsAddons(db, stripe, {
    deadlineMs: Date.now() + 2_000,
    perStoreTimeoutMs: 500,
  });
  assert.equal(res.stopped, 1);
  assert.ok(observedOpts.length >= 2, "Expected RequestOptions on retrieve and update");
  for (const opt of observedOpts) {
    assert.equal(opt?.maxNetworkRetries, 0, "Automatic Stripe retries must be disabled in bounded sweep");
    assert.equal(typeof opt?.timeout, "number", "Per-request timeout must be set");
    assert.ok((opt!.timeout as number) > 0 && (opt!.timeout as number) <= 500, `Unexpected timeout: ${opt?.timeout}`);
  }
});

test("aborted stop that reached Stripe is corrected on the next run when plan is restored (and DB synced)", async () => {
  const { db, getState, patchState } = makeFakeDb(
    makeStore({ billing_status: "canceled", bookings_addon_cancel_at_period_end: false })
  );
  let stripeSub = makeSub({ cancel_at_period_end: false });
  let releaseUpdate!: () => void;
  let run = 1;

  const stripe: any = {
    subscriptions: {
      retrieve: async () => ({ ...stripeSub }),
      update: (_id: string, params: Record<string, unknown>) => {
        // Request reaches Stripe immediately and mutates Stripe state
        stripeSub = {
          ...stripeSub,
          cancel_at_period_end: Boolean(params.cancel_at_period_end),
          metadata: { ...stripeSub.metadata, ...(params.metadata as Record<string, string>) },
        };
        if (run === 1) {
          // Response is lost/slow -> sweep times out before saving to DB
          return new Promise((resolve) => {
            releaseUpdate = () => resolve({ ...stripeSub });
          });
        }
        return Promise.resolve({ ...stripeSub });
      },
      cancel: async () => ({ ...stripeSub, status: "canceled" }),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  // Run 1: times out after request already reached Stripe -> DB still says cancel_at_period_end=false
  const r1 = await sweepBookingsAddons(db, stripe, {
    deadlineMs: Date.now() + 80,
    perStoreTimeoutMs: 30,
  });
  assert.equal(r1.timedOut, true);
  assert.equal(stripeSub.cancel_at_period_end, true, "Simulated aborted request reached Stripe");
  assert.equal(getState().bookings_addon_cancel_at_period_end, false, "DB did not get the write from timed-out run");

  releaseUpdate();
  await wait(30);
  assert.equal(getState().bookings_addon_cancel_at_period_end, false, "Timed-out run must not write DB late");

  // Owner restores their plan before Run 2; DB still has cancel_at_period_end=false!
  patchState({ billing_status: "active" });

  // Run 2: must inspect Stripe's actual state (not trust DB's false), resume renewal, and sync DB
  run = 2;
  const r2 = await sweepBookingsAddons(db, stripe);
  assert.equal(r2.resumed, 1, "Next run must detect Stripe cancel_at_period_end=true and resume it");
  assert.equal(stripeSub.cancel_at_period_end, false, "Stripe renewal restored");
  assert.equal(getState().bookings_addon_cancel_at_period_end, false, "DB matches Stripe");
});

test("aborted resume that reached Stripe is corrected on the next run when plan is canceled (and DB synced)", async () => {
  const { db, getState, patchState } = makeFakeDb(
    makeStore({ billing_status: "active", bookings_addon_cancel_at_period_end: true })
  );
  let stripeSub = makeSub({
    cancel_at_period_end: true,
    metadata: { pixeo_addon: "bookings", bookings_store_id: SITE, [CLOSED_MARK]: SITE },
  });
  let releaseUpdate!: () => void;
  let run = 1;

  const stripe: any = {
    subscriptions: {
      retrieve: async () => ({ ...stripeSub }),
      update: (_id: string, params: Record<string, unknown>) => {
        stripeSub = {
          ...stripeSub,
          cancel_at_period_end: Boolean(params.cancel_at_period_end),
          metadata: { ...stripeSub.metadata, ...(params.metadata as Record<string, string>) },
        };
        if (run === 1) {
          return new Promise((resolve) => {
            releaseUpdate = () => resolve({ ...stripeSub });
          });
        }
        return Promise.resolve({ ...stripeSub });
      },
      cancel: async () => ({ ...stripeSub, status: "canceled" }),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  // Run 1: resume reaches Stripe, then times out before DB save -> DB still says cancel_at_period_end=true
  const r1 = await sweepBookingsAddons(db, stripe, {
    deadlineMs: Date.now() + 80,
    perStoreTimeoutMs: 30,
  });
  assert.equal(r1.timedOut, true);
  assert.equal(stripeSub.cancel_at_period_end, false, "Simulated aborted resume reached Stripe");
  assert.equal(getState().bookings_addon_cancel_at_period_end, true, "DB still says cancel_at_period_end=true");

  releaseUpdate();
  await wait(30);
  assert.equal(getState().bookings_addon_cancel_at_period_end, true, "Timed-out run must not write DB late");

  // Plan is canceled before Run 2; DB still has cancel_at_period_end=true!
  patchState({ billing_status: "canceled" });

  // Run 2: must compare with Stripe's actual cancel_at_period_end=false, stop renewal, and sync DB
  run = 2;
  const r2 = await sweepBookingsAddons(db, stripe);
  assert.equal(r2.stopped, 1, "Next run must detect Stripe cancel_at_period_end=false and stop it");
  assert.equal(stripeSub.cancel_at_period_end, true, "Stripe renewal stopped");
  assert.equal(getState().bookings_addon_cancel_at_period_end, true, "DB matches Stripe");
});


test("StripeConnectionError timeout after update reached Stripe is reconciled on next run without redundant update", async () => {
  const { db, getState } = makeFakeDb(
    makeStore({ billing_status: "canceled", bookings_addon_cancel_at_period_end: false })
  );
  let stripeSub = makeSub({ cancel_at_period_end: false });
  let updateCount = 0;

  const stripe: any = {
    subscriptions: {
      retrieve: async () => ({ ...stripeSub }),
      update: async (_id: string, params: Record<string, unknown>) => {
        updateCount++;
        // Mutates Stripe, then simulates socket timeout before response arrives
        stripeSub = {
          ...stripeSub,
          cancel_at_period_end: Boolean(params.cancel_at_period_end),
          metadata: { ...stripeSub.metadata, ...(params.metadata as Record<string, string>) },
        };
        const err = Object.assign(new Error("Request aborted due to timeout being reached (30ms)"), {
          type: "StripeConnectionError",
        });
        throw err;
      },
      cancel: async () => ({ ...stripeSub, status: "canceled" }),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  // Run 1: Stripe SDK times out after mutating Stripe -> DB still says cancel_at_period_end=false
  const r1 = await sweepBookingsAddons(db, stripe, {
    deadlineMs: Date.now() + 500,
    perStoreTimeoutMs: 200,
  });
  assert.equal(r1.timedOut, true);
  assert.equal(r1.failed, 1);
  assert.equal(updateCount, 1);
  assert.equal(stripeSub.cancel_at_period_end, true);
  assert.equal(getState().bookings_addon_cancel_at_period_end, false);

  // Run 2: plan still canceled -> sees Stripe already has cancel_at_period_end=true, syncs DB, no second update
  const r2 = await sweepBookingsAddons(db, stripe);
  assert.equal(r2.failed, 0);
  assert.equal(r2.stopped, 0);
  assert.equal(updateCount, 1, "Should not send redundant Stripe update when Stripe already matches");
  assert.equal(getState().bookings_addon_cancel_at_period_end, true, "DB synced to Stripe's actual state");
});

test("prioritizes action rows first and rotates healthy drift-check rows oldest-checked-first across runs", async () => {
  const baseMs = Date.UTC(2026, 11, 26, 6, 0, 0);
  let fakeNow = baseMs;
  const periodEndIso = new Date(baseMs + 7 * 86_400_000).toISOString();
  const periodEndSec = Math.floor((baseMs + 7 * 86_400_000) / 1000);

  // Returned in unfavorable order: healthy rows first, action row (lost plan) last!
  const stores = new Map<string, AddonStoreRow>([
    [
      "store-healthy-recent",
      makeStore({
        id: "store-healthy-recent",
        bookings_addon_subscription_id: "sub_recent",
        bookings_addon_period_end: periodEndIso,
        bookings_addon_checked_at: new Date(baseMs - 1 * 3600_000).toISOString(),
      }),
    ],
    [
      "store-healthy-oldest",
      makeStore({
        id: "store-healthy-oldest",
        bookings_addon_subscription_id: "sub_oldest",
        bookings_addon_period_end: periodEndIso,
        bookings_addon_checked_at: new Date(baseMs - 48 * 3600_000).toISOString(),
      }),
    ],
    [
      "store-healthy-mid",
      makeStore({
        id: "store-healthy-mid",
        bookings_addon_subscription_id: "sub_mid",
        bookings_addon_period_end: periodEndIso,
        bookings_addon_checked_at: new Date(baseMs - 12 * 3600_000).toISOString(),
      }),
    ],
    [
      "store-action-lost-plan",
      makeStore({
        id: "store-action-lost-plan",
        billing_status: "canceled",
        bookings_addon_subscription_id: "sub_action",
        bookings_addon_cancel_at_period_end: false,
        bookings_addon_period_end: periodEndIso,
        bookings_addon_checked_at: new Date(baseMs - 30 * 60_000).toISOString(),
      }),
    ],
  ]);

  const subs = new Map<string, ReturnType<typeof makeSub>>([
    ["sub_recent", makeSub({ id: "sub_recent", current_period_end: periodEndSec, metadata: { pixeo_addon: "bookings", bookings_store_id: "store-healthy-recent" } })],
    ["sub_oldest", makeSub({ id: "sub_oldest", current_period_end: periodEndSec, metadata: { pixeo_addon: "bookings", bookings_store_id: "store-healthy-oldest" } })],
    ["sub_mid", makeSub({ id: "sub_mid", current_period_end: periodEndSec, metadata: { pixeo_addon: "bookings", bookings_store_id: "store-healthy-mid" } })],
    ["sub_action", makeSub({ id: "sub_action", current_period_end: periodEndSec, metadata: { pixeo_addon: "bookings", bookings_store_id: "store-action-lost-plan" } })],
  ]);

  const db: any = {
    from() {
      let eqId: string | null = null;
      const chain: any = {
        select: () => chain,
        not: () => chain,
        neq: () => chain,
        eq: (col: string, val: string) => {
          if (col === "id") eqId = val;
          return chain;
        },
        limit: async () => ({ data: Array.from(stores.values()).map((s) => ({ ...s })), error: null }),
        maybeSingle: async () => ({ data: eqId && stores.has(eqId) ? { ...stores.get(eqId)! } : null, error: null }),
      };
      return chain;
    },
    rpc: async (fn: string, params: Record<string, unknown>) => {
      if (fn === "sync_bookings_addon") {
        const id = params.p_store_id as string;
        const cur = stores.get(id)!;
        stores.set(id, {
          ...cur,
          bookings_addon_status: params.p_status as string,
          bookings_addon_active: params.p_status === "active" || params.p_status === "trialing",
          bookings_addon_cancel_at_period_end: Boolean(params.p_cancel_at_period_end),
          bookings_addon_checked_at: params.p_checked_at as string, /* advance clock below */
        });
        fakeNow += 500;
        return { data: { outcome: "applied" }, error: null };
      }
      return { data: null, error: null };
    },
  };

  const retrievedOrder: string[] = [];
  const stripe: any = {
    subscriptions: {
      retrieve: async (id: string) => {
        retrievedOrder.push(id);
        fakeNow += 3_500; // Retrieve takes 3.5s; rpc save takes 0.5s -> 2 full stores fit in 8s
        return { ...subs.get(id)! };
      },
      update: async (id: string, params: Record<string, unknown>) => {
        const cur = subs.get(id)!;
        const updated = {
          ...cur,
          cancel_at_period_end: Boolean(params.cancel_at_period_end),
          metadata: { ...cur.metadata, ...(params.metadata as Record<string, string>) },
        };
        subs.set(id, updated);
        return { ...updated };
      },
      cancel: async () => ({}),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  // Run 1: budget fits 2 stores -> MUST process action row first, then oldest healthy row
  const r1 = await sweepBookingsAddons(db, stripe, {
    deadlineMs: fakeNow + 8_000,
    now: () => fakeNow,
    perStoreTimeoutMs: 5_000,
  });
  assert.equal(r1.stopped, 1);
  assert.equal(r1.timedOut, true);
  assert.deepEqual(retrievedOrder, ["sub_action", "sub_oldest"]);

  // Run 2 (next day): action row is now already stopped and recently checked, oldest was just checked,
  // so the previously skipped tail (mid, recent) is now checked first!
  retrievedOrder.length = 0;
  fakeNow += 60_000;
  const r2 = await sweepBookingsAddons(db, stripe, {
    deadlineMs: fakeNow + 8_000,
    now: () => fakeNow,
    perStoreTimeoutMs: 5_000,
  });
  assert.equal(r2.timedOut, true);
  assert.deepEqual(retrievedOrder, ["sub_mid", "sub_recent"]);
});

test("resource_missing on a healthy drift-check row fails safely without calling markGone", async () => {
  const { db, getState, rpcWrites } = makeFakeDb(
    makeStore({
      billing_status: "active",
      bookings_addon_active: true,
      bookings_addon_status: "active",
      bookings_addon_cancel_at_period_end: false,
    })
  );

  const stripe: any = {
    subscriptions: {
      retrieve: async () => {
        const err = Object.assign(new Error("No such subscription: 'sub_1'"), { code: "resource_missing" });
        throw err;
      },
      update: async () => ({}),
      cancel: async () => ({}),
    },
    checkout: { sessions: { expire: async () => ({}) } },
    refunds: { create: async () => ({}) },
    invoices: { retrieve: async () => ({}) },
  };

  const res = await sweepBookingsAddons(db, stripe);
  assert.equal(res.failed, 1);
  assert.equal(rpcWrites.length, 0, "Must not call sync_bookings_addon / markGone on a healthy drift-check row");
  assert.equal(getState().bookings_addon_active, true);
  assert.equal(getState().bookings_addon_status, "active");
});
