import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_STALL_THEME_CATALOG,
  isCustomStallTheme,
  isVisibleInStallThemeShop,
  mergeStallThemeCatalog,
  resolveStallThemeAccess,
} from "@/lib/stalls/themeShop";
import { listAdminThemes } from "@/lib/themes/adminThemeList";
import { listDemoThemes, resolveDemoTheme } from "@/lib/stalls/demoStall";
import { getStallSetupThemes } from "@/lib/stalls/setupThemes";

const ALLOWED_STORE_ID = "9b5469b4-ddaf-4f41-b3de-b7ace2b74e54";
const OTHER_STORE_ID = "15c8b8be-4fc4-4207-9548-da80158417c0";
const THEME_CODE = "la-famous-boutique";

test("custom stall theme: allowed for the allow-listed store on any plan", () => {
  assert.equal(isCustomStallTheme(THEME_CODE), true);
  for (const tier of ["basic", "plus", "pro"] as const) {
    const access = resolveStallThemeAccess({
      tier,
      themeCode: THEME_CODE,
      catalog: DEFAULT_STALL_THEME_CATALOG,
      owned: new Set(),
      storeId: ALLOWED_STORE_ID,
    });
    assert.equal(access.allowed, true, `expected ${tier} allowed for allow-listed stall`);
  }
});

test("custom stall theme: refused for any other stall even on Pro or as currentCode", () => {
  for (const tier of ["basic", "plus", "pro"] as const) {
    const access = resolveStallThemeAccess({
      tier,
      themeCode: THEME_CODE,
      catalog: DEFAULT_STALL_THEME_CATALOG,
      owned: new Set([THEME_CODE]),
      currentCode: THEME_CODE,
      storeId: OTHER_STORE_ID,
    });
    assert.equal(access.allowed, false);
    assert.equal(access.state, "unknown");
  }
  const missingStore = resolveStallThemeAccess({
    tier: "pro",
    themeCode: THEME_CODE,
    catalog: DEFAULT_STALL_THEME_CATALOG,
    owned: new Set(),
  });
  assert.equal(missingStore.allowed, false);
  assert.equal(missingStore.state, "unknown");

  // DB catalog override cannot unlock a custom theme.
  const merged = mergeStallThemeCatalog([
    { theme_code: THEME_CODE, price_tier: "199", included_in_plus: true, pro_only: false },
  ]);
  assert.equal(merged[THEME_CODE].kind, "custom");
  const afterOverride = resolveStallThemeAccess({
    tier: "pro",
    themeCode: THEME_CODE,
    catalog: merged,
    owned: new Set(),
    storeId: OTHER_STORE_ID,
  });
  assert.equal(afterOverride.allowed, false);
});

test("custom stall theme: hidden from theme shop for other stalls, visible only to target stall", () => {
  const offer = DEFAULT_STALL_THEME_CATALOG[THEME_CODE];
  assert.equal(isVisibleInStallThemeShop(offer, OTHER_STORE_ID), false);
  assert.equal(isVisibleInStallThemeShop(offer, null), false);
  assert.equal(isVisibleInStallThemeShop(offer, ALLOWED_STORE_ID), true);
  assert.equal(isVisibleInStallThemeShop(offer, ALLOWED_STORE_ID.toUpperCase()), true);
});

test("custom stall theme: hidden from Templates, Try a theme demos, and stall setup themes", () => {
  const adminList = listAdminThemes([
    {
      id: "row-lfb",
      theme_code: THEME_CODE,
      name: "La Famous Boutique",
      description: null,
      thumbnail_url: null,
      preview_url: null,
      category: null,
      version: "1.0.0",
      is_system: false,
      is_active: true,
      required_plans: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as never,
  ]);
  assert.equal(adminList.some((t) => t.theme_code === THEME_CODE), false);

  assert.equal(listDemoThemes().some((t) => t.code === THEME_CODE), false);
  assert.equal(resolveDemoTheme(THEME_CODE), null);

  for (const plan of ["basic", "plus", "pro"] as const) {
    assert.equal(getStallSetupThemes(plan, { isAdmin: false }).some((t) => t.code === THEME_CODE), false);
    assert.equal(getStallSetupThemes(plan, { isAdmin: true }).some((t) => t.code === THEME_CODE), false);
  }
});
