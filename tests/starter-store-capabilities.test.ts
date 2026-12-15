import test from "node:test";
import assert from "node:assert/strict";
import { canUseTheme } from "@/lib/billing/plans";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { checkProductLimit } from "@/lib/billing/enforcement";
import { checkPageLimit } from "@/lib/stores/ownerPages";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { assertStoreCanSellWithDeps } from "@/lib/headless/storeGate";

function makeProductCountSupabase(count: number) {
  return {
    from(table: string) {
      assert.equal(table, "products");
      return {
        select: () => ({
          eq: async () => ({ count, error: null }),
        }),
      };
    },
  } as any;
}

test("Starter Store (starter-store) can do everything in its plan", async () => {
  const store = { id: "store-starter", current_plan_name: "starter-store" };
  const resolved = resolveStorePlan(store);
  assert.equal(resolved.slug, "starter-store");
  assert.ok(resolved.plan);

  // 1. Products create (up to 50)
  const underLimit = await checkProductLimit(makeProductCountSupabase(49), store.id, resolved.slug);
  assert.equal(underLimit.allowed, true);
  assert.equal(underLimit.maxAllowed, 50);
  const atLimit = await checkProductLimit(makeProductCountSupabase(50), store.id, resolved.slug);
  assert.equal(atLimit.allowed, false);
  assert.equal(atLimit.code, "plan_limit");

  // 2. Pages create (up to 5: home + 4 extra pages)
  assert.equal(checkPageLimit("starter-store", 3).allowed, true);
  assert.equal(checkPageLimit("starter-store", 4).allowed, false);

  // 3. Theme save with Free-tier themes (Core + Motion) and plan-locked Pro/Premium themes
  assert.equal(canUseTheme("starter-store", "core"), true);
  assert.equal(canUseTheme("starter-store", "motion"), true);
  assert.equal(canUseTheme("starter-store", "glowing"), false);
  assert.equal(canUseTheme("pro-store", "glowing"), true);
  assert.equal(canUseTheme("pro-store", "rosethimble"), true);
  assert.equal(canUseTheme("premium-store", "rosethimble"), true);
  // a store plan never opens a website theme
  assert.equal(canUseTheme("starter-store", "groundwork"), false);
  assert.equal(canUseTheme("pro-store", "groundwork"), false);

  // 4. Discounts, multiple images, section editing, remove branding, contact email, custom domain
  assert.equal(resolved.plan.features.discountCodes, true);
  assert.equal(resolved.plan.features.multipleImages, true);
  assert.equal(resolved.plan.features.sectionEditing, true);
  assert.equal(resolved.plan.features.removeBranding, true);
  assert.equal(resolved.plan.features.contactEmailNotify, true);
  assert.equal(resolved.plan.customDomain, true);
  assert.equal(resolved.plan.features.customDomain, true);

  // 5. Stripe Connect, shipping, orders (store mode, sellable)
  assert.equal(isSiteModeStore(store), false);
  assert.equal(resolved.plan.sellable, true);
  assert.equal(resolved.plan.maxOrdersPerMonth, null);
});

test("T7: Starter Site (starter-site) runs as a store with unlimited products and 5 pages, while Basic Site stays website-only", async () => {
  const starterSiteStore = { id: "store-driptonia", current_plan_name: "starter-site" };
  const resolvedStarterSite = resolveStorePlan(starterSiteStore);
  assert.equal(resolvedStarterSite.slug, "starter-site");
  assert.equal(resolvedStarterSite.plan?.maxProducts, null);
  assert.equal(resolvedStarterSite.plan?.maxPages, 5);
  assert.equal(isSiteModeStore(starterSiteStore), false);
  assert.equal(checkPageLimit("starter-site", 3).allowed, true);
  assert.equal(checkPageLimit("starter-site", 4).allowed, false);

  const productCheck = await checkProductLimit(makeProductCountSupabase(100), starterSiteStore.id, "starter-site");
  assert.equal(productCheck.allowed, true);

  const makeGateStore = (id: string, plan: string) => ({
    id,
    name: id,
    subdomain: id,
    public_status: "live",
    billing_status: "active",
    is_disabled: false,
    grace_ends_at: null,
    custom_storefront_url: null,
    access_mode: "public",
    storefront_password_version: 1,
    current_plan_name: plan,
  });

  const starterSellGate = await assertStoreCanSellWithDeps(
    new Request(`https://dashboard.pixeocommerce.com/api/headless/stores/${starterSiteStore.id}/checkout`, { method: "POST" }),
    starterSiteStore.id,
    {
      loadStore: async () => makeGateStore(starterSiteStore.id, "starter-site"),
      getVerifiedDomains: async () => [],
      verifyToken: async () => true,
    }
  );
  assert.equal(starterSellGate.ok, true);

  // Basic Site remains website-only (0 products, site mode, checkout blocked)
  const basicSiteStore = { id: "store-basic", current_plan_name: "basic-site" };
  const resolvedBasicSite = resolveStorePlan(basicSiteStore);
  assert.equal(resolvedBasicSite.slug, "basic-site");
  assert.equal(resolvedBasicSite.plan?.maxProducts, 0);
  assert.equal(isSiteModeStore(basicSiteStore), true);

  const basicSellGate = await assertStoreCanSellWithDeps(
    new Request(`https://dashboard.pixeocommerce.com/api/headless/stores/${basicSiteStore.id}/checkout`, { method: "POST" }),
    basicSiteStore.id,
    {
      loadStore: async () => makeGateStore(basicSiteStore.id, "basic-site"),
      getVerifiedDomains: async () => [],
      verifyToken: async () => true,
    }
  );
  assert.equal(basicSellGate.ok, false);
  if (!basicSellGate.ok) {
    assert.equal(basicSellGate.response.status, 403);
  }
});
