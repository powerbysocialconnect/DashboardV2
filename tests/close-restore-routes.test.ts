/**
 * Close, restore and delete through the real routes: the subscription is handled
 * first, and the site stays as it is when the billing service does not answer.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

type Row = Record<string, unknown>;
let store: Row | null;
let userId: string;
let steps: string[];
let down: boolean;
let dbFails: boolean;
let changedMeanwhile: boolean;
let stopResult: string;
let resumed: { state: string; droppedPlanChange: boolean };
let accessPlan: string | null;

class BillingStopError extends Error {}
const billing = (step: string) => {
  if (down) throw new BillingStopError("billing down");
  steps.push(step);
};
mock.module("@/lib/billing/closeSiteSubscription", {
  namedExports: {
    BillingStopError,
    stopSiteSubscription: async (_db: unknown, _stripe: unknown, _id: string, mode: string, dropped?: boolean) => {
      billing(`stop:${mode}${dropped ? ":dropped" : ""}`);
      return stopResult;
    },
    resumeSiteSubscription: async (_db: unknown, _stripe: unknown, _id: string, options?: { closeFailed?: boolean }) => {
      billing(options?.closeFailed ? "resume:closeFailed" : "resume");
      return resumed;
    },
    previewSiteDelete: async (_db: unknown, _stripe: unknown, id: string) => {
      billing(`preview:${id}`);
      return { result: "stopped", endsAt: "2027-01-14T12:00:00.000Z" };
    },
    releaseDeletedSite: async (_db: unknown, _stripe: unknown, site: Row) => {
      steps.push(`release:${site.id}:${site.owner_id}`);
    },
  },
});
mock.module("@/lib/stripe", { namedExports: { stripe: {} } });
// The fake site has no custom domains; this only makes sure that Vercel is never called.
const vercel = await import("../lib/vercel/domains");
mock.module("@/lib/vercel/domains", {
  namedExports: { ...vercel, removeProjectDomain: async () => assert.fail("no call to Vercel") },
});
mock.module("@/lib/admin/logStoreAction", { namedExports: { logStoreAction: async () => {} } });

function client() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: userId } }, error: null }) },
    rpc: async () => ({ data: accessPlan, error: null }),
    from(table: string) {
      let patch: Row | null = null;
      let remove = false;
      const run = () => {
        if (table === "profiles") return { data: { id: userId, is_admin: userId === "admin" }, error: null };
        if (table !== "stores") return { data: null, error: null };
        if (patch || remove) {
          if (dbFails) return { data: null, error: { message: "database down" } };
          if (changedMeanwhile) return { data: null, error: null };
          steps.push(remove ? "site:delete" : `site:${patch!.public_status}`);
          store = remove ? null : { ...store, ...patch };
        }
        return { data: store, error: null };
      };
      const q: Record<string, unknown> = {
        update: (values: Row) => { patch = values; return q; },
        insert: () => q,
        delete: () => { remove = true; return q; },
        single: async () => run(),
        maybeSingle: async () => run(),
        then: (resolve: (v: unknown) => unknown) => {
          const { data, error } = run();
          return Promise.resolve({ data: data ? [data] : [], error }).then(resolve);
        },
      };
      for (const m of ["select", "eq", "neq", "is", "in", "not", "lt", "lte", "gte", "order", "limit"]) q[m] = () => q;
      return q;
    },
  };
}
mock.module("@/lib/supabase/server", {
  namedExports: { createServerSupabaseClient: async () => client(), createAdminClient: client },
});

const { POST: ownerRoute } = await import("../app/api/dashboard/stores/[id]/disable/route");
const { POST: adminRoute, GET: previewRoute } = await import("../app/api/admin/store-status/route");

async function call(route: typeof adminRoute | typeof ownerRoute, body: object) {
  const request = new Request("http://localhost/test", { method: "POST", body: JSON.stringify(body) }) as never;
  const res = await route(request, { params: Promise.resolve({ id: "web" }) });
  return { status: res.status, body: await res.json() };
}
const owner = (action: string) => call(ownerRoute, { action });
const admin = (action: string) => {
  userId = "admin";
  return call(adminRoute, { storeId: "web", action, confirmSubdomain: "lena" });
};
const both = [owner, admin];
const closeWord = (who: typeof owner) => (who === owner ? "close" : "trash");

function reset(patch: Row = {}) {
  store = {
    id: "web", owner_id: "owner", name: "Lena", subdomain: "lena", public_status: "active",
    billing_status: "active", is_disabled: false, disabled_reason: null, ...patch,
  };
  userId = "owner";
  steps = [];
  down = dbFails = changedMeanwhile = false;
  stopResult = "stopped";
  resumed = { state: "running", droppedPlanChange: false };
  accessPlan = "pro-site";
}
beforeEach(() => reset());

test("close: the renewal stops first, then the site goes to the Trash", async () => {
  for (const who of both) {
    reset();
    assert.equal((await who(closeWord(who))).status, 200);
    assert.deepEqual(steps, ["stop:trash", "site:trashed"]);
  }
});

test("restore: the renewal is back first, then the site", async () => {
  for (const who of both) {
    reset({ public_status: "trashed" });
    assert.equal((await who("restore")).status, 200);
    assert.deepEqual(steps, ["resume", "site:active"]);
    assert.equal(store!.is_disabled, false);
  }
});

test("billing does not answer: 502 and the site is unchanged", async () => {
  for (const who of both) {
    for (const [action, public_status] of [[closeWord(who), "active"], ["restore", "trashed"]]) {
      reset({ public_status });
      down = true;
      const res = await who(action);
      assert.equal(res.status, 502);
      assert.ok(res.body.error);
      assert.equal(store!.public_status, public_status);
    }
  }
  reset({ public_status: "trashed" });
  down = true;
  assert.equal((await admin("permanent_delete")).status, 502);
  assert.ok(store, "not deleted");
});

test("the site could not be saved: the billing step is undone", async () => {
  for (const who of both) {
    reset();
    dbFails = true;
    assert.equal((await who(closeWord(who))).status, 500);
    assert.deepEqual(steps, ["stop:trash", "resume:closeFailed"]);
    reset({ public_status: "trashed" });
    dbFails = true;
    resumed.droppedPlanChange = true;
    assert.equal((await who("restore")).status, 500);
    assert.deepEqual(steps, ["resume", "stop:trash:dropped"]);
  }
  reset();
  changedMeanwhile = true;
  assert.equal((await admin("trash")).status, 409);
  assert.deepEqual(steps, ["stop:trash", "resume:closeFailed"]);
});

test("restore after the plan ended: the site is back, but offline until a plan is paid", async () => {
  for (const who of both) {
    reset({ public_status: "trashed" });
    resumed = { state: "ended", droppedPlanChange: false };
    accessPlan = null;
    assert.equal((await who("restore")).status, 200);
    assert.deepEqual(
      [store!.public_status, store!.is_disabled, store!.billing_status, store!.disabled_reason],
      ["active", true, "suspended", "unpaid"]
    );
    // Another plan covers it, or our team gave it for free: online.
    for (const patch of [{ plan: "pro-site" }, { plan: null, billing_status: "free" }]) {
      reset({ public_status: "trashed", ...(patch.billing_status ? { billing_status: patch.billing_status } : {}) });
      resumed = { state: "ended", droppedPlanChange: false };
      accessPlan = patch.plan;
      await who("restore");
      assert.equal(store!.is_disabled, false);
    }
  }
});

test("an owner restores an unpaid site, but not one our team took down", async () => {
  reset({ public_status: "trashed", billing_status: "suspended", disabled_reason: "unpaid", is_disabled: true });
  assert.equal((await owner("restore")).status, 200);
  assert.equal(store!.is_disabled, true);
  reset({ public_status: "trashed", disabled_reason: "policy" });
  assert.equal((await owner("restore")).status, 403);
  assert.deepEqual(steps, []);
});

test("someone else's site: no billing call at all", async () => {
  userId = "stranger";
  assert.equal((await owner("close")).status, 403);
  assert.deepEqual(steps, []);
});

test("permanent delete: the renewal stops, the site is deleted, then the account lets go of its plan", async () => {
  reset({ public_status: "trashed" });
  assert.equal((await admin("permanent_delete")).status, 200);
  assert.deepEqual(steps, ["stop:delete", "site:delete", "release:web:owner"]);
  reset({ public_status: "trashed" });
  dbFails = true;
  assert.equal((await admin("permanent_delete")).status, 500);
  assert.deepEqual(steps, ["stop:delete"], "still there: it keeps its plan");
  // A site that is not in the Trash is refused before billing.
  reset();
  assert.equal((await admin("permanent_delete")).status, 409);
  assert.deepEqual(steps, []);
});

test("the delete dialog asks what happens to the plan: admins only, 502 without an answer", async () => {
  const ask = async (query = "?storeId=web") => {
    const res = await previewRoute(new NextRequest(`http://localhost/test${query}`));
    return { status: res.status, body: await res.json() };
  };
  assert.equal((await ask()).status, 403);
  userId = "admin";
  assert.equal((await ask("")).status, 400);
  assert.deepEqual(await ask(), { status: 200, body: { result: "stopped", endsAt: "2027-01-14T12:00:00.000Z" } });
  assert.deepEqual(steps, ["preview:web"]);
  down = true;
  assert.equal((await ask()).status, 502);
});

// A support disable is the reasons our team writes, or is_disabled with no reason (billing disable, pause, Trash).
const supportDisables = [
  { is_disabled: true, disabled_reason: "admin" },
  { is_disabled: true, disabled_reason: "policy" },
  { is_disabled: true, disabled_reason: "fraud" },
  { is_disabled: true, disabled_reason: null },
];

test("an owner cannot replace a support disable with their own, so cannot re-open after it", async () => {
  for (const patch of [...supportDisables, { is_disabled: true, disabled_reason: "unpaid" }]) {
    reset(patch);
    for (const action of ["disable", "enable"]) assert.equal((await owner(action)).status, 403);
    assert.deepEqual([store!.is_disabled, store!.disabled_reason], [true, patch.disabled_reason]);
  }
});

test("an owner can still take their own site offline and bring it back", async () => {
  assert.equal((await owner("disable")).status, 200);
  assert.equal(store!.disabled_reason, "owner_request");
  assert.equal((await owner("disable")).status, 200);
  assert.equal((await owner("enable")).status, 200);
  assert.deepEqual([store!.is_disabled, store!.disabled_reason], [false, null]);
});

test("close then restore is no way round a support disable", async () => {
  for (const patch of supportDisables) {
    reset(patch);
    resumed = { state: "ended", droppedPlanChange: false };
    accessPlan = null;
    assert.equal((await owner("close")).status, 200);
    assert.equal((await owner("restore")).status, 403);
    assert.deepEqual([store!.public_status, store!.disabled_reason], ["trashed", patch.disabled_reason]);
    assert.equal((await owner("disable")).status, 400);
    assert.equal((await owner("enable")).status, 403);
  }
});

test("close then restore does not lift a pause by our team, and asks billing nothing", async () => {
  const paused = [
    { public_status: "paused_checkout", paused_at: "2026-12-20T10:00:00.000Z" },
    { public_status: "paused_full", is_disabled: true, disabled_reason: "owner_request", paused_at: "2026-12-20T10:00:00.000Z" },
    { public_status: "paused_full", is_disabled: true, disabled_reason: "unpaid", paused_at: "2026-12-20T10:00:00.000Z" },
  ];
  for (const patch of paused) {
    reset(patch);
    resumed = { state: "resumed", droppedPlanChange: false };
    assert.equal((await owner("close")).status, 200);
    steps.length = 0;
    const refused = await owner("restore");
    assert.equal(refused.status, 403);
    assert.match(refused.body.error, /contact support to restore it/);
    assert.deepEqual(steps, []);
    assert.deepEqual([store!.public_status, store!.paused_at], ["trashed", patch.paused_at]);
    assert.equal((await admin("restore")).status, 200);
    assert.deepEqual([store!.public_status, store!.paused_at], ["active", null]);
    userId = "owner";
  }
});

test("an owner restores a site that was never paused, or was paused and then resumed", async () => {
  for (const resumedByUs of [false, true]) {
    reset();
    resumed = { state: "resumed", droppedPlanChange: false };
    if (resumedByUs) {
      userId = "admin";
      await call(adminRoute, { storeId: "web", action: "pause", mode: "checkout" });
      assert.ok(store!.paused_at);
      await call(adminRoute, { storeId: "web", action: "resume" });
      assert.equal(store!.paused_at, null);
      userId = "owner";
    }
    assert.equal((await owner("close")).status, 200);
    assert.equal((await owner("restore")).status, 200);
    assert.equal(store!.public_status, "active");
  }
});
