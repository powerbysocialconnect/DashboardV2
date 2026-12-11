import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";
import {
  canUseTheme,
  getThemeAccess,
  THEME_REQUIRED_TIER,
  type ThemePlanRequirement,
} from "@/lib/billing/plans";
import { buildThemePlanRequirements, normaliseThemeKey } from "@/lib/billing/themePlanRequirements";

const themesDir = path.join(process.cwd(), "themes");
const themeFolders = readdirSync(themesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(path.join(themesDir, d.name, "definition.ts")))
  .map((d) => d.name);

const template = (plans: string[] | null): ThemePlanRequirement => ({ source: "template", plans });
const failedRead: ThemePlanRequirement = { source: "error" };
const noRow: ThemePlanRequirement = { source: "none" };

// Live values on pixeocommerce.com (templates.required_subscription_plans).
const LIVE_ROWS = [
  { name: "Beauty Klub", required_subscription_plans: ["premium-store"] },
  { name: "Glowing", required_subscription_plans: ["growth-store"] },
  { name: "Sable Acre", required_subscription_plans: ["pro-store"] },
  { name: "Morrow Fen", required_subscription_plans: ["growth-store"] },
  { name: "Velune", required_subscription_plans: null },
  { name: "Motion", required_subscription_plans: null },
  { name: "Core", required_subscription_plans: null },
];

test("every theme folder has a fallback THEME_REQUIRED_TIER entry", () => {
  assert.ok(themeFolders.length > 0, "no theme folders found");
  const missing = themeFolders.filter((code) => THEME_REQUIRED_TIER[code] === undefined);
  assert.deepEqual(missing, [], `add these themes to THEME_REQUIRED_TIER in lib/billing/plans.ts: ${missing.join(", ")}`);
});

test("Beauty Klub (premium-store) is locked below Premium and unlocked on Premium and above", () => {
  const req = template(["premium-store"]);
  for (const plan of ["launch", "starter", "Launch Store", "growth-store", "Growth Store", "maintenance"]) {
    assert.equal(canUseTheme(plan, "beauty-klub", req), false, plan);
  }
  for (const plan of ["premium", "Premium Store", "premium-store", "pro", "custom"]) {
    assert.equal(canUseTheme(plan, "beauty-klub", req), true, plan);
  }
  assert.equal(getThemeAccess("launch", "beauty-klub", req).requiredPlan, "Premium Store");
});

test("Glowing (growth-store) is unlocked on Growth and above, locked on Launch", () => {
  const req = template(["growth-store"]);
  assert.equal(canUseTheme("launch", "glowing", req), false);
  assert.equal(canUseTheme("starter", "glowing", req), false);
  for (const plan of ["growth-store", "premium", "pro", "custom"]) {
    assert.equal(canUseTheme(plan, "glowing", req), true, plan);
  }
  assert.equal(getThemeAccess("launch", "glowing", req).requiredPlan, "Growth Store");
});

test("a null or empty plan list opens the theme to every plan", () => {
  for (const req of [template(null), template([])]) {
    for (const plan of ["launch", "starter", "growth-store", "premium", "pro"]) {
      assert.deepEqual(getThemeAccess(plan, "sableacre", req), { allowed: true, requiredPlan: null }, plan);
    }
  }
});

test("the table overrides the fallback in both directions", () => {
  // fallback says Premium, table opens it
  assert.equal(canUseTheme("launch", "beauty-klub", template(null)), true);
  // fallback says everyone, table locks it
  assert.equal(canUseTheme("launch", "velune", template(["growth-store"])), false);
});

test("a failed templates read uses the fallback: Beauty Klub locked on Launch, Core open", () => {
  assert.equal(canUseTheme("launch", "beauty-klub", failedRead), false);
  assert.equal(canUseTheme("premium", "beauty-klub", failedRead), true);
  assert.equal(canUseTheme("launch", "core", failedRead), true);
  assert.equal(canUseTheme("launch", "glowing", failedRead), false);
  // a theme with no fallback tier fails closed (except core)
  assert.equal(canUseTheme("custom", "not-a-theme", failedRead), false);
});

test("no matching row, or only unknown plan names, uses the fallback", () => {
  for (const req of [noRow, template(["mystery-plan"]), undefined]) {
    assert.equal(canUseTheme("launch", "beauty-klub", req), false);
    assert.equal(canUseTheme("premium", "beauty-klub", req), true);
    assert.equal(canUseTheme("launch", "core", req), true);
  }
});

test("a list of several plans uses the lowest one as the minimum", () => {
  const req = template(["pro-store", "growth-store", "mystery-plan"]);
  assert.equal(canUseTheme("launch", "beauty-klub", req), false);
  assert.equal(canUseTheme("growth-store", "beauty-klub", req), true);
});

test("existing gating without a table row is unchanged", () => {
  assert.equal(canUseTheme("launch", "core"), true);
  assert.equal(canUseTheme("launch", "glowing"), false);
  assert.equal(canUseTheme("launch", "rosethimble"), false);
  assert.equal(canUseTheme("growth-store", "glowing"), true);
  assert.equal(canUseTheme("pro", "rosethimble"), true);
});

test("templates rows match themes by normalised name", () => {
  assert.equal(normaliseThemeKey("Beauty Klub"), "beautyklub");
  assert.equal(normaliseThemeKey("beauty-klub"), "beautyklub");
  assert.equal(normaliseThemeKey("Sable Acre"), "sableacre");

  const reqs = buildThemePlanRequirements(LIVE_ROWS, [
    { code: "beauty-klub", name: "Beauty Klub" },
    { code: "sableacre", name: "Sable Acre" },
    { code: "morrowfen", name: "Morrow Fen" },
    { code: "core", name: "Core" },
    { code: "rosethimble", name: "Rose Thimble" },
  ]);
  assert.deepEqual(reqs["beauty-klub"], template(["premium-store"]));
  assert.deepEqual(reqs.sableacre, template(["pro-store"]));
  assert.deepEqual(reqs.morrowfen, template(["growth-store"]));
  assert.deepEqual(reqs.core, template(null));
  assert.deepEqual(reqs.rosethimble, noRow);

  assert.equal(canUseTheme("growth-store", "sableacre", reqs.sableacre), false);
  assert.equal(canUseTheme("pro", "sableacre", reqs.sableacre), true);
});

test("a failed read marks every theme as error", () => {
  const reqs = buildThemePlanRequirements(null, [{ code: "core" }, { code: "beauty-klub" }]);
  assert.deepEqual(reqs, { core: failedRead, "beauty-klub": failedRead });
});
