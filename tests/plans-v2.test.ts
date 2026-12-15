import test from "node:test";
import assert from "node:assert/strict";
import { getPlan, PLANS } from "@/lib/billing/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { WEBSITE_PLANS_LIVE } from "@/lib/billing/websitePlans";

/** Monthly and yearly price today, and on the 15 Dec 2026 price list once the website plans switch is on. */
const price = (today: [number, number], next: [number, number]) => {
  const [priceMonthly, priceYearly] = WEBSITE_PLANS_LIVE ? next : today;
  return { priceMonthly, priceYearly };
};

test("pricing v2 catalogue matches Global table caps and flags", () => {
  const expected = [
    { key: "basic-site", priceMonthly: 10, priceYearly: 100, maxProducts: 0, maxPages: 3, maxStorageMb: 1024, maxBandwidthGbMonthly: 15, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "starter", priceMonthly: 10, priceYearly: 100, maxProducts: 50, maxPages: 5, maxStorageMb: 1024, maxBandwidthGbMonthly: 15, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "growth-site", ...price([15, 150], [25, 250]), maxProducts: 0, maxPages: null, maxStorageMb: 2048, maxBandwidthGbMonthly: 25, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "growth-store", ...price([15, 150], [25, 250]), maxProducts: null, maxPages: null, maxStorageMb: 2048, maxBandwidthGbMonthly: 25, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "premium", ...price([20, 200], [40, 400]), maxProducts: null, maxPages: null, maxStorageMb: 10240, maxBandwidthGbMonthly: 100, customDomain: true, includesDomainOnAnnual: true, sellable: true },
    { key: "pro", ...price([40, 400], [50, 500]), maxProducts: null, maxPages: null, maxStorageMb: 51200, maxBandwidthGbMonthly: 250, customDomain: true, includesDomainOnAnnual: true, sellable: true },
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
  // Retired today, sold again once the website plans switch is on.
  for (const key of ["pro-site", "premium-site", "website-blog", "website-store-blog"]) {
    assert.equal(PLANS[key].sellable, WEBSITE_PLANS_LIVE, key);
  }
  assert.equal(PLANS["maintenance-site"].sellable, false);
  assert.equal(PLANS.maintenance.sellable, false);
});
