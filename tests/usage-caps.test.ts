import test from "node:test";
import assert from "node:assert/strict";
import { checkProductLimit } from "@/lib/billing/enforcement";
import { checkPageLimit } from "@/lib/stores/ownerPages";
import { checkStorageLimit, computeUsageSummary, getAlertState } from "@/lib/billing/usage";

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
