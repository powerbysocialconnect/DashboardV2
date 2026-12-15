import test from "node:test";
import assert from "node:assert/strict";
import {
  loadStoreThemeEditorPayload,
  saveStoreThemeEditorPayload,
} from "@/lib/themes/themeConfigService";
import {
  editorThemeAccess,
  resetThemePlanRequirementsCache,
} from "@/lib/billing/themePlanRequirements";

/**
 * The merchant editor lock (themeAccess from the config GET) and the save route
 * must give the same answer, both read from templates.required_subscription_plans.
 */

type Row = Record<string, unknown>;

function fakeAdmin(planName: string, templates: Row[] | "error") {
  const store: Row = {
    id: "store-1",
    name: "Demo",
    owner_id: "user-1",
    subdomain: "demo",
    logo_url: null,
    current_plan_name: planName,
    public_status: "live",
  };
  const config: Row = {
    id: "cfg-1",
    store_id: "store-1",
    theme_code: "core",
    theme_settings: null,
    homepage_layout: [],
  };

  // A chainable query that resolves to a list, or to one row via maybeSingle().
  function query(table: string) {
    const list = (): { data: Row[] | null; error: unknown } => {
      if (table === "templates") {
        return templates === "error"
          ? { data: null, error: { message: "boom" } }
          : { data: templates, error: null };
      }
      return { data: [], error: null };
    };
    const single = (): { data: Row | null; error: null } => {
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
        Promise.resolve(list()).then(resolve, reject),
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

const BEAUTY_KLUB_ROW = {
  name: "Beauty Klub",
  required_subscription_plans: ["premium-store", "pro-store"],
};

async function editorAndSave(planName: string, templates: Row[] | "error") {
  resetThemePlanRequirementsCache();
  const admin = fakeAdmin(planName, templates);
  const payload = await loadStoreThemeEditorPayload(admin, "store-1");
  assert.ok(payload, "payload loads");
  const lock = editorThemeAccess(payload.themeAccess, payload.planSlug, "beauty-klub");
  const save = await saveStoreThemeEditorPayload(admin, {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: false,
    themeCode: "beauty-klub",
    tokens: {},
    sections: {},
  });
  return { payload, lock, save };
}

test("Beauty Klub on growth: editor locks it and the save route refuses it with the same plan", async () => {
  const { payload, lock, save } = await editorAndSave("growth-store", [BEAUTY_KLUB_ROW]);
  assert.equal(lock.allowed, false);
  assert.equal(lock.requiredPlan, "Premium Store");
  assert.equal(payload.themePlans["beauty-klub"], "Premium Store");
  assert.equal(save.ok, false);
  if (!save.ok) {
    assert.equal(save.status, 403);
    assert.equal(save.requiresUpgrade, true);
    assert.equal(save.requiredPlan, lock.requiredPlan);
  }
});

test("Beauty Klub on premium: editor unlocks it and the save route accepts it", async () => {
  const { lock, save } = await editorAndSave("premium-store", [BEAUTY_KLUB_ROW]);
  assert.equal(lock.allowed, true);
  assert.equal(save.ok, true);
});

test("templates row wins over the built-in fallback, for both lock and save", async () => {
  // Founder opens Beauty Klub to growth on pixeocommerce.com: both sides follow.
  const { lock, save } = await editorAndSave("growth-store", [
    { name: "Beauty Klub", required_subscription_plans: ["growth-store", "premium-store"] },
  ]);
  assert.equal(lock.allowed, true);
  assert.equal(save.ok, true);
});

test("templates read fails: lock and save both fall back to Premium Store", async () => {
  for (const [plan, allowed] of [["growth-store", false], ["premium-store", true]] as const) {
    const { lock, save } = await editorAndSave(plan, "error");
    assert.equal(lock.allowed, allowed, plan);
    assert.equal(save.ok, allowed, plan);
  }
});

async function laneSave(planName: string, themeCode: string, templates: Row[]) {
  resetThemePlanRequirementsCache();
  const admin = fakeAdmin(planName, templates);
  const payload = await loadStoreThemeEditorPayload(admin, "store-1");
  assert.ok(payload, "payload loads");
  const lock = editorThemeAccess(payload.themeAccess, payload.planSlug, themeCode);
  const save = await saveStoreThemeEditorPayload(admin, {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: false,
    themeCode,
    tokens: {},
    sections: {},
  });
  return { lock, save };
}

test("theme lanes: lock and save agree across lanes, even when a templates row lists the wrong lane's plan", async () => {
  const rows = [
    // a store theme that lists a website plan, and a website theme that lists a store plan
    { name: "Glowing", required_subscription_plans: ["growth-site", "growth-store"] },
    { name: "Groundwork", required_subscription_plans: ["growth-store"] },
  ];
  const cases: Array<[string, string, boolean]> = [
    ["growth-site", "glowing", false],
    ["growth-store", "glowing", true],
    ["growth-store", "groundwork", false],
    ["pro", "groundwork", false],
    ["starter-site", "groundwork", true],
    ["growth-site", "groundwork", true],
    ["website-store-blog", "glowing", true],
    ["custom-site", "groundwork", true],
  ];
  for (const [plan, theme, allowed] of cases) {
    const { lock, save } = await laneSave(plan, theme, rows);
    assert.equal(lock.allowed, allowed, `lock ${plan} / ${theme}`);
    assert.equal(save.ok, allowed, `save ${plan} / ${theme}`);
    if (!save.ok) assert.equal(save.status, 403, `${plan} / ${theme}`);
  }
});
