/**
 * Closing or deleting a site stops its Stripe subscription, and only its own.
 * Runs against an in-memory fake of the tables and of Stripe. Both apps have a copy of this file.
 */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  BillingStopError,
  endAccountSubscriptions,
  resumeSiteSubscription,
  stopSiteSubscription,
  type StripeForClosing,
} from "../lib/billing/closeSiteSubscription";

type Row = Record<string, unknown>;
type Sub = Awaited<ReturnType<StripeForClosing["subscriptions"]["retrieve"]>> & { customer: string };

let tables: Record<string, Row[]>;
let covered: string[];
let subs: Record<string, Sub>;
let calls: string[];
let failOn: string | null;
let brokenTable: string | null;
let missingMessage: string;
let afterRelease: () => void;

const day = (iso: string) => Date.parse(iso) / 1000;

function site(id: string, subscription: string | null, status = "active", trashed_at: string | null = null) {
  tables.stores.push({ id, owner_id: "owner", public_status: status, trashed_at });
  if (subscription) tables.store_billing_settings.push({ store_id: id, stripe_subscription_id: subscription });
}
function sub(id: string, patch: Partial<Sub> = {}) {
  subs[id] = {
    id, customer: "cus_owner", status: "active", created: day("2026-01-01"), cancel_at_period_end: false,
    schedule: null, metadata: {}, ...patch,
  };
}

beforeEach(() => {
  tables = {
    stores: [],
    store_billing_settings: [],
    profiles: [{ id: "owner", stripe_subscription_id: null, stripe_customer_id: "cus_owner", subscription_plan: null }],
  };
  covered = [];
  subs = {};
  calls = [];
  failOn = null;
  brokenTable = null;
  missingMessage = "No such subscription";
  afterRelease = () => {};
});

const db = {
  from(table: string) {
    const tests: ((r: Row) => boolean)[] = [];
    const run = () =>
      table === brokenTable
        ? { data: null, error: { message: "database down" } }
        : { data: tables[table].filter((r) => tests.every((t) => t(r))), error: null };
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => { tests.push((r) => r[c] === v); return q; },
      neq: (c: string, v: unknown) => { tests.push((r) => r[c] !== v); return q; },
      in: (c: string, v: unknown[]) => { tests.push((r) => v.includes(r[c])); return q; },
      maybeSingle: async () => { const { data, error } = run(); return { data: data?.[0] ?? null, error }; },
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return q;
  },
  rpc: async () => ({ data: covered, error: null }),
} as never;

async function stripeCall(name: string, id: string) {
  if (failOn === name) throw new Error("Stripe is down");
  if (name !== "retrieve" && name !== "list") calls.push(`${name} ${id}`);
}
const stripe: StripeForClosing = {
  subscriptions: {
    retrieve: async (id) => {
      await stripeCall("retrieve", id);
      if (!subs[id]) throw Object.assign(new Error(missingMessage), { code: "resource_missing" });
      return structuredClone(subs[id]);
    },
    update: async (id, { metadata, ...patch }) => {
      await stripeCall("update", id);
      Object.assign(subs[id], patch);
      subs[id].metadata = Object.fromEntries(Object.entries({ ...subs[id].metadata, ...metadata }).filter(([, v]) => v !== ""));
      return subs[id];
    },
    cancel: async (id) => {
      await stripeCall("cancel", id);
      subs[id].status = "canceled";
      return subs[id];
    },
    list: async ({ customer, starting_after }) => {
      await stripeCall("list", customer);
      // One per page, so a missed second page shows.
      const all = Object.values(subs).filter((s) => s.customer === customer && s.status !== "canceled");
      const start = starting_after ? all.findIndex((s) => s.id === starting_after) + 1 : 0;
      return { data: all.slice(start, start + 1), has_more: start + 1 < all.length };
    },
  },
  subscriptionSchedules: {
    release: async (id) => {
      await stripeCall("release", id);
      for (const s of Object.values(subs)) if (s.schedule === id) s.schedule = null;
      afterRelease();
    },
  },
};

const stop = (id: string, mode: "trash" | "delete", dropped?: boolean) => stopSiteSubscription(db, stripe, id, mode, dropped);
const resume = (id: string, options?: { closeFailed: boolean }) => resumeSiteSubscription(db, stripe, id, options);

test("deleting a site ends its own subscription and leaves the owner's other site alone", async () => {
  site("web", "sub_web");
  site("shop", "sub_shop");
  sub("sub_web");
  sub("sub_shop");
  assert.equal(await stop("web", "delete"), "ended");
  assert.equal(subs.sub_web.status, "canceled");
  // Named on the ended plan, so the webhook cannot move it to the other site.
  assert.equal(subs.sub_web.metadata?.storeId, "web");
  assert.equal(subs.sub_shop.status, "active");
  assert.equal(subs.sub_shop.cancel_at_period_end, false);
  assert.deepEqual(calls, ["update sub_web", "cancel sub_web"]);
});

test("closing stops the renewal, restoring turns it back on", async () => {
  site("web", "sub_web");
  sub("sub_web");
  assert.equal(await stop("web", "trash"), "stopped");
  assert.equal(subs.sub_web.status, "active");
  assert.equal(subs.sub_web.cancel_at_period_end, true);
  assert.deepEqual(await resume("web"), { state: "running", droppedPlanChange: false });
  assert.equal(subs.sub_web.cancel_at_period_end, false);
  assert.deepEqual(subs.sub_web.metadata, {});
});

test("a plan the owner cancelled stays cancelled after close and restore", async () => {
  site("web", "sub_web");
  sub("sub_web", { cancel_at_period_end: true });
  assert.equal(await stop("web", "trash"), "stopped");
  assert.equal((await resume("web")).state, "running");
  assert.equal(subs.sub_web.cancel_at_period_end, true);
  assert.deepEqual(calls, []);
});

test("a booked plan change is dropped on close, and a restore says so", async () => {
  site("web", "sub_web");
  sub("sub_web", { schedule: "sched_1" });
  await stop("web", "trash");
  assert.deepEqual(calls, ["update sub_web", "release sched_1", "update sub_web"]);
  assert.deepEqual(await resume("web"), { state: "running", droppedPlanChange: true });
  assert.deepEqual(subs.sub_web.metadata, {});
});

test("a dropped plan change is still known when the close fails halfway and is tried again", async () => {
  const log = console.error;
  console.error = () => {};
  try {
    site("web", "sub_web");
    sub("sub_web", { schedule: "sched_1" });
    // Stripe releases the schedule, then stops answering.
    afterRelease = () => { failOn = "update"; };
    await assert.rejects(stop("web", "trash"), BillingStopError);
    assert.deepEqual([subs.sub_web.schedule, subs.sub_web.cancel_at_period_end], [null, false]);
    failOn = null;
    assert.equal(await stop("web", "trash"), "stopped");
    assert.equal((await resume("web")).droppedPlanChange, true);
  } finally {
    console.error = log;
  }
});

test("a dropped plan change is still known when the site itself could not be saved", async () => {
  site("web", "sub_web");
  sub("sub_web", { schedule: "sched_1" });
  await stop("web", "trash");
  await resume("web", { closeFailed: true });
  assert.equal(subs.sub_web.cancel_at_period_end, false, "renews again");
  await stop("web", "trash");
  const restored = await resume("web");
  assert.equal(restored.droppedPlanChange, true);
  // The restore could not be saved either: closed again, with the note.
  await stop("web", "trash", restored.droppedPlanChange);
  assert.equal((await resume("web")).droppedPlanChange, true);
  await stop("web", "trash");
  assert.equal((await resume("web")).droppedPlanChange, false, "told once");
});

test("an unpaid subscription ends at once: there is no paid time left to keep", async () => {
  for (const status of ["past_due", "unpaid", "incomplete", "paused"]) {
    site("web", "sub_web");
    sub("sub_web", { status });
    assert.equal(await stop("web", "trash"), "ended", status);
    assert.equal(subs.sub_web.status, "canceled");
    assert.equal((await resume("web")).state, "ended");
  }
});

test("a subscription that also pays for another open site keeps running", async () => {
  site("web", "sub_both");
  site("shop", "sub_both");
  sub("sub_both");
  assert.equal(await stop("web", "trash"), "kept");
  assert.equal(await stop("web", "delete"), "kept");
  assert.deepEqual(calls, []);
  // The other one is in the Trash: no renewal, but it can still be restored.
  tables.stores[1].public_status = "trashed";
  assert.equal(await stop("web", "delete"), "stopped");
  assert.equal(subs.sub_both.status, "active");
  assert.equal(subs.sub_both.cancel_at_period_end, true);
});

test("an older plan on the account: ends with its only site, kept while it covers two", async () => {
  site("web", null);
  site("shop", null);
  tables.profiles[0].stripe_subscription_id = "sub_old";
  sub("sub_old");
  covered = ["web", "shop"];
  assert.equal(await stop("web", "delete"), "kept");
  covered = ["shop"];
  assert.equal(await stop("web", "delete"), "none", "pays for the other site only");
  covered = ["web"];
  assert.equal(await stop("web", "delete"), "ended");
});

test("the account's plan belongs to another site: never touched", async () => {
  site("web", null);
  site("shop", "sub_shop");
  tables.profiles[0].stripe_subscription_id = "sub_shop";
  sub("sub_shop");
  covered = ["web"];
  assert.equal(await stop("web", "delete"), "none");
  assert.deepEqual(calls, []);
});

test("a site in the Trash: its old plan ends on delete, a plan bought later does not", async () => {
  site("web", null, "trashed", "2026-06-01T00:00:00Z");
  tables.profiles[0].stripe_subscription_id = "sub_old";
  sub("sub_old", { created: day("2026-07-01") });
  assert.equal(await stop("web", "delete"), "none");
  assert.equal((await resume("web")).state, "none");
  sub("sub_old", { created: day("2026-01-01") });
  site("shop", null, "trashed", "2026-06-02T00:00:00Z");
  assert.equal(await stop("web", "delete"), "stopped", "the other trashed site can still be restored");
  tables.stores.pop();
  assert.equal(await stop("web", "delete"), "ended");
});

test("nothing to stop: no plan, already ended, or unknown to Stripe", async () => {
  site("free", null);
  assert.equal(await stop("free", "delete"), "none");
  assert.equal(await stop("unknown", "delete"), "none");
  site("web", "sub_web");
  assert.equal(await stop("web", "delete"), "none");
  sub("sub_web", { status: "canceled" });
  assert.equal(await stop("web", "delete"), "none");
  assert.deepEqual(calls, []);
});

test("no answer from Stripe or the database throws, so the caller deletes nothing", async () => {
  const log = console.error;
  console.error = () => {};
  try {
    site("web", "sub_web");
    sub("sub_web");
    for (const step of ["retrieve", "cancel"]) {
      failOn = step;
      await assert.rejects(stop("web", "delete"), BillingStopError, step);
    }
    failOn = null;
    for (const table of ["stores", "store_billing_settings"]) {
      brokenTable = table;
      await assert.rejects(stop("web", "delete"), BillingStopError, table);
    }
    brokenTable = null;
    // A key of the wrong mode must not read as "already gone".
    subs = {};
    missingMessage = "No such subscription; a similar object exists in live mode, but a test mode key was used";
    await assert.rejects(stop("web", "delete"), BillingStopError);
    assert.equal(subs.sub_web, undefined);
  } finally {
    console.error = log;
  }
});

test("deleting an account ends every subscription, also ones we hold no record of", async () => {
  site("web", "sub_web");
  site("shop", "sub_shop", "trashed");
  tables.profiles[0].stripe_subscription_id = "sub_web";
  ["sub_web", "sub_shop", "sub_lost_1", "sub_lost_2"].forEach((id) => sub(id));
  sub("sub_shop", { customer: "cus_older" });
  sub("sub_stranger", { customer: "cus_stranger" });
  assert.equal(await endAccountSubscriptions(db, stripe, "owner"), 4);
  assert.deepEqual(Object.values(subs).filter((s) => s.status === "active").map((s) => s.id), ["sub_stranger"]);
  assert.equal(await endAccountSubscriptions(db, stripe, "owner"), 0, "safe to repeat");
});
