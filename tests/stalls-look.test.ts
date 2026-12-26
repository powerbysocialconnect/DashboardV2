import test from "node:test";
import assert from "node:assert/strict";
import { REPLAY_RACK_PRESET } from "@/themes/replay-rack/definition";
import { STATIC_FM_PRESET } from "@/themes/static-fm/definition";
import { createStallThemeDefinition } from "@/components/themes/stall-kit/StallThemeDefinition";
import {
  STALL_DETAIL_COLOUR_KEYS,
  applyStallPlanToConfig,
  classifyStallLooksResponse,
  cleanSavedStallLooks,
  isPaidStallField,
} from "@/lib/stalls/look";
import { STALL_PALETTE_RESETS, stallSectionForPlan, stallTokensForPlan } from "@/lib/stalls/editor";
import { colorSetValues, usableColorSets } from "@/lib/themes/colorSets";
import { keepWithinStallPlan } from "@/lib/themes/themeConfigService";
import { isGiftedStall, parseStallPlanParam } from "@/lib/stalls/plans";
import { stallHeadlinePrice } from "@/lib/stalls/pricing";
import { parseStallItemInput } from "@/lib/stalls/itemInput";
import { parseBusinessContact } from "@/lib/stalls/businessContact";
import { validateStallSlug } from "@/lib/stalls/slug";
import { stallDashboardRedirect } from "@/lib/stalls/dashboardRoutes";
import { parseDraft, serialiseDraft } from "@/lib/stalls/draft";
import { STALL_SETUP_NOT_BOOKED_ERROR } from "@/lib/stalls/setupService";

const themes = [REPLAY_RACK_PRESET, STATIC_FM_PRESET].map((p) => createStallThemeDefinition(p));

test("a Basic stall keeps a palette, words and hidden sections, and loses every Plus change", () => {
  for (const theme of themes) {
    const sets = usableColorSets(theme.brandingSpec?.colorPresets);
    assert.ok(sets.length >= 3 && sets.length <= 4, `${theme.code} has 3 or 4 palettes`);
    const palette = colorSetValues(sets[1], theme.editableTokens ?? [], sets);
    const input = {
      tokens: { ...palette, colorMode: "dark", headingFont: "Georgia", buttonStyle: "text", headingColor: "#FF0000" } as Record<string, unknown>,
      sections: { catalog: { enabled: false, heading: "Mine", bgKind: "gradient" }, footer: { hideBranding: true } } as Record<string, Record<string, unknown>>,
      sectionOrder: ["share_stall", "catalog"],
    };
    const basic = applyStallPlanToConfig(theme, input, "stall-basic");
    assert.equal(basic.tokens.accent, palette.accent);
    assert.equal(basic.tokens.colorMode, "dark");
    for (const key of ["headingFont", "headingColor"]) assert.equal(basic.tokens[key], undefined, key);
    assert.ok(basic.tokens.buttonStyle === undefined || basic.tokens.buttonStyle === "pill", "a paid button style never survives on Basic");
    assert.deepEqual(basic.sections.catalog, { enabled: false });
    assert.equal(basic.sections.footer.hideBranding, undefined);
    assert.equal(basic.sectionOrder, null);

    const plus = applyStallPlanToConfig(theme, input, "stall-plus");
    assert.equal(plus.tokens.headingFont, "Georgia");
    assert.deepEqual(plus.sectionOrder, input.sectionOrder);
    assert.equal(plus.sections.footer.hideBranding, true, "Plus can hide the footer line");
    assert.equal(applyStallPlanToConfig(theme, input, "stall-pro").sections.footer.hideBranding, true);
  }
});

test("a Basic stall cannot mix its own colours through the API", () => {
  const out = applyStallPlanToConfig(themes[0], { tokens: { accent: "#123456" }, sections: {} }, "stall-basic");
  assert.equal(out.tokens.accent, undefined);
});

test("the save service applies the plan to stalls only, whoever is editing", () => {
  const config = { tokens: { headingFont: "Georgia" }, sections: {}, sectionOrder: ["catalog"] };
  assert.deepEqual(keepWithinStallPlan({ current_plan_name: "stall-basic" }, themes[0], config).tokens, {});
  assert.deepEqual(keepWithinStallPlan({ current_plan_name: "stall-plus" }, themes[0], config).tokens, config.tokens);
  assert.equal(keepWithinStallPlan({ current_plan_name: "Starter" }, themes[0], config), config);
});

test("the editor opens exactly what the save keeps, and shows the rest locked", () => {
  for (const theme of themes) {
    for (const section of theme.editableSections) {
      const basic = stallSectionForPlan(section, "stall-basic");
      assert.ok(basic.section.fields.every((f) => !isPaidStallField(f)), `${theme.code} ${section.id}`);
      const pro = stallSectionForPlan(section, "stall-pro");
      assert.equal(pro.locked.length, 0);
      if (section.fields.some((f) => f.key === "bgKind")) assert.ok(basic.locked.length > 0, `${section.id} shows its lock`);
    }
    const footer = theme.editableSections.find((s) => s.id === "footer")!;
    assert.ok(stallSectionForPlan(footer, "stall-basic").locked.some((l) => l.plan === "Plus"));
    assert.equal(stallSectionForPlan(footer, "stall-plus").locked.length, 0);
    const tokens = stallTokensForPlan(theme.editableTokens ?? [], "stall-basic");
    assert.deepEqual(tokens.tokens.map((t) => t.key).sort(), ["buttonStyle", "colorMode"]);
    assert.ok(tokens.locked.length > 5);
    assert.equal(stallTokensForPlan(theme.editableTokens ?? [], "stall-plus").locked.length, 0);
  }
});

test("picking a palette clears every detail colour, and each one is a real setting", () => {
  const keys = new Set((themes[0].editableTokens ?? []).map((t) => t.key));
  for (const key of STALL_DETAIL_COLOUR_KEYS) assert.ok(STALL_PALETTE_RESETS.includes(key));
  for (const key of STALL_PALETTE_RESETS) assert.ok(keys.has(key), key);
});

test("saved looks: bad entries go, long ones are cut, ten at most", () => {
  const look = { id: "a", name: "x".repeat(60), themeCode: "replay-rack", tokens: { accent: "#111111", bad: 4 } };
  const out = cleanSavedStallLooks([look, null, { id: 1 }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].name.length, 40);
  assert.deepEqual(out[0].tokens, { accent: "#111111" });
  assert.equal(cleanSavedStallLooks(Array.from({ length: 30 }, () => look)).length, 10);
  assert.deepEqual(cleanSavedStallLooks("nope"), []);
});

test("the headline price always includes Buyer Protection", () => {
  assert.deepEqual(stallHeadlinePrice(24), {
    currency: "GBP",
    allInPence: 2570,
    itemPence: 2400,
    buyerProtectionPence: 170,
    formattedAllIn: "£25.70",
    formattedItem: "£24.00",
  });
  assert.equal(stallHeadlinePrice(48).allInPence, 5090);
});

test("register links: known plans are read, anything else is ignored", () => {
  assert.equal(parseStallPlanParam("plus"), "plus");
  assert.equal(parseStallPlanParam("PRO"), "pro");
  for (const bad of ["gold", "", null, undefined, "plus;drop"]) assert.equal(parseStallPlanParam(bad), null);
});

test("a gifted stall is marked, so billing can leave it alone", () => {
  assert.equal(isGiftedStall({ plan_source: "admin_gift" }), true);
  assert.equal(isGiftedStall({ plan_source: "stripe" }), false);
  assert.equal(isGiftedStall(null), false);
});

test("item input: bad prices are refused and One of one fixes the quantity", () => {
  const base = { name: "Jacket", price: "24", status: "draft", photos: [] };
  const ok = parseStallItemInput({ ...base, oneOfOne: true, quantity: 9 });
  assert.ok(ok.ok && ok.item.stock === 1 && ok.item.price === 24);
  assert.equal(parseStallItemInput({ ...base, price: "abc" }).ok, false);
  assert.equal(parseStallItemInput({ ...base, name: "" }).ok, false);
  assert.equal(parseStallItemInput(null).ok, false);
});

test("a business seller must give a name, an email and an address", () => {
  const full = { businessName: "Acme Ltd", email: "a@example.com", address: "1 High Street, Leeds" };
  assert.equal(parseBusinessContact(full).ok, true);
  for (const key of Object.keys(full)) assert.equal(parseBusinessContact({ ...full, [key]: "" }).ok, false, key);
});

test("reserved and broken stall links are refused", () => {
  for (const bad of ["admin", "www", "a", "-x-"]) assert.equal(validateStallSlug(bad).valid, false, bad);
  assert.equal(validateStallSlug("replay-rack-leeds").valid, true);
});

test("stall owners land on stall screens; stores keep their own", () => {
  assert.equal(stallDashboardRedirect("/dashboard/products/12", "stall"), "/dashboard/stall/items");
  assert.equal(stallDashboardRedirect("/dashboard/theme/editor", "stall"), null);
  assert.equal(stallDashboardRedirect("/dashboard/products", "other"), null);
  assert.equal(stallDashboardRedirect("/dashboard/stall/items", "none"), "/dashboard/stall/setup");
});

test("a kept draft comes back after a reload, unless the saved version moved on", () => {
  const saved = { name: "", price: "" };
  const raw = serialiseDraft({ name: "Cap", price: "9" }, saved);
  assert.deepEqual(parseDraft(raw, saved), { name: "Cap", price: "9" });
  assert.equal(parseDraft(raw, { name: "Cap", price: "8" }), null);
  assert.equal(parseDraft("{broken", saved), null);
});

test("saved looks loader separates setup-not-booked 403 from real failures", () => {
  const look = { id: "l1", name: "Warm", themeCode: "replay-rack", tokens: { accent: "#111111" } };
  assert.deepEqual(
    classifyStallLooksResponse(200, { store: { branding: { stallLooks: [look] } } }),
    { kind: "ready", looks: [look] }
  );
  assert.deepEqual(
    classifyStallLooksResponse(403, { error: STALL_SETUP_NOT_BOOKED_ERROR }),
    { kind: "setup_required" }
  );
  assert.deepEqual(classifyStallLooksResponse(403, { error: "Forbidden" }), { kind: "failed" });
  assert.deepEqual(classifyStallLooksResponse(403, { error: "Store is in trash" }), { kind: "failed" });
  assert.deepEqual(classifyStallLooksResponse(500, { error: "boom" }), { kind: "failed" });
  assert.deepEqual(classifyStallLooksResponse(500, null), { kind: "failed" });
});
