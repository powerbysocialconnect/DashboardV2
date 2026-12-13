import test from "node:test";
import assert from "node:assert/strict";
import { parsePurchasableDomain, resolveDomainOffer } from "../lib/domains/purchase";

const monthly = {
  subscriptionPlan: "starter-store",
  subscriptionStatus: "active",
  subscriptionFrequency: "monthly",
  purchases: [],
};

test("monthly paid plans are offered the domain add-on", () => {
  assert.deepEqual(resolveDomainOffer(monthly), { state: "buy" });
  assert.deepEqual(resolveDomainOffer({ ...monthly, subscriptionPlan: "Growth" }), { state: "buy" });
});

test("yearly plans are never charged", () => {
  const yearly = { ...monthly, subscriptionFrequency: "yearly" };
  assert.deepEqual(resolveDomainOffer(yearly), { state: "included" });
  assert.deepEqual(resolveDomainOffer({ ...yearly, includedRequest: "mine.com" }), {
    state: "requested",
    domain: "mine.com",
  });
});

test("a subscription with no recorded period is checked, not charged", () => {
  const unknown = { ...monthly, subscriptionFrequency: null, subscriptionId: "sub_1" };
  assert.deepEqual(resolveDomainOffer(unknown), { state: "check_plan" });
  assert.deepEqual(resolveDomainOffer({ ...unknown, subscriptionId: null }), { state: "buy" });
});

test("free, one-off, ended and missing subscriptions need a plan", () => {
  for (const plan of [null, "launch-store", "starter-site"]) {
    assert.equal(resolveDomainOffer({ ...monthly, subscriptionPlan: plan }).state, "needs_plan");
  }
  assert.equal(resolveDomainOffer({ ...monthly, subscriptionStatus: "canceled" }).state, "needs_plan");
});

test("a paid domain is shown instead of charging again", () => {
  const row = (status: string, details = {}) => ({ id: "p1", status, details });
  assert.deepEqual(resolveDomainOffer({ ...monthly, purchases: [row("awaiting_details")] }), {
    state: "awaiting_name",
    purchaseId: "p1",
  });
  assert.deepEqual(resolveDomainOffer({ ...monthly, purchases: [row("paid", { domain: "mine.co.uk" })] }), {
    state: "requested",
    domain: "mine.co.uk",
  });
  assert.equal(resolveDomainOffer({ ...monthly, purchases: [row("refunded")] }).state, "buy");
});

test("only endings the flat price covers are accepted", () => {
  assert.deepEqual(parsePurchasableDomain(" https://www.MyShop.co.uk/page "), { domain: "myshop.co.uk" });
  for (const bad of ["", "myshop", "myshop.ai", "my shop.com", "a.b.com", "-x.com"]) {
    assert.ok("error" in parsePurchasableDomain(bad), bad);
  }
});
