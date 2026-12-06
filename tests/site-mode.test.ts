import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { getPlan, isRecognizedPlanName } from "@/lib/billing/plans";
import {
  filterOnboardingTasks,
  isCommerceHref,
  isSiteModeSkippedSection,
  isSiteModeStore,
  isSitePlanName,
} from "@/lib/themes/siteMode";
import { getOnboardingProgress } from "@/lib/stores/onboarding";
import { assertStoreCanSellWithDeps } from "@/lib/headless/storeGate";
import {
  getDashboardNavigation,
  isSiteModeHiddenDashboardPath,
} from "@/components/dashboard/dashboard-shell";

const repoRoot = path.resolve(import.meta.dirname, "..");

test("getPlan and isSitePlanName resolve site plans (including legacy names) with maxProducts === 0", () => {
  for (const slug of [
    "starter-site",
    "basic-site",
    "maintain-site",
    "maintenance-site",
    "pro-site",
    "custom-site",
    "🌿 Basic Site",
    "Starter Site",
  ]) {
    assert.equal(isRecognizedPlanName(slug), true, `${slug} should be recognized`);
    assert.equal(getPlan(slug).maxProducts, 0, `${slug} should have maxProducts === 0`);
    assert.equal(isSitePlanName(slug), true, `${slug} should be a site plan`);
  }

  for (const slug of [
    "launch-store",
    "starter-store",
    "premium-store",
    "pro-store",
    "Starter (Free Trial)",
  ]) {
    assert.equal(isRecognizedPlanName(slug), true, `${slug} should be recognized`);
    assert.notEqual(getPlan(slug).maxProducts, 0, `${slug} should not have maxProducts === 0`);
    assert.equal(isSitePlanName(slug), false, `${slug} should not be a site plan`);
  }
});

test("isSiteModeStore gives recognized current_plan_name precedence over branding.kind in both directions", () => {
  // Site -> Store upgrade: current_plan_name wins over stale branding.kind='site'
  assert.equal(
    isSiteModeStore({ branding: { kind: "site" }, current_plan_name: "starter-store" }),
    false
  );
  // Store -> Site downgrade: current_plan_name wins over branding.kind='store'
  assert.equal(
    isSiteModeStore({ branding: { kind: "store" }, current_plan_name: "basic-site" }),
    true
  );
  // Empty or unknown plan falls back to branding.kind
  assert.equal(isSiteModeStore({ branding: { kind: "site" }, current_plan_name: null }), true);
  assert.equal(isSiteModeStore({ branding: { kind: "site" }, current_plan_name: "mystery-tier" }), true);
  assert.equal(isSiteModeStore({ branding: {}, current_plan_name: null }), false);
  // Explicit maxProducts=0 or server-resolved isSiteMode boolean
  assert.equal(isSiteModeStore({ branding: {} }, { maxProducts: 0 }), true);
  assert.equal(isSiteModeStore({ isSiteMode: true }), true);
  assert.equal(isSiteModeStore(null), false);
});

test("isSiteModeSkippedSection and isCommerceHref identify catalog and checkout targets", () => {
  assert.equal(isSiteModeSkippedSection("featured_products"), true);
  assert.equal(isSiteModeSkippedSection("category_grid"), true);
  assert.equal(isSiteModeSkippedSection("hero"), false);
  assert.equal(isSiteModeSkippedSection("newsletter"), false);

  for (const href of [
    "/collections/all",
    "/store/demo/collections/summer",
    "/product/123",
    "/cart",
    "/checkout",
    "https://demo.pixeocommerce.com/checkout",
  ]) {
    assert.equal(isCommerceHref(href), true, `${href} should be a commerce href`);
  }

  for (const href of ["/", "/about", "/contact", "/store/demo/about", "https://example.com"]) {
    assert.equal(isCommerceHref(href), false, `${href} should not be a commerce href`);
  }
});

test("assertStoreCanSellWithDeps blocks site-mode stores with 403 and allows upgraded stores", async () => {
  const req = new Request("https://demo.pixeocommerce.com/api/headless/stores/store-1/checkout", {
    method: "POST",
  });

  const makeDeps = (storePatch: Record<string, unknown>) => ({
    loadStore: async () => ({
      id: "store-1",
      name: "Demo",
      subdomain: "demo",
      public_status: "active",
      billing_status: "active",
      is_disabled: false,
      grace_ends_at: null,
      custom_storefront_url: null,
      access_mode: "public",
      storefront_password_version: null,
      branding: null,
      current_plan_name: null,
      ...storePatch,
    }),
    getVerifiedDomains: async () => [],
    verifyToken: async () => false,
  });

  const siteRes = await assertStoreCanSellWithDeps(
    req,
    "store-1",
    makeDeps({ current_plan_name: "basic-site" })
  );
  assert.equal(siteRes.ok, false);
  if (!siteRes.ok) {
    assert.equal(siteRes.response.status, 403);
    const body = await siteRes.response.json();
    assert.equal(body.error.code, "SITE_MODE_CHECKOUT_DISABLED");
  }

  const upgradedRes = await assertStoreCanSellWithDeps(
    req,
    "store-1",
    makeDeps({ branding: { kind: "site" }, current_plan_name: "starter-store" })
  );
  assert.equal(upgradedRes.ok, true);
});

test("dashboard navigation and hidden path guard exclude commerce routes in site mode", () => {
  const siteNavHrefs = new Set(getDashboardNavigation(true).map((item) => item.href));
  assert.equal(siteNavHrefs.has("/dashboard"), true);
  assert.equal(siteNavHrefs.has("/dashboard/theme"), true);
  assert.equal(siteNavHrefs.has("/dashboard/messages"), true);
  assert.equal(siteNavHrefs.has("/dashboard/settings"), true);

  assert.equal(siteNavHrefs.has("/dashboard/products"), false);
  assert.equal(siteNavHrefs.has("/dashboard/orders"), false);
  assert.equal(siteNavHrefs.has("/dashboard/discounts"), false);

  assert.equal(isSiteModeHiddenDashboardPath("/dashboard/products"), true);
  assert.equal(isSiteModeHiddenDashboardPath("/dashboard/products/new"), true);
  assert.equal(isSiteModeHiddenDashboardPath("/dashboard/orders"), true);
  assert.equal(isSiteModeHiddenDashboardPath("/dashboard/discounts"), true);
  assert.equal(isSiteModeHiddenDashboardPath("/dashboard/settings/shipping"), true);
  assert.equal(isSiteModeHiddenDashboardPath("/dashboard/theme"), false);
  assert.equal(isSiteModeHiddenDashboardPath("/dashboard/settings"), false);
});

test("core and glowing headers and storefront routes wire site-mode guards", () => {
  for (const rel of ["themes/core/Header.tsx", "themes/glowing/Header.tsx"]) {
    const src = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    assert.match(src, /!isSiteMode/, `${rel} should guard search/bag with !isSiteMode`);
  }

  for (const rel of [
    "app/store/[subdomain]/cart/page.tsx",
    "app/store/[subdomain]/checkout/page.tsx",
    "app/store/[subdomain]/product/[id]/page.tsx",
    "app/store/[subdomain]/collections/[collection]/page.tsx",
    "app/store/[subdomain]/success/page.tsx",
  ]) {
    const src = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    assert.match(src, /access\.isSiteMode|isSiteModeStore\(access\.store\)/, `${rel} should check site mode`);
    assert.match(src, /notFound\(\)/, `${rel} should return 404 in site mode`);
  }
});

test("filterOnboardingTasks excludes commerce tasks and updates progress in site mode", () => {
  const sampleTasks = [
    { task_key: "add_logo", is_completed: true },
    { task_key: "add_products", is_completed: false },
    { task_key: "configure_theme", is_completed: true },
    { task_key: "set_shipping", is_completed: false },
    { task_key: "connect_payments", is_completed: false },
    { task_key: "add_store_info", is_completed: false },
    { task_key: "preview_store", is_completed: false },
    { task_key: "publish_store", is_completed: false },
  ] as any[];

  const storeFiltered = filterOnboardingTasks(sampleTasks, false);
  assert.equal(storeFiltered.length, 8);
  assert.deepEqual(getOnboardingProgress(storeFiltered), {
    total: 8,
    completed: 2,
    percentage: 25,
  });

  const siteFiltered = filterOnboardingTasks(sampleTasks, true);
  assert.deepEqual(
    siteFiltered.map((t) => t.task_key),
    ["add_logo", "configure_theme", "add_store_info", "preview_store", "publish_store"]
  );
  assert.deepEqual(getOnboardingProgress(siteFiltered), {
    total: 5,
    completed: 2,
    percentage: 40,
  });

  const settingsSrc = fs.readFileSync(path.join(repoRoot, "app/dashboard/settings/page.tsx"), "utf8");
  assert.match(settingsSrc, /!isSiteModeStore\(store\)/);
});
