/**
 * Closing or deleting a site stops its Stripe subscription, and only its own.
 * Runs against an in-memory fake of the tables and of Stripe. Both apps have a copy of this file.
 */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  BillingStopError,
  endAccountSubscriptions,
  previewSiteDelete,
  releaseDeletedSite,
  resumeSiteSubscription,
  stopSiteSubscription,
  type StripeForClosing,
} from "../lib/billing/closeSiteSubscription";
import { deletePlanNote } from "../lib/billing/deletePlanNote";

type Row = Record<string, unknown>;
type Sub = Awaited<ReturnType<StripeForClosing["subscriptions"]["retrieve"]>> & { customer: string };

let tables: Record<string, Row[]>;
let covered: string[];
let subs: Record<string, Sub>;
let calls: string[];
let synced: Row[];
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
  synced = [];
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
  rpc: async (name: string, args: Row) => {
    if (name !== "sync_site_stripe_billing") return { data: covered, error: null };
    synced.push(args);
    return { data: [], error: null };
  },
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

const END = day("2027-01-14T12:00:00Z");
const preview = (id: string) => previewSiteDelete(db, stripe, id);

test("deleting a site: its plan runs to the end of the paid time and does not renew, the owner's other site is left alone", async () => {
  site("web", "sub_web");
  site("shop", "sub_shop");
  sub("sub_web");
  sub("sub_shop");
  assert.equal(await stop("web", "delete"), "stopped");
  assert.deepEqual([subs.sub_web.status, subs.sub_web.cancel_at_period_end], ["active", true]);
  // Named on the plan, so the webhook cannot move the rest of it to the other site.
  assert.equal(subs.sub_web.metadata?.storeId, "web");
  assert.equal(subs.sub_shop.status, "active");
  assert.equal(subs.sub_shop.cancel_at_period_end, false);
  assert.deepEqual(calls, ["update sub_web"]);
});

test("deleting from the Trash, where the renewal stopped already, still names the site on the plan", async () => {
  site("web", "sub_web");
  sub("sub_web");
  await stop("web", "trash");
  assert.equal(subs.sub_web.metadata?.storeId, undefined);
  tables.stores[0].public_status = "trashed";
  assert.equal(await stop("web", "delete"), "stopped");
  assert.equal(subs.sub_web.metadata?.storeId, "web");
  assert.deepEqual([subs.sub_web.status, subs.sub_web.cancel_at_period_end], ["active", true]);
  calls = [];
  assert.equal(await stop("web", "delete"), "stopped", "safe to repeat");
  assert.deepEqual(calls, []);
});

test("deleting a site drops a booked plan change, so that cannot start a new period", async () => {
  site("web", "sub_web");
  sub("sub_web", { schedule: "sched_1" });
  assert.equal(await stop("web", "delete"), "stopped");
  assert.deepEqual(calls, ["update sub_web", "release sched_1", "update sub_web"]);
  assert.deepEqual([subs.sub_web.schedule, subs.sub_web.cancel_at_period_end], [null, true]);
});

test("the delete dialog says what happens to the plan, and asking changes nothing", async () => {
  site("web", "sub_web");
  sub("sub_web", { items: { data: [{ id: "si_1", current_period_end: END }] } });
  assert.deepEqual(await preview("web"), { result: "stopped", endsAt: "2027-01-14T12:00:00.000Z" });
  sub("sub_web", { current_period_end: END });
  const seen = await preview("web");
  assert.equal(seen.endsAt, "2027-01-14T12:00:00.000Z", "older Stripe version");
  assert.equal(deletePlanNote(seen), "Its plan stays active until 14 January 2027 and won't renew. No refund for the remaining time.");

  sub("sub_web", { status: "past_due", current_period_end: END });
  assert.deepEqual(await preview("web"), { result: "ended", endsAt: null });
  site("shop", "sub_web");
  assert.deepEqual(await preview("web"), { result: "kept", endsAt: null });
  site("free", null);
  assert.deepEqual(await preview("free"), { result: "none", endsAt: null });
  const notes = ["kept", "ended", "none"].map((result) => deletePlanNote({ result, endsAt: null } as never));
  assert.match(notes[0], /keeps running/);
  assert.match(notes[1], /ends now/);
  assert.match(notes[2], /nothing to cancel/);
  assert.match(deletePlanNote("failed"), /could not check.*No refund/);
  assert.deepEqual(calls, []);
});

test("after a delete the owner's account lets go of that plan, and only of that one", async () => {
  tables.profiles[0].stripe_subscription_id = "sub_web";
  sub("sub_web", { cancel_at_period_end: true, current_period_end: END, metadata: { storeId: "web" } });
  const release = (id: string) => releaseDeletedSite(db, stripe, { id, owner_id: "owner" });
  await release("web");
  assert.equal(synced.length, 1);
  const { p_checked_at, ...args } = synced[0];
  assert.ok(p_checked_at);
  assert.deepEqual(args, {
    p_subscription_id: "sub_web", p_status: "active", p_period_end: "2027-01-14T12:00:00.000Z", p_store_id: "web",
  });
  // The account holds the plan of another site, or of none.
  await release("shop");
  subs.sub_web.metadata = {};
  await release("web");
  tables.profiles[0].stripe_subscription_id = null;
  await release("web");
  assert.equal(synced.length, 1);
  // The site is gone already: a billing error is for the nightly check, not for the admin.
  tables.profiles[0].stripe_subscription_id = "sub_web";
  failOn = "retrieve";
  const log = console.error;
  console.error = () => {};
  try { await release("web"); } finally { console.error = log; }
  assert.deepEqual(calls, []);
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
  assert.equal(subs.sub_both.metadata?.storeId, undefined, "the other one can still come back to it");
});

test("an older plan on the account: stops with its only site, kept while it covers two", async () => {
  site("web", null);
  site("shop", null);
  tables.profiles[0].stripe_subscription_id = "sub_old";
  sub("sub_old");
  covered = ["web", "shop"];
  assert.equal(await stop("web", "delete"), "kept");
  covered = ["shop"];
  assert.equal(await stop("web", "delete"), "none", "pays for the other site only");
  covered = ["web"];
  assert.equal(await stop("web", "delete"), "stopped");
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

test("a site in the Trash: its old plan stops on delete, a plan bought later does not", async () => {
  site("web", null, "trashed", "2026-06-01T00:00:00Z");
  tables.profiles[0].stripe_subscription_id = "sub_old";
  sub("sub_old", { created: day("2026-07-01") });
  assert.equal(await stop("web", "delete"), "none");
  assert.equal((await resume("web")).state, "none");
  sub("sub_old", { created: day("2026-01-01") });
  site("shop", null, "trashed", "2026-06-02T00:00:00Z");
  assert.equal(await stop("web", "delete"), "stopped", "the other trashed site can still be restored");
  tables.stores.pop();
  assert.equal(await stop("web", "delete"), "stopped");
  assert.equal(subs.sub_old.metadata?.storeId, "web");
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
    for (const step of ["retrieve", "update"]) {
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
