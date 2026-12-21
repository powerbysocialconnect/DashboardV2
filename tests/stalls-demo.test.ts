import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEMO_DEFAULT_THEME,
  buildDemoStore,
  demoHref,
  listDemoThemes,
  resolveDemoTheme,
  stallThemeTier,
} from "../lib/stalls/demoStall";
import { getAllThemes } from "../lib/themes/registry";
import { getThemeLane } from "../lib/billing/plans";
import { isCustomStallTheme } from "../lib/stalls/themeShop";

test("tier chip: the plan a theme comes with at no extra cost", () => {
  assert.equal(stallThemeTier({ minPlan: "Stall Basic" }), "Free");
  assert.equal(stallThemeTier({ minPlan: "Basic", pricePence: 0 }), "Free");
  assert.equal(stallThemeTier({ minPlan: "Stall Basic", pricePence: 299, freeOnPlans: ["stall-plus", "stall-pro"] }), "Plus");
  assert.equal(stallThemeTier({ minPlan: "Stall Plus", pricePence: 299, freeOnPlans: ["stall-plus", "stall-pro"] }), "Plus");
  assert.equal(stallThemeTier({ minPlan: "Stall Pro", freeOnPlans: ["stall-pro"] }), "Pro");
  assert.equal(stallThemeTier({ minPlan: "Stall Pro" }), "Pro");
  assert.equal(stallThemeTier({ minPlan: "Stall Plus" }), "Plus");
});

test("the switcher lists every registered Stall theme and nothing else, the default first", () => {
  const list = listDemoThemes();
  const stallCodes = getAllThemes()
    .filter((t) => getThemeLane(t.code, t.websiteOnly, t.stallOnly) === "stall" && !isCustomStallTheme(t.code))
    .map((t) => t.code)
    .sort();
  assert.deepEqual(list.map((t) => t.code).sort(), stallCodes);
  assert.ok(list.length >= 1);
  assert.equal(list[0].code, DEMO_DEFAULT_THEME);
  for (const t of list) assert.ok(["Free", "Plus", "Pro"].includes(t.tier));
});

test("store and website themes and unknown codes are not demo stalls", () => {
  assert.equal(resolveDemoTheme("core"), null);
  assert.equal(resolveDemoTheme("beauty-klub"), null);
  assert.equal(resolveDemoTheme("nope"), null);
  assert.equal(resolveDemoTheme(undefined)?.code, DEMO_DEFAULT_THEME);
});

test("the demo store has no stall rows behind it and keeps links on the demo pages", () => {
  const store = buildDemoStore("replay-rack") as Record<string, unknown>;
  assert.equal(store.stall, undefined);
  assert.equal(store.stallDemoBase, "/stalls/replay-rack");
  assert.equal(buildDemoStore(DEMO_DEFAULT_THEME).stallDemoBase, "/stalls");
  assert.equal(demoHref("static-fm"), "/stalls/static-fm");
});

test("demo pages are noindex, need no login and touch no database", () => {
  for (const f of ["app/stalls/page.tsx", "app/stalls/[theme]/page.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /index: false/);
    assert.doesNotMatch(src, /supabase|getUser|redirect\(/i);
  }
  for (const f of ["components/stalls/demo/DemoStallView.tsx", "components/stalls/demo/DemoStallClient.tsx", "lib/stalls/demoStall.ts"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /supabase|fetch\(|stripe/i);
  }
  // The CTA, home and plans links are plain <a> links (same tab); the CTA passes the theme's tier and code.
  const shell = readFileSync("components/stalls/demo/DemoStallShell.tsx", "utf8");
  assert.match(shell, /<a href=\{ctaHref\}/);
  assert.match(shell, /<a href=\{homeHref\}[^>]*aria-label="Back to PixeoCommerce"/);
  assert.match(shell, /<a href=\{PIXEO_STALLS_PLANS_URL\}/);
  assert.match(shell, /stallRegisterHref\(\{ plan: cta\.plan, theme: current/);
  assert.match(shell, /STALL_PLAN_LIMITS\.plus\.priceMonthly/);
  assert.match(shell, /STALL_PLAN_LIMITS\.pro\.priceMonthly/);
  assert.match(shell, /const tier: DemoTier = active\?\.tier \?\? "Free";/);
  assert.doesNotMatch(shell, /target="_blank"|lib\/email\/render/);
  assert.match(readFileSync("components/stalls/demo/DemoStallView.tsx", "utf8"), /hideBranding: false/);
});

test("the demos host is a reserved platform subdomain, not a store lookup", () => {
  const routing = readFileSync("lib/stores/routing.ts", "utf8");
  const block = routing.match(/PLATFORM_RESERVED_SUBDOMAINS = new Set\(\[([\s\S]*?)\]\)/);
  assert.ok(block);
  assert.match(block[1], /"demos"/);
  const proxy = readFileSync("proxy.ts", "utf8");
  assert.match(proxy, /isPlatformControlPlaneHost/);
});

test("a Plus theme chip reads Plus / Pro; Free and Pro keep their name", () => {
  const byCode = new Map(listDemoThemes().map((t) => [t.code, t]));
  assert.equal(byCode.get("mochi-cat")?.tierLabel, "Plus / Pro");
  for (const t of byCode.values()) {
    assert.equal(t.tierLabel, t.tier === "Plus" ? "Plus / Pro" : t.tier);
  }
});

test("picker order is the default first, then Free, Plus / Pro, Pro, each tier by name", () => {
  const list = listDemoThemes();
  const rest = list.slice(1);
  const rank = { Free: 0, Plus: 1, Pro: 2 } as const;
  for (let i = 1; i < rest.length; i++) {
    const a = rest[i - 1];
    const b = rest[i];
    assert.ok(rank[a.tier] < rank[b.tier] || (a.tier === b.tier && a.name.localeCompare(b.name) <= 0), `${a.code} before ${b.code}`);
  }
  assert.ok(list.some((t) => t.code === "still-kiln") && list.some((t) => t.code === "velvet-blush"));
});

test("the picker is one menu grouped by plan, closes with Escape, and nothing is a pill", () => {
  const css = readFileSync("components/stalls/demo/demo.css", "utf8");
  const tsx = readFileSync("components/stalls/demo/DemoStallShell.tsx", "utf8");
  assert.match(tsx, /aria-expanded=\{open\}/);
  assert.match(tsx, /"Escape"/);
  assert.match(tsx, /triggerRef\.current\?\.focus\(\)/);
  assert.match(tsx, /"page"/);
  assert.match(tsx, /t\.tierLabel === label/);
  for (const [, radius] of css.matchAll(/border-radius:\s*([^;]+);/g)) {
    assert.ok(/^(0|[1-8]px)$/.test(radius.trim()), `border-radius ${radius} is too round`);
  }
});

test("custom stall layouts honour stallDemoBase and guard demo-only actions", () => {
  for (const dir of ["themes/foil-pop", "themes/noir-editorial", "themes/rose-reverie"]) {
    const layout = readFileSync(`${dir}/Layout.tsx`, "utf8");
    assert.match(layout, /store\.stallDemoBase/, `${dir}/Layout.tsx reads stallDemoBase`);
    assert.match(layout, /isDemo:\s*demoBase !== null/, `${dir}/Layout.tsx sets isDemo`);
    assert.match(layout, /demoBase \?\? `\/theme-preview\//, `${dir}/Layout.tsx keeps previewHref on demoBase`);
  }
  assert.match(readFileSync("themes/foil-pop/FoilCart.tsx", "utf8"), /isDemo \? DEMO_STALL_NOTE/);
  assert.match(readFileSync("themes/foil-pop/FoilParts.tsx", "utf8"), /if \(isDemo\)[\s\S]*?DEMO_STALL_NOTE/);
  assert.match(readFileSync("themes/foil-pop/FoilHome.tsx", "utf8"), /if \(isDemo\)[\s\S]*?DEMO_STALL_NOTE/);
  assert.match(readFileSync("themes/foil-pop/FoilItemPage.tsx", "utf8"), /isDemo \? setNotice\(DEMO_STALL_NOTE\)/);
  assert.match(readFileSync("themes/noir-editorial/NoirEditorialHome.tsx", "utf8"), /DEMO_STALL_NOTE/);
  assert.match(readFileSync("themes/noir-editorial/NoirEditorialItemPage.tsx", "utf8"), /DEMO_STALL_NOTE/);
  assert.match(readFileSync("themes/rose-reverie/RoseReverieHome.tsx", "utf8"), /DEMO_STALL_NOTE/);
  assert.match(readFileSync("themes/rose-reverie/RoseReverieItemPage.tsx", "utf8"), /DEMO_STALL_NOTE/);
});
