import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";
import {
  PLANS,
  STALL_THEME_CODES,
  STORE_THEME_CODES,
  WEBSITE_THEME_CODES,
  getPlanLane,
  getThemeAccess,
  getThemeLane,
  canUseTheme,
  THEME_REQUIRED_TIER,
  type ThemePlanRequirement,
} from "@/lib/billing/plans";
import { buildThemeAccessMap, editorThemeAccess } from "@/lib/billing/themePlanRequirements";

/**
 * Theme lanes (founder, 15 Dec 2026): a STORE lane and a WEBSITE lane.
 * Store plans open store themes only, website plans open website themes only,
 * website-store-blog / custom / custom-site open both lanes, every theme.
 * This is the full plan x theme matrix, written down independently of the rule in plans.ts.
 */

const STORE_PLANS = ["launch", "starter", "growth-store", "maintenance", "premium", "pro"];
const WEBSITE_PLANS = [
  "basic-site",
  "growth-site",
  "maintenance-site",
  "premium-site",
  "pro-site",
  "website-blog",
  "website-bookings-blog",
];
const BOTH_PLANS = ["website-store-blog", "custom", "custom-site"];
/** The 90-day trial: basic level (0) in both lanes, nothing higher. */
const TRIAL_PLANS = ["starter-site"];
const STALL_PLANS = ["stall-basic", "stall-plus", "stall-pro"];
const ALL_PLANS = [...STORE_PLANS, ...TRIAL_PLANS, ...WEBSITE_PLANS, ...BOTH_PLANS, ...STALL_PLANS];

/** Level inside a lane, the same ladder on both sides: 0 entry, 1 growth, 2 premium, 3 pro. */
const LEVEL: Record<string, number> = {
  launch: 0,
  starter: 0,
  "growth-store": 1,
  maintenance: 1,
  premium: 2,
  pro: 3,
  "starter-site": 0,
  "basic-site": 0,
  "growth-site": 1,
  "maintenance-site": 1,
  "premium-site": 2,
  "pro-site": 3,
  "website-blog": 4,
  "website-bookings-blog": 4,
  "stall-basic": 0,
  "stall-plus": 1,
  "stall-pro": 2,
};

const themesDir = path.join(process.cwd(), "themes");
const themeFolders = readdirSync(themesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(path.join(themesDir, d.name, "definition.ts")))
  .map((d) => d.name);

async function loadLaneFlags(): Promise<Record<string, { websiteOnly: boolean; stallOnly: boolean }>> {
  const flags: Record<string, { websiteOnly: boolean; stallOnly: boolean }> = {};
  for (const code of themeFolders) {
    const mod = await import(`../themes/${code}/definition.ts`);
    const def = mod.theme ?? mod.default;
    flags[code] = {
      websiteOnly: Boolean(def?.websiteOnly),
      stallOnly: Boolean(def?.stallOnly),
    };
  }
  return flags;
}

const template = (plans: string[] | null): ThemePlanRequirement => ({ source: "template", plans });

/** What the rule says for one plan and one theme of a given lane and fallback/table level. */
function expected(plan: string, lane: "store" | "website" | "stall", tier: number): boolean {
  if (lane === "stall" || STALL_PLANS.includes(plan)) {
    if (!STALL_PLANS.includes(plan) || lane !== "stall") return false;
    return LEVEL[plan] >= tier;
  }
  if (BOTH_PLANS.includes(plan)) return true;
  if (TRIAL_PLANS.includes(plan)) return tier === 0;
  const planLane = WEBSITE_PLANS.includes(plan) ? "website" : "store";
  if (planLane !== lane) return false;
  return LEVEL[plan] >= tier;
}

test("the plan list in this test is every plan, all 20", () => {
  assert.equal(ALL_PLANS.length, 20);
  // PLANS also holds aliases (pro-store, maintain-site ...): compare by canonical name
  assert.deepEqual([...ALL_PLANS].sort(), [...new Set(Object.values(PLANS).map((p) => p.name))].sort());
  // every alias lands in the same lane as its canonical plan
  for (const [key, plan] of Object.entries(PLANS)) assert.equal(getPlanLane(key), getPlanLane(plan.name), key);
});

test("plan lanes: store plans, website plans, stall plans and the both-lane plans", () => {
  for (const plan of STORE_PLANS) assert.equal(getPlanLane(plan), "store", plan);
  for (const plan of WEBSITE_PLANS) assert.equal(getPlanLane(plan), "website", plan);
  for (const plan of STALL_PLANS) assert.equal(getPlanLane(plan), "stall", plan);
  for (const plan of [...BOTH_PLANS, ...TRIAL_PLANS]) assert.equal(getPlanLane(plan), "both", plan);
});

test("WEBSITE_THEME_CODES and STALL_THEME_CODES match definition flags", async () => {
  const flags = await loadLaneFlags();
  for (const code of themeFolders) {
    const lane = flags[code].stallOnly ? "stall" : flags[code].websiteOnly ? "website" : "store";
    assert.equal(getThemeLane(code), lane, code);
    assert.equal(WEBSITE_THEME_CODES.has(code), flags[code].websiteOnly, code);
    assert.equal(STALL_THEME_CODES.has(code), flags[code].stallOnly, code);
  }
  assert.ok(Object.values(flags).some((f) => f.websiteOnly), "no website theme found");
  assert.ok(Object.values(flags).some((f) => f.stallOnly), "no stall theme found");
});

test("every theme folder is registered in exactly one lane", () => {
  for (const code of themeFolders) {
    const lanes =
      Number(STORE_THEME_CODES.has(code)) +
      Number(WEBSITE_THEME_CODES.has(code)) +
      Number(STALL_THEME_CODES.has(code));
    assert.equal(
      lanes,
      1,
      `add "${code}" to STORE_THEME_CODES, WEBSITE_THEME_CODES, or STALL_THEME_CODES`
    );
  }
});

test("full matrix, built-in fallback tier: 20 plans x every theme", async () => {
  const flags = await loadLaneFlags();
  const header = ["plan", ...themeFolders];
  const rows: string[][] = [];
  for (const plan of ALL_PLANS) {
    const row = [plan];
    for (const code of themeFolders) {
      const lane = flags[code].stallOnly ? "stall" : flags[code].websiteOnly ? "website" : "store";
      const want = expected(plan, lane, THEME_REQUIRED_TIER[code]);
      assert.equal(canUseTheme(plan, code, undefined, flags[code].websiteOnly), want, `${plan} / ${code}`);
      // without the flag, the lane comes from the code
      assert.equal(canUseTheme(plan, code), want, `${plan} / ${code} (no flag)`);
      // a failed templates read still gives the fallback answer for a known theme
      assert.equal(canUseTheme(plan, code, { source: "error" }, flags[code].websiteOnly), want, `${plan} / ${code} (error)`);
      row.push(want ? "yes" : "-");
    }
    rows.push(row);
  }
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i])).join("  ");
  console.log("\nTheme access matrix (fallback tiers):\n" + [line(header), ...rows.map(line)].join("\n"));
});

test("full matrix with a templates row at every level: own lane levels, other lane never", async () => {
  const flags = await loadLaneFlags();
  const ids = {
    store: ["launch", "growth-store", "premium-store", "pro-store"],
    website: ["starter-site", "growth-site", "premium-site", "pro-site"],
    stall: ["stall-basic", "stall-plus", "stall-pro"],
  };
  for (const code of themeFolders) {
    const lane = flags[code].stallOnly ? "stall" : flags[code].websiteOnly ? "website" : "store";
    for (let tier = 0; tier < ids[lane].length; tier++) {
      // the row lists the plan of this tier in the right lane
      const req = template([ids[lane][tier]]);
      for (const plan of ALL_PLANS) {
        assert.equal(
          canUseTheme(plan, code, req, flags[code].websiteOnly),
          // stall tiers are fixed in code, so the row is ignored
          expected(plan, lane, lane === "stall" ? THEME_REQUIRED_TIER[code] : tier),
          `${plan} / ${code} listing ${ids[lane][tier]}`
        );
      }
    }
    // empty or null list: open to every plan of the lane, still closed to the other lane
    for (const req of [template(null), template([])]) {
      for (const plan of ALL_PLANS) {
        assert.equal(
          canUseTheme(plan, code, req, flags[code].websiteOnly),
          expected(plan, lane, lane === "stall" ? THEME_REQUIRED_TIER[code] : 0),
          `${plan} / ${code} open row`
        );
      }
    }
  }
});

test("a plan id in the templates row only counts for its own lane", async () => {
  // a store theme listing only website plan ids falls back to its built-in tier
  assert.equal(canUseTheme("launch", "glowing", template(["growth-site"]), false), false);
  assert.equal(canUseTheme("growth-store", "glowing", template(["growth-site"]), false), true);
  assert.equal(canUseTheme("growth-site", "glowing", template(["growth-site"]), false), false);
  // a store theme listing growth-store does not open to growth-site, and the reverse
  assert.equal(canUseTheme("growth-site", "motion", template(["growth-store"]), false), false);
  assert.equal(canUseTheme("growth-store", "groundwork", template(["growth-site"]), true), false);
  // a website theme listing growth-store: that id is ignored, the fallback (every website plan) applies
  assert.equal(canUseTheme("starter-site", "groundwork", template(["growth-store"]), true), true);
  assert.equal(canUseTheme("growth-store", "groundwork", template(["growth-store"]), true), false);
  // a mixed list: only the ids of the theme's own lane set the minimum
  assert.equal(canUseTheme("premium-site", "groundwork", template(["pro-store", "premium-site"]), true), true);
  assert.equal(canUseTheme("growth-site", "groundwork", template(["pro-store", "premium-site"]), true), false);
});

test("the founder's bug cases are closed", () => {
  // growth-site no longer unlocks the store themes
  for (const code of ["morrowfen", "glowing", "northform"]) assert.equal(canUseTheme("growth-site", code), false, code);
  // basic-site no longer unlocks core, motion, velune
  for (const plan of ["basic-site"]) {
    for (const code of ["core", "motion", "velune"]) assert.equal(canUseTheme(plan, code), false, `${plan} ${code}`);
  }
  // starter-site: basic level of both lanes, nothing higher
  for (const code of ["core", "motion", "velune", "groundwork"]) assert.equal(canUseTheme("starter-site", code), true, code);
  for (const code of ["morrowfen", "glowing", "northform", "rosethimble", "sableacre", "beauty-klub"]) {
    assert.equal(canUseTheme("starter-site", code), false, code);
  }
  // premium-site and pro-site open no store theme
  for (const plan of ["premium-site", "pro-site"]) {
    for (const code of ["core", "motion", "velune", "morrowfen", "glowing", "northform", "rosethimble", "sableacre", "beauty-klub"]) {
      assert.equal(canUseTheme(plan, code), false, `${plan} ${code}`);
    }
  }
  // no store plan opens Groundwork
  for (const plan of STORE_PLANS) assert.equal(canUseTheme(plan, "groundwork"), false, plan);
  assert.equal(canUseTheme("pro", "portfolio"), false);
  // every website plan opens Groundwork, and the both-lane plans open it too
  for (const plan of [...WEBSITE_PLANS, ...BOTH_PLANS]) assert.equal(canUseTheme(plan, "groundwork"), true, plan);
  assert.equal(canUseTheme("starter-site", "portfolio"), true);
  assert.equal(canUseTheme("starter-site", "groundwork"), true);
});

test("locked labels name the plan in the right lane", () => {
  assert.equal(getThemeAccess("pro", "groundwork").requiredPlan, "Entry Website");
  assert.equal(getThemeAccess("growth-site", "groundwork", template(["premium-site"]), true).requiredPlan, "Premium Website");
  assert.equal(getThemeAccess("growth-site", "glowing").requiredPlan, "Growth Store");
  assert.equal(getThemeAccess("launch", "glowing").requiredPlan, "Growth Store");
  assert.equal(getThemeAccess("basic-site", "beauty-klub").requiredPlan, "Premium Store");
  // an allowed theme that is open to every plan shows no label
  assert.deepEqual(getThemeAccess("starter-site", "groundwork"), { allowed: true, requiredPlan: null });
});

test("unknown or failed reads stay locked", () => {
  for (const plan of ALL_PLANS) {
    assert.equal(canUseTheme(plan, "not-a-theme", { source: "error" }), false, plan);
  }
  assert.equal(canUseTheme(null, "groundwork"), false);
  assert.equal(canUseTheme(undefined, "groundwork"), false);
});

test("the access map and the editor lock use the theme's lane", () => {
  const themes = [
    { code: "core", websiteOnly: false },
    { code: "groundwork", websiteOnly: true },
  ];
  const map = buildThemeAccessMap("growth-site", {}, themes);
  assert.equal(map.groundwork.allowed, true);
  assert.equal(map.core.allowed, false);
  const storeMap = buildThemeAccessMap("growth-store", {}, themes);
  assert.equal(storeMap.groundwork.allowed, false);
  assert.equal(storeMap.core.allowed, true);
  // with no server answer, the editor falls back to the same rule
  assert.equal(editorThemeAccess(null, "growth-store", "groundwork", true).allowed, false);
  assert.equal(editorThemeAccess(null, "growth-site", "groundwork", true).allowed, true);
  assert.equal(editorThemeAccess(null, "growth-site", "core", false).allowed, false);
});
