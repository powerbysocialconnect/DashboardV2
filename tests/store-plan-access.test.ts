import test from "node:test";
import assert from "node:assert/strict";
import { checkProductLimit, getStoreEntitlements } from "../lib/billing/enforcement";
import { hasNoProductPlan, isSitePlanName, shouldRedirectSiteModeCommercePage } from "../lib/themes/siteMode";

type Fake = { rpcRow?: unknown; override?: string | null; products?: number };

/** rpcRow missing = get_store_entitlements unavailable, so the JS fallback runs. */
function fakeSupabase({ rpcRow, override = null, products = 0 }: Fake) {
  return {
    rpc: async (name: string) => {
      if (name === "get_active_admin_plan_override") {
        return { data: override ? [{ plan_slug: override }] : [], error: null };
      }
      return rpcRow ? { data: [rpcRow], error: null } : { data: null, error: { message: "no function" } };
    },
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "stores"
            ? { maybeSingle: async () => ({ data: { owner_id: "owner" } }) }
            : Promise.resolve({ count: products }),
      }),
    }),
  } as never;
}

const load = (fake: Fake, storePlan: string | null = null) => getStoreEntitlements(fakeSupabase(fake), "s", storePlan);
const redirects = (storePlan: string | null, ent: { planSlug: string; maxProducts: number | null }) =>
  shouldRedirectSiteModeCommercePage({ current_plan_name: storePlan, branding: { kind: "site" } }, ent);

test("no plan: the owner stays on products, sees the message and cannot save", async () => {
  for (const fake of [{ rpcRow: { plan_slug: null, max_products: 0, current_products: 0 } }, {}]) {
    const ent = await load(fake);
    assert.equal(ent.maxProducts, 0);
    assert.equal(ent.isAtLimit, true);
    assert.equal(hasNoProductPlan(ent), true);
    assert.equal(redirects(null, ent), false);
  }
  assert.equal(isSitePlanName(""), false);
});

test("unknown DB plan_slug keeps the database limit (null unlimited and numbered cap)", async () => {
  const unlimited = await load({
    rpcRow: { plan_slug: "starter-complete", max_products: null, current_products: 12 },
  });
  assert.equal(unlimited.maxProducts, null);
  assert.equal(unlimited.remaining, null);
  assert.equal(unlimited.isAtLimit, false);
  assert.equal(unlimited.planSlug, "starter-complete");

  const capped = await load({
    rpcRow: { plan_slug: "legacy-25-plan", max_products: 25, current_products: 10 },
  });
  assert.equal(capped.maxProducts, 25);
  assert.equal(capped.remaining, 15);
  assert.equal(capped.isAtLimit, false);
  assert.equal(capped.planSlug, "legacy-25-plan");
});

test("a plan set in admin unlocks products", async () => {
  const ent = await load({}, "starter-store");
  assert.equal(ent.maxProducts, 50);
  assert.equal(ent.isAtLimit, false);
  assert.equal(hasNoProductPlan(ent), false);
  assert.equal(redirects("starter-store", ent), false);
});

test("an active admin override comes before the store's own plan", async () => {
  const noStorePlan = await load({ override: "starter-store" });
  assert.equal(noStorePlan.planSlug, "starter-store");
  assert.equal(noStorePlan.isAtLimit, false);
  assert.equal(hasNoProductPlan(noStorePlan), false);

  const overSite = await load({ override: "premium-store" }, "basic-site");
  assert.equal(overSite.maxProducts, null);
  assert.equal(redirects("basic-site", overSite), false);
});

test("a website plan keeps its site behaviour", async () => {
  const ent = await load({}, "basic-site");
  assert.equal(ent.maxProducts, 0);
  assert.equal(hasNoProductPlan(ent), false);
  assert.equal(redirects("basic-site", ent), true);
  assert.equal(isSitePlanName(ent.planSlug), true);
});

test("the product limit check follows the same four cases", async () => {
  const check = (fake: Fake, storePlan: string | null) => checkProductLimit(fakeSupabase(fake), "s", storePlan);
  assert.equal((await check({}, null)).allowed, false);
  assert.equal((await check({}, "starter-store")).allowed, true);
  assert.equal((await check({ override: "starter-store" }, null)).allowed, true);
  assert.equal((await check({}, "basic-site")).allowed, false);
});
