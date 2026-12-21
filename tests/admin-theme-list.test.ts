import assert from "node:assert/strict";
import test from "node:test";
import { listAdminThemes, type HeadlessTemplateRow } from "../lib/themes/adminThemeList";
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
