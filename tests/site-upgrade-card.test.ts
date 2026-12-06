import test from "node:test";
import assert from "node:assert/strict";

import { getSitePlanLabel, STORE_PLANS_URL } from "@/lib/themes/siteMode";

test("site plan label uses the plan's display name", () => {
  assert.equal(getSitePlanLabel({ current_plan_name: "starter-site" }), "Starter Site");
  assert.equal(getSitePlanLabel({ current_plan_name: "basic-site" }), "Entry Website");
});

test("site plan label falls back when the plan is unknown", () => {
  assert.equal(getSitePlanLabel({ current_plan_name: "not-a-plan" }), "Website");
  assert.equal(getSitePlanLabel(null), "Website");
});

test("store plans link points to the client dashboard", () => {
  assert.equal(STORE_PLANS_URL, "https://www.pixeocommerce.com/dashboard");
});
