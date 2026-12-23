import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { canUseTheme, getThemeAccess, templatePlanRank, THEME_REQUIRED_TIER, type ThemePlanRequirement } from "@/lib/billing/plans";

/** The plan list written in a theme's templates-row.sql. */
function sqlPlans(code: string): string[] {
  const sql = readFileSync(path.join(process.cwd(), "themes", code, "templates-row.sql"), "utf8");
  const value = /^\s*plans text\[\] := (.+?);/m.exec(sql)?.[1];
  assert.ok(value && value !== "null", `${code}: no plan list`);
  assert.match(sql, /if plans is null then\s+raise exception/, `${code}: the stop is gone`);
  return value === "'{}'::text[]" ? [] : [...value.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
}

const CODES = ["lacelle", "onyx-row"] as const;

test("each SQL plan list matches the fallback tier in plans.ts", () => {
  for (const code of CODES) {
    const plans = sqlPlans(code);
    assert.ok(plans.length <= 1, `${code}: one minimum plan only`);
    assert.equal(THEME_REQUIRED_TIER[code], plans.length ? templatePlanRank(plans[0], "store") : 0, code);
  }
});

test("one hair theme is free and the other paid", () => {
  assert.equal(CODES.filter((code) => sqlPlans(code).length === 0).length, 1);
});

const ALL_PLANS = [
  "launch", "starter", "growth-store", "maintenance", "premium", "pro", "website-store-blog", "custom", "custom-site",
  "basic-site", "growth-site", "maintenance-site", "premium-site", "pro-site", "website-blog", "website-bookings-blog",
  "starter-site", "stall-basic", "stall-plus", "stall-pro",
];
const OPENS: Record<(typeof CODES)[number], string[]> = {
  lacelle: ["launch", "starter", "growth-store", "maintenance", "premium", "pro", "website-store-blog", "custom", "custom-site", "starter-site"],
  "onyx-row": ["premium", "pro", "website-store-blog", "custom", "custom-site"],
};

for (const code of CODES) {
  const reads: [string, ThemePlanRequirement][] = [
    ["templates row", { source: "template", plans: sqlPlans(code) }],
    ["missing row", { source: "none" }],
    ["failed read", { source: "error" }],
  ];
  for (const [name, requirement] of reads) {
    test(`${code} opens on the right plans (${name})`, () => {
      assert.deepEqual(ALL_PLANS.filter((plan) => canUseTheme(plan, code, requirement)), ALL_PLANS.filter((p) => OPENS[code].includes(p)));
    });
  }
}

test("a locked Onyx Row asks for Premium Store", () => {
  assert.equal(getThemeAccess("launch", "onyx-row", { source: "template", plans: sqlPlans("onyx-row") }).requiredPlan, "Premium Store");
});
