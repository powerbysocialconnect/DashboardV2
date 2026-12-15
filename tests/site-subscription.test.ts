import test from "node:test";
import assert from "node:assert/strict";
import { siteSubscription, type SubscriptionFields } from "../lib/billing/siteSubscription";
import { resolveDomainOffer } from "../lib/domains/purchase";

const sub = (over: Partial<SubscriptionFields> = {}): SubscriptionFields => ({
  stripe_subscription_id: "sub_store",
  subscription_plan: "premium-store",
  subscription_status: "active",
  subscription_frequency: "yearly",
  ...over,
});
const offer = (s: ReturnType<typeof siteSubscription>) =>
  resolveDomainOffer({
    subscriptionPlan: s.plan,
    subscriptionStatus: s.status,
    subscriptionFrequency: s.frequency,
    subscriptionId: s.subscriptionId,
    purchases: [],
  }).state;

test("the second site's domain offer follows its own plan, not the account's yearly plan", () => {
  const account = sub();
  const monthly = sub({ stripe_subscription_id: "sub_site", subscription_plan: "basic-site", subscription_frequency: "monthly" });
  const website = siteSubscription({ sitePlan: "basic-site", billing: monthly, account, ownerSiteCount: 2 });
  assert.equal(website.subscriptionId, "sub_site");
  assert.equal(offer(website), "buy");
  const store = siteSubscription({ sitePlan: "premium-store", billing: sub(), account, ownerSiteCount: 2 });
  assert.equal(offer(store), "included");
});

test("a site of a two-site owner never borrows the account's subscription", () => {
  const given = siteSubscription({ sitePlan: "basic-site", billing: null, account: sub(), ownerSiteCount: 2 });
  assert.deepEqual(given, { plan: "basic-site", status: "active", frequency: null, subscriptionId: null });
  const none = siteSubscription({ sitePlan: null, billing: null, account: sub(), ownerSiteCount: 2 });
  assert.equal(none.plan, null);
  assert.equal(offer(none), "needs_plan");
});

test("an owner with one site keeps the account's subscription", () => {
  const one = siteSubscription({ sitePlan: "premium-store", billing: null, account: sub(), ownerSiteCount: 1 });
  assert.equal(one.subscriptionId, "sub_store");
  assert.equal(offer(one), "included");
  const launch = siteSubscription({ sitePlan: "launch-store", billing: null, account: null, ownerSiteCount: 1 });
  assert.equal(offer(launch), "needs_plan");
});

test("after a subscription ends, the site needs a plan unless our team gave it one", () => {
  const ended = sub({ subscription_status: "canceled" });
  assert.equal(offer(siteSubscription({ sitePlan: null, billing: ended, account: null, ownerSiteCount: 2 })), "needs_plan");
  assert.equal(offer(siteSubscription({ sitePlan: null, billing: null, account: ended, ownerSiteCount: 1 })), "needs_plan");
  const given = siteSubscription({ sitePlan: "custom-store", billing: ended, account: null, ownerSiteCount: 2 });
  assert.deepEqual([given.status, given.subscriptionId, offer(given)], ["active", null, "buy"]);
});
