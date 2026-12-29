import test from "node:test";
import assert from "node:assert/strict";
import { checkProductLimit } from "@/lib/billing/enforcement";
import { checkPageLimit } from "@/lib/stores/ownerPages";
import {
  FAIR_USE_BANDWIDTH_GB,
  checkStorageLimit,
  computeUsageSummary,
  getAlertState,
  processDailyUsageAlerts,
} from "@/lib/billing/usage";

test("51st product on starter-store is blocked with plan_limit", async () => {
  const fakeSupabase = {
    from: () => ({
      select: () => ({
        eq: async () => ({ count: 50, error: null }),
      }),
    }),
  } as any;

  const res = await checkProductLimit(fakeSupabase, "store-1", "starter-store");
  assert.equal(res.allowed, false);
  assert.equal(res.code, "plan_limit");
  assert.equal(res.limit, 50);
  assert.equal(res.used, 50);
});

test("4th page on basic-site is blocked", () => {
  // Home + 2 extra pages = 3 pages total; creating a 4th (existingExtraPagesCount=2) is blocked
  const res = checkPageLimit("basic-site", 2);
  assert.equal(res.allowed, false);
  assert.equal(res.maxPages, 3);
  assert.equal(res.currentTotal, 3);
});

test("upload that would exceed 1 GB on starter-store returns 403 plan_limit", () => {
  const res = checkStorageLimit("starter-store", 1020, 6 * 1024 * 1024);
  assert.equal(res.allowed, false);
  if (!res.allowed) {
    assert.equal(res.status, 403);
    assert.equal(res.code, "plan_limit");
    assert.equal(res.limit, 1024);
  }
});

test("downgrade below usage does not delete anything and traffic pack applies to current month only", () => {
  const downgraded = computeUsageSummary({
    planSlug: "starter-store",
    productCount: 80,
    pageCount: 7,
    storageMb: 1200,
    estBandwidthBytes: 15 * 1024 * 1024 * 1024,
    extraBandwidthGb: 0,
  });
  assert.equal(downgraded.products.used, 80);
  assert.equal(downgraded.products.limit, 50);
  assert.equal(downgraded.products.alert, "limit");

  const withPack = computeUsageSummary({
    planSlug: "starter-store",
    productCount: 10,
    pageCount: 2,
    storageMb: 100,
    estBandwidthBytes: 20 * 1024 * 1024 * 1024,
    extraBandwidthGb: 25,
  });
  assert.equal(withPack.bandwidthGb.limit, 40);
  assert.equal(withPack.bandwidthGb.estimated, true);
  assert.equal(withPack.bandwidthGb.alert, "none");

  const nextMonthWithoutPack = computeUsageSummary({
    planSlug: "starter-store",
    productCount: 10,
    pageCount: 2,
    storageMb: 100,
    estBandwidthBytes: 15 * 1024 * 1024 * 1024,
    extraBandwidthGb: 0,
  });
  assert.equal(nextMonthWithoutPack.bandwidthGb.limit, 15);
  assert.equal(nextMonthWithoutPack.bandwidthGb.alert, "limit");
});

test("80% and 100% thresholds give warn and limit alerts", () => {
  assert.equal(getAlertState(39, 50), "none");
  assert.equal(getAlertState(40, 50), "warn");
  assert.equal(getAlertState(50, 50), "limit");
  assert.equal(getAlertState(100, null), "none");
});

function makeCronAdmin(opts: {
  stores: Array<{ id: string; owner_id: string; name: string; subdomain: string; current_plan_name: string }>;
  bandwidthBytes: number;
}) {
  const insertedAlertKeys = new Set<string>();
  const projectNotes: Array<Record<string, unknown>> = [];
  const storeEvents: Array<Record<string, unknown>> = [];

  const admin = {
    from(table: string) {
      if (table === "stores") {
        return {
          select: () => ({
            neq: () => ({
              limit: async () => ({ data: opts.stores, error: null }),
            }),
            eq: () => ({
              maybeSingle: async () => ({ data: opts.stores[0], error: null }),
            }),
          }),
        };
      }
      if (table === "products" || table === "store_pages") {
        return {
          select: () => ({
            // The product count also skips sample products with .not().
            eq: () => Object.assign(Promise.resolve({ count: 0, error: null }), { not: async () => ({ count: 0, error: null }) }),
          }),
        };
      }
      if (table === "store_usage_daily") {
        return {
          select: () => ({
            eq: () => ({
              gte: () => ({
                lt: async () => ({ data: [{ est_bytes: opts.bandwidthBytes }], error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "store_usage_credits") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === "store_usage_alerts") {
        return {
          upsert: (row: { idempotency_key: string }) => ({
            select: async () => {
              if (insertedAlertKeys.has(row.idempotency_key)) {
                return { data: [], error: null };
              }
              insertedAlertKeys.add(row.idempotency_key);
              return { data: [{ idempotency_key: row.idempotency_key }], error: null };
            },
          }),
        };
      }
      if (table === "project_notes") {
        return {
          insert: async (row: Record<string, unknown>) => {
            projectNotes.push(row);
            return { error: null };
          },
        };
      }
      if (table === "store_events") {
        return {
          insert: async (row: Record<string, unknown>) => {
            storeEvents.push(row);
            return { error: null };
          },
        };
      }
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
    storage: {
      from: () => ({
        list: async () => ({ data: [], error: null }),
      }),
    },
  } as any;

  return { admin, projectNotes, storeEvents, insertedAlertKeys };
}

test("Custom Store and Custom Site have unlimited bandwidth and downgrade to Pro restores 250 GB cap", () => {
  assert.equal(FAIR_USE_BANDWIDTH_GB, 2000);

  for (const planSlug of ["custom", "custom-site"]) {
    const summary = computeUsageSummary({
      planSlug,
      productCount: 0,
      pageCount: 1,
      storageMb: 100,
      estBandwidthBytes: 2500 * 1024 * 1024 * 1024,
    });
    assert.equal(summary.bandwidthGb.limit, null, planSlug);
    assert.equal(summary.bandwidthGb.alert, "none", planSlug);
    assert.equal(summary.bandwidthGb.used, 2500, planSlug);
  }

  const downgraded = computeUsageSummary({
    planSlug: "pro",
    productCount: 0,
    pageCount: 1,
    storageMb: 100,
    estBandwidthBytes: 300 * 1024 * 1024 * 1024,
  });
  assert.equal(downgraded.bandwidthGb.limit, 250);
  assert.equal(downgraded.bandwidthGb.alert, "limit");
});

test("Custom plans at 600 GB emit zero alerts; at 2500 GB emit one internal flag and zero project_notes", async () => {
  const now = new Date("2026-12-06T12:00:00Z");

  for (const planSlug of ["custom", "custom-site"]) {
    const low = makeCronAdmin({
      stores: [{ id: `s-${planSlug}-low`, owner_id: "u1", name: "Bespoke", subdomain: "bespoke", current_plan_name: planSlug }],
      bandwidthBytes: 600 * 1024 * 1024 * 1024,
    });
    const emailsLow: unknown[] = [];
    await processDailyUsageAlerts(low.admin, now, {
      sendAdminEmail: async (opts) => { emailsLow.push(opts); return { ok: true }; },
    });
    assert.equal(low.projectNotes.length, 0);
    assert.equal(low.storeEvents.length, 0);
    assert.equal(emailsLow.length, 0);

    const high = makeCronAdmin({
      stores: [{ id: `s-${planSlug}-high`, owner_id: "u1", name: "Bespoke", subdomain: "bespoke", current_plan_name: planSlug }],
      bandwidthBytes: 2500 * 1024 * 1024 * 1024,
    });
    const emailsHigh: unknown[] = [];
    await processDailyUsageAlerts(high.admin, now, {
      sendAdminEmail: async (opts) => { emailsHigh.push(opts); return { ok: true }; },
    });
    await processDailyUsageAlerts(high.admin, now, {
      sendAdminEmail: async (opts) => { emailsHigh.push(opts); return { ok: true }; },
    });

    assert.equal(high.projectNotes.length, 0);
    assert.equal(high.storeEvents.length, 1);
    assert.equal(high.storeEvents[0].event_type, "usage.admin_review");
    assert.equal(emailsHigh.length, 1);
  }
});

test("Pro at 150% sends customer 80%/100% notes and internal store_events flag without leaking manual review to project_notes", async () => {
  const now = new Date("2026-12-06T12:00:00Z");
  const { admin, projectNotes, storeEvents } = makeCronAdmin({
    stores: [{ id: "s-pro", owner_id: "u1", name: "ProShop", subdomain: "proshop", current_plan_name: "pro" }],
    bandwidthBytes: 375 * 1024 * 1024 * 1024,
  });
  const emails: unknown[] = [];
  await processDailyUsageAlerts(admin, now, {
    sendAdminEmail: async (opts) => { emails.push(opts); return { ok: true }; },
  });

  assert.equal(projectNotes.length, 2);
  for (const note of projectNotes) {
    assert.doesNotMatch(String(note.body), /manual review/i);
  }
  assert.equal(storeEvents.length, 1);
  assert.equal(storeEvents[0].event_type, "usage.admin_review");
  assert.equal(emails.length, 1);
});

test("the usage meter counts the owner's own products, not the samples", async () => {
  const { getStoreUsage } = await import("@/lib/billing/usage");
  const products = [...Array(6).fill({ is_demo: true }), ...Array(8).fill({ is_demo: false })];
  const answer = (table: string, filters: Array<[string, unknown, boolean?]> = []): any =>
    new Proxy({}, {
      get: (_t, name) => {
        if (name === "then") {
          const rows = table === "products" ? products.filter((p) => filters.every(([k, v, negate]) => !(k in p) || (negate ? p[k as "is_demo"] !== v : p[k as "is_demo"] === v))) : [];
          return (ok: any) => Promise.resolve({ data: [], count: rows.length, error: null }).then(ok);
        }
        return (key: string, opOrVal: unknown, value?: unknown) => answer(table, name === "eq" ? [...filters, [key, opOrVal, false]] : name === "not" && opOrVal === "is" ? [...filters, [key, value, true]] : filters);
      },
    });
  const usage: any = await getStoreUsage({ from: (t: string) => answer(t), rpc: async () => ({ data: 0, error: null }) } as any, "s1", new Date());
  assert.match(JSON.stringify(usage), /"products":(8|\{[^}]*8)/);
});
