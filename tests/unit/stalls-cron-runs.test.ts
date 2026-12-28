import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cronDeadline, drainQueue, isAuthorizedCronRequest, stockReconcileWindow } from "@/lib/stalls/cronRuns";
import { processStallGiftLifecycle } from "@/lib/stalls/giftLifecycle";

test("cron auth fails closed without CRON_SECRET and accepts only the exact bearer", () => {
  assert.equal(isAuthorizedCronRequest("Bearer x", undefined), false);
  assert.equal(isAuthorizedCronRequest("Bearer ", ""), false);
  assert.equal(isAuthorizedCronRequest("Bearer    ", "   "), false);
  assert.equal(isAuthorizedCronRequest(null, "s3cret"), false);
  assert.equal(isAuthorizedCronRequest("Bearer wrong!", "s3cret"), false);
  assert.equal(isAuthorizedCronRequest("s3cret", "s3cret"), false);
  assert.equal(isAuthorizedCronRequest("Bearer s3cret", "s3cret"), true);
  assert.equal(isAuthorizedCronRequest("Bearer s3cret", " s3cret\n"), true);
});

/** A fake queue: rows leave once handled successfully, failures stay, ordered by id. */
function fakeQueue(ids: number[], failing: Set<number>) {
  const remaining = new Set(ids);
  const seen: number[] = [];
  return {
    seen,
    remaining,
    fetchPage: async (offset: number, size: number) =>
      [...remaining].sort((a, b) => a - b).slice(offset, offset + size),
    handle: async (id: number) => {
      seen.push(id);
      if (failing.has(id)) return false;
      remaining.delete(id);
      return true;
    },
  };
}

test("drainQueue clears a backlog far larger than one page in a single daily run", async () => {
  const ids = Array.from({ length: 237 }, (_, i) => i + 1);
  const q = fakeQueue(ids, new Set());
  const res = await drainQueue({ pageSize: 50, deadlineMs: Infinity, ...q });
  assert.deepEqual(res, { handled: 237, stuck: 0, timedOut: false });
  assert.equal(q.remaining.size, 0);
});

test("drainQueue skips rows that keep failing instead of retrying them forever", async () => {
  const ids = Array.from({ length: 120 }, (_, i) => i + 1);
  const failing = new Set([1, 2, 3, 49, 50, 51, 99, 120]);
  const q = fakeQueue(ids, failing);
  const res = await drainQueue({ pageSize: 50, deadlineMs: Infinity, ...q });
  assert.equal(res.handled, 112);
  assert.equal(res.stuck, 8);
  assert.deepEqual([...q.remaining].sort((a, b) => a - b), [...failing].sort((a, b) => a - b));
  // Each row is tried exactly once per run.
  assert.equal(q.seen.length, 120);
  assert.equal(new Set(q.seen).size, 120);
});

test("drainQueue stops at the deadline and reports it, leaving the rest for the next run", async () => {
  let clock = 0;
  const q = fakeQueue(Array.from({ length: 100 }, (_, i) => i + 1), new Set());
  const res = await drainQueue({
    pageSize: 50,
    deadlineMs: 30,
    now: () => clock,
    fetchPage: q.fetchPage,
    handle: async (id) => {
      clock += 1;
      return q.handle(id);
    },
  });
  assert.equal(res.timedOut, true);
  assert.equal(res.handled, 30);
  assert.equal(q.remaining.size, 70);
});

test("cronDeadline leaves a safety margin before the function limit", () => {
  assert.equal(cronDeadline(1_000, 60), 1_000 + 50_000);
});

test("vercel.json schedules both Stalls crons once a day (Hobby-safe), payouts first", () => {
  const cfg = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as {
    crons?: Array<{ path: string; schedule: string }>;
  };
  const byPath = new Map((cfg.crons ?? []).map((c) => [c.path, c.schedule]));
  const payouts = byPath.get("/api/cron/stall-payouts");
  const gifts = byPath.get("/api/cron/stalls-gifts");
  assert.ok(payouts && gifts);
  for (const schedule of [payouts, gifts]) {
    const [min, hour, dom, mon, dow] = schedule.split(" ");
    assert.match(min, /^\d+$/);
    assert.match(hour, /^\d+$/);
    assert.deepEqual([dom, mon, dow], ["*", "*", "*"]);
  }
  const minutes = (s: string) => Number(s.split(" ")[1]) * 60 + Number(s.split(" ")[0]);
  assert.ok(minutes(gifts) > minutes(payouts));
});

test("stock reconcile window looks back 72h and skips orders touched in the last 10 minutes", () => {
  const start = Date.parse("2026-12-20T05:00:00.000Z");
  const w = stockReconcileWindow(start);
  assert.equal(w.createdAfterIso, "2026-12-17T05:00:00.000Z");
  assert.equal(w.updatedBeforeIso, "2026-12-20T04:50:00.000Z");
  const route = readFileSync("app/api/cron/stall-payouts/route.ts", "utf8");
  assert.match(route, /\.gte\("created_at", createdAfterIso\)\s*\.lt\("updated_at", updatedBeforeIso\)/);
});

/** Minimal chainable Supabase fake: records every query and answers via a resolver. */
type FakeQuery = { table: string; op: string; payload?: unknown; filters: Array<[string, string, unknown]>; range?: [number, number] };
function fakeAdmin(resolve: (q: FakeQuery) => { data: unknown; error: unknown }) {
  const log: FakeQuery[] = [];
  const builder = (table: string) => {
    const q: FakeQuery = { table, op: "select", filters: [] };
    log.push(q);
    const b: Record<string, unknown> = {};
    const chain = (name: string) => (...args: unknown[]) => {
      if (name === "update" || name === "insert") {
        q.op = name;
        q.payload = args[0];
      } else if (name === "range") {
        q.range = [args[0] as number, args[1] as number];
      } else if (!["select", "order", "maybeSingle"].includes(name)) {
        q.filters.push([name, String(args[0]), args[1]]);
      }
      return b;
    };
    for (const m of ["select", "update", "insert", "eq", "not", "is", "gt", "gte", "lt", "lte", "in", "order", "range", "maybeSingle"]) {
      b[m] = chain(m);
    }
    b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(resolve(q)).then(ok, bad);
    return b;
  };
  return { admin: { from: builder } as never, log };
}

test("gift expiry flip only touches a still-expired admin gift and skips one renewed meanwhile", async () => {
  const expired = { id: "s1", name: "Stall", current_plan_name: "stall-plus", gifted_until: "2026-12-01T00:00:00.000Z" };
  const { admin, log } = fakeAdmin((q) => {
    if (q.table === "stores" && q.op === "select") {
      const isWarn = q.filters.some(([m, col]) => m === "is" && col === "gift_expiry_warned_at");
      const rows = isWarn ? [] : [expired];
      const [from, to] = q.range ?? [0, 49];
      return { data: rows.slice(from, to + 1), error: null };
    }
    // The gift was renewed between the read and the flip: the guarded update matches no row.
    if (q.table === "stores" && q.op === "update") return { data: [], error: null };
    return { data: [], error: null };
  });

  const result = await processStallGiftLifecycle(admin);

  const flip = log.find((q) => q.table === "stores" && q.op === "update");
  assert.ok(flip, "flip was attempted");
  assert.deepEqual(
    flip.filters.filter(([m]) => m === "eq").map(([, col, v]) => [col, v]),
    [["id", "s1"], ["plan_source", "admin_gift"]]
  );
  assert.ok(flip.filters.some(([m, col]) => m === "lte" && col === "gifted_until"));
  assert.equal(result.expiredCount, 0);
  assert.equal(log.some((q) => q.table === "stall_admin_audit_log"), false, "no audit row for a renewed gift");
});

test("a gift that ends counts only the seller's own items: 6 samples and 8 own items all stay on Basic", async () => {
  const expired = { id: "s1", name: "Stall", owner_id: "o1", current_plan_name: "stall-plus", gifted_until: "2026-12-01T00:00:00.000Z" };
  const products = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `sample${i}`, is_demo: true })),
    ...Array.from({ length: 8 }, (_, i) => ({ id: `own${i}`, is_demo: false })),
  ];
  const { admin, log } = fakeAdmin((q) => {
    if (q.table === "stores" && q.op === "select") {
      const isWarn = q.filters.some(([m, col]) => m === "is" && col === "gift_expiry_warned_at");
      const [from, to] = q.range ?? [0, 49];
      return { data: (isWarn ? [] : [expired]).slice(from, to + 1), error: null };
    }
    if (q.table === "stores") return { data: [{ id: "s1" }], error: null };
    if (q.table === "products" && q.op === "select") {
      const demo = q.filters.find(([m, col]) => m === "eq" && col === "is_demo");
      return { data: products.filter((p) => !demo || p.is_demo === demo[2]), error: null };
    }
    return { data: [], error: null };
  });
  await processStallGiftLifecycle(admin);
  const writes = log.filter((q) => q.table === "products" && q.op === "update");
  assert.ok(log.some((q) => q.table === "products" && q.op === "select"), "the items were read");
  assert.deepEqual(writes.filter((q) => (q.payload as any).pinned === undefined), [], "nothing is hidden");
  assert.ok(writes.every((q) => q.filters.some(([m, col, v]) => m === "eq" && col === "is_demo" && v === false)), "samples are left alone");
});
