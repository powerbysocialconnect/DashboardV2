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

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => ({ __mockAdmin: true }),
  },
});

mock.module("@/lib/bookings/payments", {
  namedExports: {
    sweepPendingBookingWork: async () => {
      sweepCalls += 1;
      return mockResult;
    },
  },
});

const { GET } = await import("../app/api/cron/bookings/route");

const originalCronSecret = process.env.CRON_SECRET;

beforeEach(() => {
  sweepCalls = 0;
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
  assert.deepEqual(body, { ok: true, ...mockResult });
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
