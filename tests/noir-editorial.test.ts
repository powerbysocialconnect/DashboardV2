import assert from "node:assert/strict";
import test from "node:test";
import { THEME_REQUIRED_TIER, STALL_THEME_CODES } from "../lib/billing/plans";
import { calculateStallOrderTotals, poundsToPence, stallHeadlinePrice } from "../lib/stalls/pricing";
import { applyDemoFields } from "../lib/themes/demoFields";
import { theme as noirEditorialTheme } from "../themes/noir-editorial/definition";

test("noir-editorial is registered as Pro-only in plans and stall theme codes", () => {
  assert.equal(THEME_REQUIRED_TIER["noir-editorial"], 2);
  assert.ok(STALL_THEME_CODES.has("noir-editorial"));
  assert.equal(noirEditorialTheme.minPlan, "Stall Pro");
  assert.deepEqual(noirEditorialTheme.freeOnPlans, ["stall-pro"]);
});

test("noir-editorial uses neutral live wording and keeps demo wording in defaults", () => {
  const sections = noirEditorialTheme.editableSections ?? [];
  const getField = (secId: string, key: string) =>
    sections.find((s) => s.id === secId)?.fields.find((f) => f.key === key);

  assert.equal(getField("announcement_bar", "text")?.defaultValue, "New drops weekly");
  assert.equal(getField("announcement_bar", "text")?.liveValue, "Welcome to our stall");
  assert.equal(getField("profile", "heroTitle")?.liveValue, "The collection");
  assert.equal(getField("profile", "heroScript")?.liveValue, "");
  assert.equal(getField("profile", "heroWatermark")?.liveValue, "");
  assert.equal(getField("promo_banner", "heading")?.liveValue, "Browse the stall");
  assert.equal(getField("promo_banner", "image")?.defaultValue, "/themes/noir-editorial/banner/evening-edit.png");
  assert.equal(getField("ticker_strip", "text")?.liveValue, "Browse all items");
  assert.equal(getField("catalog", "heading")?.liveValue, "All items");
});

test("noir-editorial totals respect Buyer Protection ON and OFF", () => {
  const itemPence = poundsToPence(320);
  const stdPostage = 449;
  const on = calculateStallOrderTotals([{ pricePence: itemPence, quantity: 1 }], stdPostage, "GBP", true);
  const off = calculateStallOrderTotals([{ pricePence: itemPence, quantity: 1 }], stdPostage, "GBP", false);
  assert.equal(on.buyerProtectionPence, 1650);
  assert.equal(on.totalPence, 34099);
  assert.equal(off.buyerProtectionPence, 0);
  assert.equal(off.totalPence, 32449);

  const headlineOff = stallHeadlinePrice(320, "GBP", false);
  assert.equal(headlineOff.buyerProtectionPence, 0);
  assert.equal(headlineOff.formattedAllIn, "£320.00");
});

test("noir-editorial applyDemoFields swaps every field whose liveValue differs from defaultValue", () => {
  const checked: string[] = [];
  for (const section of noirEditorialTheme.editableSections ?? []) {
    for (const field of section.fields) {
      if (field.type === "repeater") continue;
      if (field.liveValue === undefined) continue;
      const defNorm = String(field.defaultValue ?? "").replace(/\s+/g, " ").trim().toLowerCase();
      const liveNorm = String(field.liveValue ?? "").replace(/\s+/g, " ").trim().toLowerCase();
      if (!defNorm || defNorm === liveNorm) continue;

      const input = { id: section.id, type: section.type, [field.key]: field.defaultValue };
      const out = applyDemoFields(noirEditorialTheme, input, () => false);
      assert.equal(
        out[field.key],
        field.liveValue,
        `expected ${section.id}.${field.key} to swap "${String(field.defaultValue)}" -> "${String(field.liveValue)}"`
      );
      checked.push(`${section.id}.${field.key}`);
    }
  }
  assert.ok(checked.length >= 8, `expected at least 8 swapped fields, got ${checked.length}`);
});

test("noir-editorial header exposes editable nav labels", () => {
  const header = noirEditorialTheme.editableSections?.find((s) => s.id === "header");
  const keys = (header?.fields ?? []).map((f) => f.key);
  assert.ok(keys.includes("homeLabel"));
  assert.ok(keys.includes("itemsLabel"));
  assert.ok(keys.includes("allLabel"));
});
