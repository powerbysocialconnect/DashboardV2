import test from "node:test";
import assert from "node:assert/strict";
import { normalizePlanSlug, resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { isSiteModeStore, shouldRedirectSiteModeCommercePage } from "@/lib/themes/siteMode";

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

test("every canonical store and site plan resolves with expected siteMode and maxProducts", () => {
  const matrix: Array<[string, boolean, number | null]> = [
    ["basic-site", true, 0],
    ["growth-site", true, 0],
    ["custom-site", true, 0],
    ["maintain-site", true, 0],
    ["pro-site", true, 0],
    ["launch-store", false, null],
    ["starter-site", false, null],
    ["starter-store", false, 50],
    ["growth-store", false, null],
    ["premium-store", false, null],
    ["maintain-store", false, null],
    ["pro-store", false, null],
    ["custom-store", false, null],
  ];

  for (const [slug, expectedSiteMode, expectedMaxProducts] of matrix) {
    const resolved = resolveStorePlan({ current_plan_name: slug });
    assert.equal(resolved.slug, slug, `${slug} slug`);
    assert.equal(resolved.plan?.maxProducts, expectedMaxProducts, `${slug} maxProducts`);
    assert.equal(isSiteModeStore({ current_plan_name: slug }), expectedSiteMode, `${slug} siteMode`);
  }

  assert.equal(
    shouldRedirectSiteModeCommercePage({ current_plan_name: "starter-site" }, { maxProducts: 0 }),
    true
  );
  assert.equal(
    shouldRedirectSiteModeCommercePage({ current_plan_name: "custom-site" }, null),
    true
  );
  assert.equal(
    shouldRedirectSiteModeCommercePage({ current_plan_name: "starter-store" }, { maxProducts: 50 }),
    false
  );
});
