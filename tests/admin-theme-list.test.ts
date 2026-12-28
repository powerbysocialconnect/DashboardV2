import assert from "node:assert/strict";
import test from "node:test";
import {
  filterAdminThemesForLane,
  listAdminThemes,
  resolveStoreThemeLane,
  type HeadlessTemplateRow,
} from "../lib/themes/adminThemeList";
import { getThemeLane, STALL_THEME_CODES, type ThemeLane } from "../lib/billing/plans";
import { getAllThemes } from "../lib/themes/registry";
import { isCustomStallTheme } from "../lib/stalls/themeShop";

function template(id: string, theme_code: string, is_active: boolean): HeadlessTemplateRow {
  return {
    id, theme_code, is_active, name: id, description: id,
    category: "Fixture", thumbnail_url: "/fixture.jpg", preview_url: null,
    version: null, repository_url: null, is_system: false, bundle_url: null,
    style_url: null, config: null, config_schema: null, documentation_url: null,
    required_plans: null, created_at: "", updated_at: "",
  };
}

test("shows every registry theme and uses only the active Core details", () => {
  const activeCore = template("Active Core details", "CORE", true);
  const inactiveCore = template("Inactive duplicate", "core", false);
  const themes = listAdminThemes([inactiveCore, activeCore]);
  const core = themes.find(({ theme_code }) => theme_code === "core")!;
  const glowing = themes.find(({ theme_code }) => theme_code === "glowing")!;

  assert.deepEqual(
    themes.map(({ theme_code }) => theme_code),
    getAllThemes().filter(({ code }) => !isCustomStallTheme(code)).map(({ code }) => code)
  );
  assert.equal(core.name, "Core");
  assert.equal(core.row, activeCore);
  assert.equal(core.description, activeCore.description);
  assert.equal(core.thumbnail_url, activeCore.thumbnail_url);
  assert.equal(core.category, activeCore.category);
  assert.equal(glowing.name, "Glowing");
  assert.equal(glowing.row, null);
  assert.equal(glowing.installed, true);
  assert.ok(glowing.description);
  assert.equal(glowing.preview_url, "/theme-preview/glowing");
});

test("keeps uninstalled database rows visible without making them assignable", () => {
  const legacy = template("Legacy", "legacy", true);
  const themes = listAdminThemes([template("Inactive Core", "core", false), legacy]);
  assert.equal(themes.find(({ theme_code }) => theme_code === "core")?.row, null);
  assert.equal(themes.find(({ row }) => row === legacy)?.installed, false);
});

test("assigns every theme to a single lane via getThemeLane without losing or duplicating themes", () => {
  const themes = listAdminThemes([]);
  const byLane: Record<ThemeLane, string[]> = { store: [], website: [], stall: [] };

  for (const theme of themes) {
    byLane[theme.lane].push(theme.theme_code);
  }

  const allBucketed = [...byLane.store, ...byLane.website, ...byLane.stall];
  assert.equal(allBucketed.length, themes.length);
  assert.equal(new Set(allBucketed).size, themes.length);

  // Every visible stall code appears only in Stall
  for (const code of STALL_THEME_CODES) {
    if (isCustomStallTheme(code)) continue;
    assert.ok(byLane.stall.includes(code), `expected stall code ${code} in stall lane`);
    assert.ok(!byLane.store.includes(code), `did not expect stall code ${code} in store lane`);
    assert.ok(!byLane.website.includes(code), `did not expect stall code ${code} in website lane`);
  }

  // Spot-check Store and Website themes
  assert.ok(byLane.store.includes("overprint"));
  assert.ok(byLane.store.includes("fresh-and-fit"));
  assert.ok(byLane.website.includes("groundwork"));
  assert.ok(!byLane.store.includes("groundwork"));
  assert.ok(!byLane.stall.includes("overprint"));
  assert.ok(!byLane.stall.includes("fresh-and-fit"));

  // Matches getThemeLane with registry flags for every installed theme
  for (const def of getAllThemes()) {
    if (isCustomStallTheme(def.code)) continue;
    const entry = themes.find((t) => t.theme_code === def.code)!;
    assert.equal(entry.lane, getThemeLane(def.code, def.websiteOnly, def.stallOnly));
  }
});

test("classifies uninstalled rows by theme code via getThemeLane", () => {
  const legacyStore = template("Legacy Store", "legacy-uninstalled-store", true);
  const legacyWebsite = template("Legacy Website", "portfolio", true);
  const themes = listAdminThemes([legacyStore, legacyWebsite]);

  assert.equal(themes.find((t) => t.row === legacyStore)?.lane, getThemeLane("legacy-uninstalled-store"));
  assert.equal(themes.find((t) => t.row === legacyWebsite)?.lane, "website");
});

test("resolves a site lane reliably and returns null when unknown or ambiguous", () => {
  assert.equal(resolveStoreThemeLane({ lane: "stall" }), "stall");
  assert.equal(resolveStoreThemeLane({ branding: { kind: "stall" } }), "stall");
  assert.equal(resolveStoreThemeLane({ lane: "website" }), "website");
  assert.equal(resolveStoreThemeLane({ lane: "store" }), "store");
  assert.equal(resolveStoreThemeLane({ current_plan_name: "starter-site", branding: { kind: "site" } }), "website");
  assert.equal(resolveStoreThemeLane({ current_plan_name: "starter-site", branding: { kind: "store" } }), "store");
  assert.equal(resolveStoreThemeLane({ current_plan_name: "starter-site" }), null);
  assert.equal(resolveStoreThemeLane({ current_plan_name: "website-store-blog" }), null);
  assert.equal(resolveStoreThemeLane({ current_plan_name: "custom" }), null);
  assert.equal(resolveStoreThemeLane({ current_plan_name: "custom-site", isSiteMode: true }), null);
  assert.equal(resolveStoreThemeLane({ current_plan_name: "growth" }), "store");
  assert.equal(resolveStoreThemeLane({}), null);
  assert.equal(resolveStoreThemeLane(null), null);
});

test("filters admin themes to one lane while keeping unknown unfiltered and current theme visible", () => {
  const themes = listAdminThemes([]);
  const websiteOnly = filterAdminThemesForLane(themes, "website");
  assert.ok(websiteOnly.length > 0);
  assert.ok(websiteOnly.every((t) => t.lane === "website"));

  const storeOnly = filterAdminThemesForLane(themes, "store");
  assert.ok(storeOnly.length > 0);
  assert.ok(storeOnly.every((t) => t.lane === "store"));

  const stallOnly = filterAdminThemesForLane(themes, "stall");
  assert.ok(stallOnly.length > 0);
  assert.ok(stallOnly.every((t) => t.lane === "stall"));

  // Unknown lane leaves all themes unfiltered
  assert.equal(filterAdminThemesForLane(themes, null).length, themes.length);

  // Current theme from another lane stays visible
  const withCrossLaneCurrent = filterAdminThemesForLane(themes, "store", "groundwork");
  assert.ok(withCrossLaneCurrent.some((t) => t.theme_code === "groundwork"));
  assert.ok(withCrossLaneCurrent.every((t) => t.lane === "store" || t.theme_code === "groundwork"));
});
