import test from "node:test";
import assert from "node:assert/strict";
import { normalizePlanSlug, resolveStorePlan } from "@/lib/billing/resolveStorePlan";

test("normalizePlanSlug maps live text values, typos, and canonical slugs without silent fallback", () => {
  assert.equal(normalizePlanSlug("Premium Store"), "premium-store");
  assert.equal(normalizePlanSlug("Premuim Store"), "premium-store");
  assert.equal(normalizePlanSlug("starter-site"), "starter-site");
  assert.equal(normalizePlanSlug("Starter Site (Free Plan)"), "starter-site");
  assert.equal(normalizePlanSlug("Entry Online Store"), "starter-store");
  assert.equal(normalizePlanSlug("starter"), "starter-store");
  assert.equal(normalizePlanSlug("custom"), "custom-store");
  assert.equal(normalizePlanSlug("pixeowelcome"), null);
  assert.equal(normalizePlanSlug(""), null);
  assert.equal(normalizePlanSlug(null), null);
  assert.equal(normalizePlanSlug(undefined), null);
});

test("resolveStorePlan returns null slug and plan when store has no valid plan", () => {
  assert.deepEqual(resolveStorePlan(null), { slug: null, plan: null });
  assert.deepEqual(resolveStorePlan({ current_plan_name: null }), { slug: null, plan: null });
  assert.deepEqual(resolveStorePlan({ current_plan_name: "pixeowelcome" }), { slug: null, plan: null });

  const resolved = resolveStorePlan({ current_plan_name: "Premuim Store" });
  assert.equal(resolved.slug, "premium-store");
  assert.equal(resolved.plan?.displayName, "Premium Store");
  assert.equal(resolved.plan?.maxProducts, null);
});
