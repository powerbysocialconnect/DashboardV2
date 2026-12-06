import test from "node:test";
import assert from "node:assert/strict";
import { getPlan, PLANS } from "@/lib/billing/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";

test("pricing v2 catalogue matches Global table caps and flags", () => {
  const expected = [
    { key: "basic-site", priceMonthly: 10, priceYearly: 100, maxProducts: 0, maxPages: 3, maxStorageMb: 1024, maxBandwidthGbMonthly: 15, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "starter", priceMonthly: 10, priceYearly: 100, maxProducts: 50, maxPages: 5, maxStorageMb: 1024, maxBandwidthGbMonthly: 15, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "growth-site", priceMonthly: 15, priceYearly: 150, maxProducts: 0, maxPages: null, maxStorageMb: 2048, maxBandwidthGbMonthly: 25, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "growth-store", priceMonthly: 15, priceYearly: 150, maxProducts: null, maxPages: null, maxStorageMb: 2048, maxBandwidthGbMonthly: 25, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "premium", priceMonthly: 20, priceYearly: 200, maxProducts: null, maxPages: null, maxStorageMb: 10240, maxBandwidthGbMonthly: 100, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "pro", priceMonthly: 40, priceYearly: 400, maxProducts: null, maxPages: null, maxStorageMb: 51200, maxBandwidthGbMonthly: 250, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "custom-site", priceMonthly: 179, priceYearly: 1718, maxProducts: 0, maxPages: null, maxStorageMb: 102400, maxBandwidthGbMonthly: null, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "custom", priceMonthly: 200, priceYearly: 2000, maxProducts: null, maxPages: null, maxStorageMb: 102400, maxBandwidthGbMonthly: null, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "starter-site", priceMonthly: 1, priceYearly: 1, maxProducts: null, maxPages: 5, maxStorageMb: 1024, maxBandwidthGbMonthly: 15, customDomain: false, includesDomainOnAnnual: false, sellable: false },
    { key: "launch", priceMonthly: 1, priceYearly: 1, maxProducts: null, maxPages: 5, maxStorageMb: 1024, maxBandwidthGbMonthly: 15, customDomain: false, includesDomainOnAnnual: false, sellable: true },
  ];

  for (const row of expected) {
    const plan = PLANS[row.key];
    assert.ok(plan, `Missing plan ${row.key}`);
    assert.equal(plan.transactionFeePercent, 0);
    assert.equal(plan.priceMonthly, row.priceMonthly);
    assert.equal(plan.priceYearly, row.priceYearly);
    assert.equal(plan.maxProducts, row.maxProducts);
    assert.equal(plan.maxPages, row.maxPages);
    assert.equal(plan.maxStorageMb, row.maxStorageMb);
    assert.equal(plan.maxBandwidthGbMonthly, row.maxBandwidthGbMonthly);
    assert.equal(plan.customDomain, row.customDomain);
    assert.equal(plan.includesDomainOnAnnual, row.includesDomainOnAnnual);
    assert.equal(plan.sellable, row.sellable);
  }
});

test("growth-store does not fall through to pro and growth-site is site mode", () => {
  assert.equal(getPlan("Growth Store").name, "growth-store");
  assert.equal(getPlan("growth-store").name, "growth-store");
  assert.equal(getPlan("Growth Website").name, "growth-site");
  assert.equal(isSiteModeStore({ current_plan_name: "growth-site" }), true);
  assert.equal(isSiteModeStore({ current_plan_name: "growth-store" }), false);
  assert.equal(PLANS["pro-site"].sellable, false);
  assert.equal(PLANS["maintenance-site"].sellable, false);
  assert.equal(PLANS.maintenance.sellable, false);
});
