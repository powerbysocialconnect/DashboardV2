/** The daily job: a site that was suspended for 30 days stops charging before it goes to the Trash. */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

type Row = Record<string, unknown>;
let stores: Row[];
let steps: string[];
let down: Set<string>;
let dbFails: boolean;

class BillingStopError extends Error {}
mock.module("@/lib/billing/closeSiteSubscription", {
  namedExports: {
    BillingStopError,
    stopSiteSubscription: async (_db: unknown, _stripe: unknown, id: string, mode: string) => {
      if (down.has(id)) throw new BillingStopError("billing down");
      steps.push(`stop:${mode} ${id}`);
      return "stopped";
    },
  },
});
mock.module("@/lib/stripe", { namedExports: { stripe: {} } });
mock.module("@/lib/stores/hostname", { namedExports: { clearHostResolutionCache: () => {} } });

function client() {
  return {
    from(table: string) {
      const tests: ((r: Row) => boolean)[] = [];
      let patch: Row | null = null;
      const run = () => {
        if (table !== "stores") return { data: null, error: null };
        const found = stores.filter((r) => tests.every((t) => t(r)));
        if (!patch) return { data: structuredClone(found), error: null };
        if (dbFails) return { data: null, error: { message: "database down" } };
        for (const r of found) {
          Object.assign(r, patch);
          steps.push(`${patch.public_status ?? patch.billing_status} ${r.id}`);
        }
        return { data: null, error: null };
      };
      const add = (t: (r: Row) => boolean) => { tests.push(t); return q; };
      const q: Record<string, unknown> = {
        select: () => q,
        insert: () => q,
        limit: () => q,
        update: (values: Row) => { patch = values; return q; },
        eq: (c: string, v: unknown) => add((r) => r[c] === v),
        neq: (c: string, v: unknown) => add((r) => r[c] !== v),
        not: (c: string) => add((r) => r[c] != null),
        lte: (c: string, v: string) => add((r) => (r[c] as string) <= v),
        maybeSingle: async () => ({ data: null, error: null }),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve(run()).then(resolve),
      };
      return q;
    },
  };
}
mock.module("@/lib/supabase/server", { namedExports: { createAdminClient: client } });

const { processBillingGraceAndLifecycle } = await import("../lib/billing/lifecycleCron");

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const suspended = (id: string, days: number, disabled_reason: string | null = "unpaid"): Row => ({
  id, subdomain: id, public_status: "active", billing_status: "suspended", suspended_at: ago(days),
  grace_ends_at: null, disabled_reason,
});
const of = (id: string) => stores.find((s) => s.id === id)!;

beforeEach(() => {
  stores = [];
  steps = [];
  down = new Set();
  dbFails = false;
});

test("30 days suspended: the subscription stops first, then the site goes to the Trash", async () => {
  stores = [suspended("old", 31), suspended("recent", 29), suspended("policy", 60, "policy")];
  const result = await processBillingGraceAndLifecycle();
  assert.deepEqual(steps, ["stop:trash old", "trashed old"]);
  assert.equal(result.trashedAfterGrace, 1);
  assert.equal(of("recent").public_status, "active");
  assert.equal(of("policy").public_status, "active", "taken down by our team: not this job's business");
});

test("billing does not answer: that site stays as it is, the others go on, and the next run tries again", async () => {
  const log = console.error;
  console.error = () => {};
  try {
    stores = [suspended("stuck", 31), suspended("old", 31)];
    down.add("stuck");
    assert.equal((await processBillingGraceAndLifecycle()).trashedAfterGrace, 1);
    assert.deepEqual(steps, ["stop:trash old", "trashed old"]);
    assert.equal(of("stuck").public_status, "active");
    down.clear();
    dbFails = true;
    assert.equal((await processBillingGraceAndLifecycle()).trashedAfterGrace, 0);
    assert.equal(of("stuck").public_status, "active");
    dbFails = false;
    assert.equal((await processBillingGraceAndLifecycle()).trashedAfterGrace, 1);
    assert.equal(of("stuck").public_status, "trashed");
  } finally {
    console.error = log;
  }
});

test("a failed payment: open until the 7 days are over, then suspended", async () => {
  const due = (id: string, end: string): Row => ({ ...suspended(id, 0, null), billing_status: "past_due", suspended_at: null, grace_ends_at: end });
  stores = [due("over", ago(0.01)), due("inside", ago(-3))];
  assert.equal((await processBillingGraceAndLifecycle()).suspendedPastDue, 1);
  assert.equal(of("over").billing_status, "suspended");
  assert.equal(of("inside").billing_status, "past_due");
  assert.ok(!steps.some((s) => s.startsWith("stop")));
});
