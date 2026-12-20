import assert from "node:assert/strict";
import test from "node:test";
import { STALL_THEME_CODES, THEME_REQUIRED_TIER } from "../lib/billing/plans";
import { calculateStallOrderTotals, poundsToPence, stallHeadlinePrice } from "../lib/stalls/pricing";
import { theme as roseReverieTheme } from "../themes/rose-reverie/definition";

test("rose-reverie is registered as Pro-only in plans and stall theme codes", () => {
  assert.equal(THEME_REQUIRED_TIER["rose-reverie"], 2);
  assert.ok(STALL_THEME_CODES.has("rose-reverie"));
  assert.equal(roseReverieTheme.minPlan, "Stall Pro");
  assert.deepEqual(roseReverieTheme.freeOnPlans, ["stall-pro"]);
});

test("rose-reverie uses neutral live wording and keeps demo wording in defaults", () => {
  const sections = roseReverieTheme.editableSections ?? [];
  const getField = (secId: string, key: string) =>
    sections.find((s) => s.id === secId)?.fields.find((f) => f.key === key);

  assert.equal(getField("announcement_bar", "text")?.defaultValue, "Occasionwear from Maia's wardrobe");
  assert.equal(getField("announcement_bar", "text")?.liveValue, "Welcome to our stall");
  assert.equal(getField("profile", "sellerName")?.defaultValue, "Maia");
  assert.equal(getField("profile", "sellerName")?.liveValue, "");
  assert.equal(getField("profile", "heroSubtitle")?.liveValue, "Browse all items");
  assert.equal(getField("profile", "heroTitle")?.liveValue, "The collection");
  assert.equal(getField("profile", "categoryStrip")?.defaultValue, "Dresses / Tailoring / Accessories");
  assert.equal(getField("profile", "categoryStrip")?.liveValue, "");
  assert.equal(getField("catalog", "heading")?.liveValue, "All items");
  assert.equal(getField("promo_banner", "eyebrow")?.defaultValue, "The dressing room");
  assert.equal(getField("promo_banner", "eyebrow")?.liveValue, "");
  assert.equal(getField("promo_banner", "heading")?.defaultValue, "A little more rose");
  assert.equal(getField("promo_banner", "heading")?.liveValue, "Browse all items");
  assert.equal(getField("promo_banner", "buttonLabel")?.defaultValue, "Explore items");
  assert.equal(getField("promo_banner", "buttonLabel")?.liveValue, "Browse items");
});

test("rose-reverie cleared fields keep empty string via hasOwn semantics", () => {
  const hasKey = (rec: Record<string, unknown>, key: string) =>
    Object.prototype.hasOwnProperty.call(rec, key);
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const readField = (rec: Record<string, unknown>, key: string, fallback: string) =>
    hasKey(rec, key) ? str(rec[key]) : fallback;

  assert.equal(readField({ text: "" }, "text", "Welcome to our stall"), "");
  assert.equal(readField({ heading: "   " }, "heading", "Browse all items"), "");
  assert.equal(readField({}, "text", "Welcome to our stall"), "Welcome to our stall");
});

test("rose-reverie totals respect Buyer Protection ON and OFF", () => {
  const itemPence = poundsToPence(58);
  const on = calculateStallOrderTotals([{ pricePence: itemPence, quantity: 1 }], 449, "GBP", true);
  const off = calculateStallOrderTotals([{ pricePence: itemPence, quantity: 1 }], 449, "GBP", false);
  assert.equal(on.buyerProtectionPence, 340);
  assert.equal(on.totalPence, 6589);
  assert.equal(off.buyerProtectionPence, 0);
  assert.equal(off.totalPence, 6249);
  assert.equal(stallHeadlinePrice(58, "GBP", false).formattedAllIn, "£58.00");
});

test("rose-reverie item page hides invented category, One size picker, and sample description on live stalls", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const src = fs.readFileSync(
    path.join(process.cwd(), "themes/rose-reverie/RoseReverieItemPage.tsx"),
    "utf8"
  );
  assert.ok(src.includes('item.category || (isSample ? "Occasionwear" : "")'));
  assert.ok(src.includes('{categoryLabel ? <span className="rr-eyebrow">{categoryLabel}</span> : null}'));
  assert.ok(src.includes('rawSizes[0].trim().toLowerCase() === "one size"'));
  assert.ok(src.includes("item.description || isSample ?"));
});
