import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { isWebsitePlansLive, PREMIUM_WEBSITE_NUMBERS, PRO_WEBSITE_NUMBERS, proWebsiteNumbers } from "@/lib/billing/websitePlans";
import { PLANS, canUseTheme, getPlan, type ThemePlanRequirement } from "@/lib/billing/plans";
import { highlightedOfferKey, offerAction, resolveCurrentWebsitePlan, storePlanOffers, websitePlanOffers } from "@/lib/billing/storePlanOffers";
import { normalizeMessagePlanKey } from "@/lib/messages/projectNotes";
import { isSitePlanName } from "@/lib/themes/siteMode";
import { normalizePlanSlug } from "@/lib/billing/resolveStorePlan";

const SWITCHED = ["premium-site", "pro-site", "growth-site", "growth-store", "premium", "premium-store", "pro", "pro-store", "website-blog", "website-store-blog"];

const SNIPPET = `
const { PLANS, getPlan } = await import("./lib/billing/plans.ts");
const pick = (k) => { const p = PLANS[k]; return { sellable: p.sellable, mb: p.maxStorageMb, bw: p.maxBandwidthGbMonthly, pages: p.maxPages, m: p.priceMonthly, y: p.priceYearly, name: p.displayName }; };
const keys = Object.keys(PLANS).sort();
const offers = await import("./lib/billing/storePlanOffers.ts");
const cards = (list) => list.map((o) => [o.checkoutSlug, o.priceMonthly, o.priceYearly]);
console.log(JSON.stringify({
  switched: Object.fromEntries(${JSON.stringify(SWITCHED)}.map(k => [k, pick(k)])),
  storeCards: cards(offers.STORE_PLAN_OFFERS), websiteCards: cards(offers.WEBSITE_PLAN_OFFERS),
  premium: pick("premium-site"), pro: pick("pro-site"), basic: pick("basic-site"), growth: pick("growth-site"),
  others: Object.fromEntries(keys.filter(k => !${JSON.stringify(SWITCHED)}.includes(k)).map(k => [k, pick(k)])),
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
  assert.equal(r.pro.m, 50);
  assert.equal(r.pro.y, 500);
  assert.equal(r.basic.pages, 3);
});

test("every plan outside the price list is identical with the switch off and on", () => {
  assert.deepEqual(load(undefined).others, load("true").others);
});

test("Premium Website is its own plan, not Premium Store", () => {
  const r = load(undefined);
  assert.equal(r.lookup, "premium-site");
  assert.equal(r.lookupStore, "premium");
  assert.equal(normalizePlanSlug("Premium Website"), "premium-site");
  assert.equal(normalizePlanSlug("premium-store"), "premium-store");
});

test("switch off: plans keep today's prices and the bundles are not sold", () => {
  const r = load(undefined);
  const prices = Object.fromEntries(Object.entries(r.switched).map(([k, p]: [string, any]) => [k, [p.m, p.y]]));
  assert.deepEqual(prices["growth-site"], [15, 150]);
  assert.deepEqual(prices["growth-store"], [15, 150]);
  assert.deepEqual(prices.premium, [20, 200]);
  assert.deepEqual(prices["pro-site"], [30, 300]);
  assert.deepEqual(prices.pro, [40, 400]);
  assert.equal(r.growth.sellable, true);
  assert.equal(r.switched["website-blog"].sellable, false);
  assert.equal(r.switched["website-store-blog"].sellable, false);
  assert.deepEqual(r.storeCards, [["starter-store", 10, 100], ["growth-store", 15, 150], ["premium-store", 20, 200], ["pro-store", 40, 400], ["custom-store", 200, 2000]]);
});

test("switch on: the founder's price list, on the plans and on the cards", () => {
  const r = load("true");
  assert.deepEqual(r.storeCards, [["starter-store", 10, 100], ["growth-store", 25, 250], ["premium-store", 40, 400], ["pro-store", 50, 500], ["website-store-blog", 89, 890], ["custom-store", 200, 2000]]);
  assert.deepEqual(r.websiteCards, [["basic-site", 10, 100], ["growth-site", 25, 250], ["premium-site", 40, 400], ["pro-site", 50, 500], ["website-blog", 60, 600], ["website-bookings-blog", 70, 700], ["website-store-blog", 89, 890], ["custom-site", 179, 1718]]);
  for (const [slug, m, y] of [...r.storeCards, ...r.websiteCards]) {
    const plan = r.switched[slug];
    if (plan) assert.deepEqual([plan.m, plan.y, plan.sellable], [m, y, true], slug);
  }
});

test("bundles: 50 GB / 250 GB, blog on for all three, store only on Website + Store + Blog", () => {
  for (const slug of ["website-blog", "website-bookings-blog", "website-store-blog"]) {
    const plan = getPlan(slug);
    assert.equal(plan.name, slug);
    assert.equal(getPlan(plan.displayName).name, slug);
    assert.equal(normalizePlanSlug(plan.displayName), slug);
    assert.equal(plan.maxStorageMb, 51200);
    assert.equal(plan.maxBandwidthGbMonthly, 250);
    assert.equal(plan.features.blogSupport, true);
    assert.equal(plan.features.bookings, slug === "website-bookings-blog");
    assert.equal(normalizeMessagePlanKey(plan.displayName), "pro");
    assert.equal(normalizeMessagePlanKey(slug), "pro");
  }
  assert.equal(isSitePlanName("website-blog"), true);
  assert.equal(isSitePlanName("website-store-blog"), false);
  const storeKeys = ["checkoutPage", "discountCodes", "multipleImages"] as const;
  for (const key of storeKeys) {
    assert.equal(getPlan("website-store-blog").features[key], getPlan("pro-store").features[key]);
    assert.equal(getPlan("website-blog").features[key], false);
  }
  assert.equal(getPlan("website-store-blog").maxProducts, getPlan("pro-store").maxProducts);
});

test("Website + Bookings + Blog is Coming soon: never sold, never highlighted", () => {
  assert.equal(PLANS["website-bookings-blog"].sellable, false);
  assert.equal(PLANS["website-bookings-blog"].comingSoon, true);
  const offers = websitePlanOffers(true);
  const bookings = offers.find((o) => o.key === "website-bookings-blog")!;
  for (const plan of [null, "pro-site", "custom-site"]) assert.equal(offerAction(resolveCurrentWebsitePlan(plan), bookings), "coming-soon");
  assert.equal(highlightedOfferKey("website-bookings-blog", offers), null);
  assert.ok(!websitePlanOffers(false).some((o) => o.comingSoon));
  assert.ok(!storePlanOffers(true).some((o) => o.comingSoon));
});

test("a theme lock highlights the matching website plan on a website", () => {
  const offers = websitePlanOffers(true);
  assert.equal(highlightedOfferKey("premium", offers), "premium-site");
  assert.equal(highlightedOfferKey("website + blog", offers), "website-blog");
});

test("template unlock is per lane: the bundles above Pro open website themes in order; the both-lane plans open every theme", () => {
  const needs = (slug: string): ThemePlanRequirement => ({ source: "template", plans: [slug] });
  // a website theme (groundwork): only website plans and the both-lane plans count
  assert.equal(canUseTheme("website-blog", "groundwork", needs("pro-site")), true);
  assert.equal(canUseTheme("website-blog", "groundwork", needs("website-store-blog")), false);
  assert.equal(canUseTheme("pro-site", "groundwork", needs("website-blog")), false);
  // a store theme (motion): website plans never open it, whatever the table says
  for (const plan of ["website-blog", "pro-site"]) assert.equal(canUseTheme(plan, "motion", needs("pro-site")), false, plan);
  // the both-lane plans open every theme, whatever the table says
  for (const slug of ["growth-store", "premium-store", "pro-store", "pro-site", "website-blog", "custom-site"]) {
    assert.equal(canUseTheme("website-store-blog", "motion", needs(slug)), true, slug);
    assert.equal(canUseTheme("website-store-blog", "groundwork", needs(slug)), true, slug);
    assert.equal(canUseTheme("custom-site", "motion", needs(slug)), true, slug);
  }
});
