import assert from "node:assert/strict";
import test from "node:test";
import {
  STORE_PLAN_OFFERS,
  formatGbp,
  highlightedOfferKey,
  offerAction,
  accountBillingUrl,
  planChangeUrl,
  resolveCurrentStorePlan,
} from "../lib/billing/storePlanOffers";
import { WEBSITE_PLANS_LIVE } from "../lib/billing/websitePlans";

const offer = (key: string) => STORE_PLAN_OFFERS.find((o) => o.key === key)!;

test("no plan is shown as no plan, never as Starter", () => {
  for (const value of [null, undefined, "", "  "]) {
    const current = resolveCurrentStorePlan(value);
    assert.equal(current.label, null);
    assert.equal(offerAction(current, offer("starter")), "choose");
  }
});

test("stored plan names map to the right card", () => {
  assert.equal(resolveCurrentStorePlan("starter-store").key, "starter");
  assert.equal(resolveCurrentStorePlan("Premium Store").key, "premium");
  assert.equal(resolveCurrentStorePlan("premium-store").key, "premium");
  assert.equal(resolveCurrentStorePlan("Pro Store").key, "pro");
  assert.equal(resolveCurrentStorePlan("custom-store").key, "custom");
  assert.equal(resolveCurrentStorePlan("maintain-store").label, "Store Maintenance");
  assert.equal(resolveCurrentStorePlan("launch-store").label, "Launch Store");
  assert.equal(resolveCurrentStorePlan("growth-store").key, "growth");
});

test("higher plans upgrade, lower plans switch, own plan is current", () => {
  const starter = resolveCurrentStorePlan("starter-store");
  assert.equal(offerAction(starter, offer("starter")), "current");
  assert.equal(offerAction(starter, offer("premium")), "upgrade");
  const pro = resolveCurrentStorePlan("pro-store");
  assert.equal(offerAction(pro, offer("premium")), "switch");
  assert.equal(offerAction(pro, offer("custom")), "upgrade");
  const growth = resolveCurrentStorePlan("growth-store");
  assert.equal(offerAction(growth, offer("growth")), "current");
  assert.equal(offerAction(growth, offer("starter")), "switch");
  assert.equal(offerAction(growth, offer("premium")), "upgrade");
  const launch = resolveCurrentStorePlan("launch-store");
  assert.equal(offerAction(launch, offer("starter")), "upgrade");
  const maintenance = resolveCurrentStorePlan("maintain-store");
  assert.equal(offerAction(maintenance, offer("premium")), "switch");
});

test("upgrade links open pixeocommerce.com Change plan with that plan", () => {
  assert.equal(
    planChangeUrl("premium-store"),
    "https://www.pixeocommerce.com/dashboard?tab=billing&change=premium-store"
  );
  assert.equal(
    planChangeUrl("premium-store", "site-1"),
    "https://www.pixeocommerce.com/dashboard?tab=billing&site=site-1&change=premium-store"
  );
  assert.equal(accountBillingUrl("site-1"), "https://www.pixeocommerce.com/dashboard?tab=billing&site=site-1");
  // With the website plans switch on, Website + Store + Blog is also offered to stores.
  const bundles = STORE_PLAN_OFFERS.filter((o) => !/-store$/.test(o.checkoutSlug)).map((o) => o.checkoutSlug);
  assert.deepEqual(bundles, WEBSITE_PLANS_LIVE ? ["website-store-blog"] : []);
});

test("theme lock hand-off highlights a plan that can be bought", () => {
  assert.equal(highlightedOfferKey("premium"), "premium");
  assert.equal(highlightedOfferKey("growth"), "growth");
  assert.equal(highlightedOfferKey("growth-store"), "growth");
  assert.equal(highlightedOfferKey("pro-store"), "pro");
  assert.equal(highlightedOfferKey("nonsense"), null);
  assert.equal(highlightedOfferKey(null), null);
});

test("offers match pixeocommerce.com/pricing", () => {
  assert.deepEqual(
    STORE_PLAN_OFFERS.map((o) => [o.name, o.priceMonthly, o.priceYearly]),
    WEBSITE_PLANS_LIVE ? [
      ["Entry Online Store", 10, 100],
      ["Growth Store", 25, 250],
      ["Premium Store", 40, 400],
      ["Pro Store", 50, 500],
      ["Website + Store + Blog", 89, 890],
      ["Custom Store", 200, 2000],
    ] : [
      ["Entry Online Store", 10, 100],
      ["Growth Store", 15, 150],
      ["Premium Store", 20, 200],
      ["Pro Store", 40, 400],
      ["Custom Store", 200, 2000],
    ]
  );
  assert.ok(offer("premium").features.includes("Unlimited products"));
  assert.ok(!offer("premium").features.some((f) => /100 products/.test(f)));
  assert.ok(!STORE_PLAN_OFFERS.some((o) => o.checkoutSlug === "maintain-store"));
});

test("prices read like money", () => {
  assert.equal(formatGbp(10), "£10");
  assert.equal(formatGbp(14.99), "£14.99");
  assert.equal(formatGbp(2000), "£2,000");
});
