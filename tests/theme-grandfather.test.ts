import test from "node:test";
import assert from "node:assert/strict";
import {
  loadStoreThemeEditorPayload,
  publishStoreThemeDraftPayload,
  saveStoreThemeDraftPayload,
  saveStoreThemeEditorPayload,
} from "@/lib/themes/themeConfigService";
import { resetThemePlanRequirementsCache } from "@/lib/billing/themePlanRequirements";
import {
  PLANS,
  defaultThemeCodeForPlan,
  getPlanLane,
  getThemeAccess,
  isHeadlessStore,
  isThemeShownForPlan,
} from "@/lib/billing/plans";
import { WEBSITE_PLANS_LIVE } from "@/lib/billing/websitePlans";

/**
 * Founder decisions, 15 Dec 2026:
 *  - a site keeps editing, saving and publishing the theme it already uses, even in the other lane;
 *  - it cannot switch TO another theme of the lane its plan does not open;
 *  - the picker hides other-lane themes (except the current one);
 *  - headless / custom stores render no PixeoCommerce theme, so the lane rule never blocks them.
 */

type Row = Record<string, unknown>;

function fakeAdmin(opts: { plan: string; savedTheme: string | null; customStorefrontUrl?: string | null }) {
  const store: Row = {
    id: "store-1",
    name: "Demo",
    owner_id: "user-1",
    subdomain: "demo",
    logo_url: null,
    current_plan_name: opts.plan,
    public_status: "live",
    custom_storefront_url: opts.customStorefrontUrl ?? null,
  };
  const config: Row | null = opts.savedTheme === null ? null : {
    id: "cfg-1",
    store_id: "store-1",
    theme_code: opts.savedTheme,
    theme_settings: null,
    homepage_layout: [],
    draft_theme_code: opts.savedTheme,
    draft_theme_settings: { themeCode: opts.savedTheme, tokens: {}, sections: {}, sectionOrder: [] },
  };
  function query(table: string) {
    const single = () => {
      if (table === "stores") return { data: store, error: null };
      if (table === "store_theme_configs") return { data: config, error: null };
      return { data: null, error: null };
    };
    const chain: any = {
      eq: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => single(),
      single: async () => single(),
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return chain;
  }
  return {
    rpc: async () => ({ data: null, error: null }),
    from(table: string) {
      return {
        select: () => query(table),
        update: () => ({ eq: async () => ({ error: null }) }),
        insert: async () => ({ error: null }),
      };
    },
  } as any;
}

const base = { storeId: "store-1", actorUserId: "user-1", isAdmin: false, tokens: {}, sections: {} };

async function save(plan: string, savedTheme: string, themeCode: string, customStorefrontUrl?: string) {
  resetThemePlanRequirementsCache();
  return saveStoreThemeEditorPayload(fakeAdmin({ plan, savedTheme, customStorefrontUrl }), { ...base, themeCode });
}
async function draft(plan: string, savedTheme: string, themeCode: string, customStorefrontUrl?: string) {
  resetThemePlanRequirementsCache();
  return saveStoreThemeDraftPayload(fakeAdmin({ plan, savedTheme, customStorefrontUrl }), { ...base, themeCode });
}
async function publish(plan: string, savedTheme: string, themeCode: string, customStorefrontUrl?: string) {
  resetThemePlanRequirementsCache();
  return publishStoreThemeDraftPayload(fakeAdmin({ plan, savedTheme, customStorefrontUrl }), {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: false,
    body: { themeCode, tokens: {}, sections: {} },
  });
}

test("grandfather: basic-site on motion keeps saving motion, cannot switch to another store theme", async () => {
  assert.equal((await save("basic-site", "motion", "motion")).ok, true);
  const other = await save("basic-site", "motion", "glowing");
  assert.equal(other.ok, false);
  if (!other.ok) assert.equal(other.status, 403);
  assert.equal((await save("basic-site", "motion", "groundwork")).ok, true, "can switch to an in-lane theme");
});

test("grandfather: drafts follow the same rule", async () => {
  assert.equal((await draft("basic-site", "motion", "motion")).ok, true);
  const other = await draft("basic-site", "motion", "glowing");
  assert.equal(other.ok, false);
  if (!other.ok) assert.equal(other.status, 403);
  assert.equal((await draft("basic-site", "motion", "groundwork")).ok, true);
});

test("grandfather: publishing follows the same rule", async () => {
  assert.equal((await publish("basic-site", "motion", "motion")).ok, true);
  const other = await publish("basic-site", "motion", "glowing");
  assert.equal(other.ok, false);
  if (!other.ok) assert.equal(other.status, 403);
});

test("grandfather: a store plan on a website theme keeps it, cannot pick another website theme", () => {
  assert.equal(getThemeAccess("growth-store", "groundwork", undefined, true, "groundwork").allowed, true);
  assert.equal(getThemeAccess("growth-store", "groundwork", undefined, true, "core").allowed, false);
  // the old portfolio code is the same theme as groundwork
  assert.equal(getThemeAccess("growth-store", "groundwork", undefined, true, "portfolio").allowed, true);
  assert.equal(getThemeAccess("growth-store", "groundwork", undefined, true, "portfolio").grandfathered, true);
  // grandfathering never lifts a plan-tier lock inside the lane
  assert.equal(getThemeAccess("launch", "glowing", undefined, false, "glowing").allowed, false);
});

test("picker hides other-lane themes, keeps the current one", () => {
  // website plan: store themes hidden, website theme shown
  assert.equal(isThemeShownForPlan("growth-site", "glowing", false, "groundwork"), false);
  assert.equal(isThemeShownForPlan("growth-site", "groundwork", true, "groundwork"), true);
  // store plan: website themes hidden
  assert.equal(isThemeShownForPlan("growth-store", "groundwork", true, "core"), false);
  assert.equal(isThemeShownForPlan("growth-store", "glowing", false, "core"), true);
  // locked themes of the same lane stay visible (they show an upgrade chip)
  assert.equal(isThemeShownForPlan("launch", "beauty-klub", false, "core"), true);
  // both-lane plans see everything
  for (const t of [["glowing", false], ["groundwork", true]] as const) {
    assert.equal(isThemeShownForPlan("website-store-blog", t[0], t[1], "core"), true);
    assert.equal(isThemeShownForPlan("custom", t[0], t[1], "core"), true);
  }
  // the grandfathered current theme still shows
  assert.equal(isThemeShownForPlan("basic-site", "motion", false, "motion"), true);
  assert.equal(isThemeShownForPlan("basic-site", "motion", false, "groundwork"), false);
});

test("headless store: the lane rule never blocks save, draft, publish or the editor lock", async () => {
  const url = "https://driptonia.example";
  assert.equal(isHeadlessStore({ custom_storefront_url: url }), true);
  assert.equal(isHeadlessStore({ custom_storefront_url: "  " }), false);
  assert.equal(isHeadlessStore({ custom_storefront_url: null }), false);

  // a website-lane plan on a store theme, and switching to another store theme in the same lane tier
  assert.equal((await save("basic-site", "core", "motion", url)).ok, true);
  assert.equal((await draft("basic-site", "core", "motion", url)).ok, true);
  assert.equal((await publish("basic-site", "core", "motion", url)).ok, true);
  // the same save is refused for a normal themed website
  assert.equal((await save("basic-site", "core", "motion")).ok, false);

  // plan-tier checks behave as before: the lane is ignored, the tier is not
  assert.equal((await save("basic-site", "core", "glowing", url)).ok, false);
  assert.equal(getThemeAccess("basic-site", "motion", undefined, false, "core", true).allowed, true);
  assert.equal(getThemeAccess("launch", "groundwork", undefined, true, "core", true).allowed, true);

  // the editor payload tells the editor the store is headless and unlocks accordingly
  resetThemePlanRequirementsCache();
  const payload = await loadStoreThemeEditorPayload(
    fakeAdmin({ plan: "basic-site", savedTheme: "core", customStorefrontUrl: url }),
    "store-1"
  );
  assert.ok(payload);
  assert.equal(payload.headless, true);
  assert.equal(payload.themeAccess.motion.allowed, true);
  assert.equal(isThemeShownForPlan("basic-site", "motion", false, "core", true), true);
});

test("a website with no saved theme row starts on groundwork, and saving it is allowed", async () => {
  for (const plan of ["starter-site", "basic-site", "growth-site", "pro-site", "website-blog"]) {
    resetThemePlanRequirementsCache();
    const admin = fakeAdmin({ plan, savedTheme: null });
    const payload = await loadStoreThemeEditorPayload(admin, "store-1");
    assert.ok(payload);
    assert.equal(payload.themeCode, "groundwork", plan);
    assert.equal((await save(plan, null as any, "groundwork")).ok, true, `save groundwork ${plan}`);
    assert.equal((await draft(plan, null as any, "groundwork")).ok, true, `draft groundwork ${plan}`);
  }
  // Core is a store-lane theme: it is not grandfathered for a website with no row
  const core = await save("basic-site", null as any, "core");
  assert.equal(core.ok, false);
  if (!core.ok) assert.equal(core.status, 403);
  assert.equal(getThemeAccess("basic-site", "core", undefined, false, undefined).allowed, false);
});

test("a store with no saved theme row still starts on core", async () => {
  for (const plan of ["launch", "growth-store", "premium", "website-store-blog", "custom"]) {
    resetThemePlanRequirementsCache();
    const payload = await loadStoreThemeEditorPayload(fakeAdmin({ plan, savedTheme: null }), "store-1");
    assert.ok(payload);
    assert.equal(payload.themeCode, plan === "website-store-blog" || plan === "custom" ? "core" : "core", plan);
    assert.equal((await save(plan, null as any, "core")).ok, true, plan);
  }
});

test("default theme follows the plan's lane for every plan", () => {
  for (const plan of Object.values(PLANS)) {
    const lane = getPlanLane(plan.name);
    const want = lane === "website" || plan.name === "starter-site" ? "groundwork" : "core";
    assert.equal(defaultThemeCodeForPlan(plan.name), want, plan.name);
  }
});

test("the website lock text names Pro Website with the plans switch on, Pro Site off", () => {
  const access = getThemeAccess("basic-site", "groundwork", { source: "template", plans: ["pro-site"] } as any, true);
  assert.equal(access.allowed, false);
  assert.equal(access.requiredPlan, WEBSITE_PLANS_LIVE ? "Pro Website" : "Pro Site");
});
