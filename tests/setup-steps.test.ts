import test from "node:test";
import assert from "node:assert/strict";
import { buildSetupSteps } from "@/lib/dashboard/setupSteps";

const empty = { productCount: 0, hasLogo: false, pageCount: 0, menuItemCount: 0, paymentsConnected: false, hasShipping: false, hasDomain: false, isLive: false };

test("a new store has five steps and none are ticked", () => {
  const steps = buildSetupSteps(empty);
  assert.equal(steps.length, 5);
  assert.ok(steps.every((s) => !s.done));
  assert.equal(steps[0].href, "/dashboard/products/new");
});

test("steps tick from real data and deep-link onward", () => {
  const steps = buildSetupSteps({ ...empty, productCount: 2, hasLogo: true, pageCount: 3, menuItemCount: 0 });
  assert.equal(steps[0].done, true);
  assert.equal(steps[1].done, true);
  assert.equal(steps[2].done, false, "pages need a menu item too");
  assert.equal(steps[2].href, "/dashboard/navigation");
});

test("going live needs a domain and a live store", () => {
  assert.equal(buildSetupSteps({ ...empty, hasDomain: true })[4].done, false);
  assert.equal(buildSetupSteps({ ...empty, hasDomain: true, isLive: true })[4].done, true);
});
