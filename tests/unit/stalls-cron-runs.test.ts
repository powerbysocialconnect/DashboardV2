import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cronDeadline, drainQueue, isAuthorizedCronRequest } from "@/lib/stalls/cronRuns";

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
