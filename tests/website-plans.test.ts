import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { isWebsitePlansLive, PREMIUM_WEBSITE_NUMBERS, PRO_WEBSITE_NUMBERS, proWebsiteNumbers } from "@/lib/billing/websitePlans";
import { normalizePlanSlug } from "@/lib/billing/resolveStorePlan";

const SNIPPET = `
const { PLANS, getPlan } = await import("./lib/billing/plans.ts");
const pick = (k) => { const p = PLANS[k]; return { sellable: p.sellable, mb: p.maxStorageMb, bw: p.maxBandwidthGbMonthly, pages: p.maxPages, m: p.priceMonthly, y: p.priceYearly, name: p.displayName }; };
const keys = Object.keys(PLANS).sort();
console.log(JSON.stringify({
  premium: pick("premium-site"), pro: pick("pro-site"), basic: pick("basic-site"), growth: pick("growth-site"),
  others: Object.fromEntries(keys.filter(k => k !== "premium-site" && k !== "pro-site").map(k => [k, pick(k)])),
  lookup: getPlan("Premium Website").name, lookupStore: getPlan("Premium Store").name,
}));
`;

function load(live: string | undefined) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.NEXT_PUBLIC_WEBSITE_PLANS_LIVE;
  if (live !== undefined) env.NEXT_PUBLIC_WEBSITE_PLANS_LIVE = live;
  const out = spawnSync(
    process.execPath,
    [...process.execArgv, "--input-type=module", "-e", SNIPPET],
    { env, encoding: "utf8", cwd: process.cwd() }
  );
  assert.equal(out.status, 0, out.stderr);
  return JSON.parse(out.stdout.trim().split("\n").pop() as string);
}

test("switch is on only for the exact string true", () => {
  assert.equal(isWebsitePlansLive(undefined), false);
  assert.equal(isWebsitePlansLive(""), false);
  assert.equal(isWebsitePlansLive("TRUE"), false);
  assert.equal(isWebsitePlansLive("1"), false);
  assert.equal(isWebsitePlansLive("true"), true);
});

test("numbers live in one place", () => {
  assert.deepEqual(PREMIUM_WEBSITE_NUMBERS, { storageGb: 10, bandwidthGbMonthly: 100 });
  assert.deepEqual(PRO_WEBSITE_NUMBERS, { storageGb: 50, bandwidthGbMonthly: 250 });
  assert.equal(proWebsiteNumbers(false).storageGb, 2);
  assert.equal(proWebsiteNumbers(true).storageGb, 50);
});

test("switch off: Premium not sellable, Pro keeps 2 GB / 25 GB and stays retired", () => {
  const r = load(undefined);
  assert.equal(r.premium.sellable, false);
  assert.equal(r.premium.mb, 10240);
  assert.equal(r.premium.m, 20);
  assert.equal(r.premium.y, 200);
  assert.equal(r.pro.sellable, false);
  assert.equal(r.pro.mb, 2048);
  assert.equal(r.pro.bw, 25);
  assert.equal(r.basic.pages, 3);
});

test("switch on: Premium sellable at 10 GB, Pro sellable at 50 GB", () => {
  const r = load("true");
  assert.equal(r.premium.sellable, true);
  assert.equal(r.premium.mb, 10240);
  assert.equal(r.premium.bw, 100);
  assert.equal(r.pro.sellable, true);
  assert.equal(r.pro.mb, 51200);
  assert.equal(r.pro.bw, 250);
  assert.equal(r.pro.m, 30);
  assert.equal(r.pro.y, 300);
  assert.equal(r.basic.pages, 3);
});

test("every other plan is identical with the switch off and on", () => {
  assert.deepEqual(load(undefined).others, load("true").others);
});

test("Premium Website is its own plan, not Premium Store", () => {
  const r = load(undefined);
  assert.equal(r.lookup, "premium-site");
  assert.equal(r.lookupStore, "premium");
  assert.equal(normalizePlanSlug("Premium Website"), "premium-site");
  assert.equal(normalizePlanSlug("premium-store"), "premium-store");
});
