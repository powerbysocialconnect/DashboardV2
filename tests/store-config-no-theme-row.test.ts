/**
 * A store-plan shop with no saved theme row shows Core. It used to throw, which took the storefront down.
 */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

// "server-only" is a Next.js guard package with no runtime code here: resolve it to an empty module.
register(
  "data:text/javascript," +
    encodeURIComponent(
      'export async function resolve(s, c, n) { if (s === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true }; return n(s, c); }'
    )
);

let db: FakeDb;
mock.module("@/lib/supabase/server", {
  namedExports: { createAdminClient: () => fakeSupabase(db), createServerSupabaseClient: async () => fakeSupabase(db) },
});

const { getStoreConfig } = await import("../lib/stores/getStoreConfig");

async function configFor(plan: string, themeRows: Array<Record<string, unknown>> = []) {
  db = {
    stores: [{ id: "s1", name: "Lena", subdomain: "lena", current_plan_name: plan, lane: null, branding: {} }],
    store_theme_configs: themeRows,
    store_section_overrides: [],
  };
  return (await getStoreConfig(fakeSupabase(db) as never, "s1"))!;
}

test("store plan, no saved theme row: Core, its plan default", async () => {
  for (const plan of ["starter", "pro"]) {
    const config = await configFor(plan);
    assert.equal(config.themeConfig, null);
    assert.equal(config.isUsingNewConfig, false);
    assert.ok(config.effectiveHomepageLayout.length > 0);
    assert.ok(config.effectiveThemeSettings.primaryColor);
  }
});

test("website plan, no saved theme row: still Groundwork", async () => {
  assert.equal((await configFor("starter-site")).themeConfig?.theme_code, "groundwork");
});

test("a saved theme row wins over the plan default", async () => {
  const row = { store_id: "s1", theme_code: "core", theme_settings: {}, homepage_layout: [] };
  assert.equal((await configFor("starter-site", [row])).themeConfig?.theme_code, "core");
});
