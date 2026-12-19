import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getThemeByCode, resolveThemeCode } from "@/lib/themes/registry";

const root = process.cwd();
const dashboardTheme = readFileSync(path.join(root, "app/dashboard/theme/page.tsx"), "utf8");
const adminTemplates = readFileSync(path.join(root, "app/admin/templates/page.tsx"), "utf8");
const themeEditor = readFileSync(path.join(root, "components/theme-editor/ThemeEditor.tsx"), "utf8");

test("a legacy 'portfolio' code resolves to the Groundwork theme", () => {
  assert.equal(resolveThemeCode("portfolio"), "groundwork");
  assert.equal(resolveThemeCode("groundwork"), "groundwork");
  assert.equal(resolveThemeCode("core"), "core");
  assert.equal(getThemeByCode("portfolio")?.code, "groundwork");
});

test("the dashboard theme page compares the resolved code for the active card and gallery", () => {
  assert.match(dashboardTheme, /const activeCode = resolveThemeCode\(activeThemeCode\);/);
  assert.match(dashboardTheme, /allThemes\.find\(\(t\) => t\.code === activeCode\)/);
  assert.match(dashboardTheme, /allThemes\.filter\(\(t\) => t\.code !== activeCode\)/);
  assert.doesNotMatch(dashboardTheme, /t\.code === activeThemeCode|t\.code !== activeThemeCode/);
});

test("the admin template form does not warn about an unknown theme for a 'portfolio' template", () => {
  assert.match(
    adminTemplates,
    /!getThemeCodes\(\)\.includes\(resolveThemeCode\(formData\.theme_code\)\)/,
    "unknown-theme warning checks the resolved code"
  );
  assert.match(adminTemplates, /value=\{resolveThemeCode\(formData\.theme_code\)\}/);
});

test("the theme editor treats 'portfolio' and 'groundwork' as the same theme on switch", () => {
  assert.match(
    themeEditor,
    /if \(resolveThemeCode\(newCode\) === resolveThemeCode\(themeCode\)\) return;/
  );
});
