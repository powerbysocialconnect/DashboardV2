/** A new store, website or stall looks like its theme's demo: the founder's decisions of 28 Dec 2026. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { getThemeByCode } from "../lib/themes/registry";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import { loadThemeDemoPayload } from "../lib/themes/seedDemoContent";
import { applyShowcase } from "../lib/themes/showcase";
import { footerLine, SAMPLE_FOOTER_LINE } from "../lib/themes/footerLine";
import { sampleItemRef, type StallItemData } from "../lib/stalls/item";
import { buildThemeFixture } from "./themes/fixture";
import { showcase as beautyKlub } from "../themes/beauty-klub/showcase";
import { defaultContent as foldContent, resolveContent as resolveFold } from "../themes/fold/content";
import { defaultContent as plumberContent, resolveContent as resolvePlumber } from "../themes/plumber/content";

const defaults = (code: string) => buildDefaultThemeConfig(getThemeByCode(code)!).sections as Record<string, Record<string, any>>;

test("Lacelle and Onyx Row start with the Home blog row off, and it can be switched on", () => {
  for (const code of ["lacelle", "onyx-row"]) {
    const section = getThemeByCode(code)!.editableSections.find((s) => s.id === "latest_posts")!;
    assert.equal(defaults(code).latest_posts.enabled, false, code);
    assert.equal(section.supportsToggle, true, code);
  }
});

test("Core, Northform, Velune and Glowing share one editable footer line; saved words always win", () => {
  assert.equal(buildThemeFixture().store.footer_description, "");
  for (const code of ["core", "northform", "velune", "glowing"]) {
    assert.equal(defaults(code).footer.brandDescription, SAMPLE_FOOTER_LINE, code);
  }
  assert.equal(footerLine(SAMPLE_FOOTER_LINE, null), SAMPLE_FOOTER_LINE);
  assert.equal(footerLine(SAMPLE_FOOTER_LINE, "Our own words"), "Our own words");
  assert.equal(footerLine("Typed in the editor", "Our own words"), "Typed in the editor");
  assert.equal(footerLine("", null), "");
});

test("Beauty Klub's demo lists each category once and keeps every product in its own type", () => {
  const demo = applyShowcase(buildThemeFixture(), beautyKlub);
  const names = demo.categories.map((c) => c.name);
  assert.equal(new Set(names).size, names.length);
  const kindOf = (product: string) => {
    const row = demo.products.find((p) => p.name === product);
    return demo.categories.find((c) => c.id === row.category_id)?.name;
  };
  assert.equal(kindOf("Overnight Dew Serum"), "serum");
  assert.equal(kindOf("Milky Ceramide Cleanser"), "cleanser");
  assert.equal(kindOf("Rose Lip Recovery"), "lip care");
});

test("Fold and Plumber show no invented staff in the demo or on a new website", () => {
  assert.deepEqual(foldContent().about_team.members, []);
  assert.deepEqual(plumberContent().about_page.team, []);
  assert.doesNotMatch(JSON.stringify([foldContent(), plumberContent()]), /Maya Patel|Ellis Clarke|Ruth Morgan|Dan Mercer|Leah Brooks|Sam Ellis/);
  const site = { isPreview: false, store: { name: "Oak" } };
  // Websites that still have the old samples saved stay clean, and real people stay.
  const fold = resolveFold([{ id: "about_team", members: [{ name: "Ruth Morgan", role: "Front of house" }, { name: "Jo Finch", role: "Owner" }] }], site);
  assert.deepEqual(fold.about_team.members.map((m: any) => m.name), ["Jo Finch"]);
  const plumber = resolvePlumber([{ id: "about_page", team: [{ name: "Dan Mercer", role: "Repairs · Sample team member", claim: true }, { name: "Jo Finch", role: "Owner", claim: false }] }], site);
  assert.deepEqual(plumber.about_page.team.map((m: any) => m.name), ["Jo Finch"]);
});

test("Static FM starts without the music player", () => {
  const embed = defaults("static-fm").media_embed;
  assert.equal(embed.enabled, false);
  assert.equal(embed.previewTitle, "");
});

test("Editorial Lookbook: a new stall files the pinned jacket under Outerwear and shows the demo's style refs", async () => {
  const payload = (await loadThemeDemoPayload("editorial-lookbook"))!;
  assert.deepEqual(payload.categories.map((c) => c.name), ["Outerwear", "Knitwear", "Trousers", "Footwear"]);
  assert.equal(payload.pinnedProduct?.extra?.categoryName, "Outerwear");
  const sample = getThemeByCode("editorial-lookbook")!.stallSample as any;
  const item = (title: string, category: string, size: string, condition: string, isDemo = true) =>
    ({ title, category, size, condition, isDemo }) as StallItemData;
  assert.equal(sampleItemRef(item("Waxed Field Jacket", "Outerwear", "M", "Very good"), sample), "FN–01 / Outerwear");
  assert.equal(sampleItemRef(item("Fisherman Cable Knit", "Knitwear", "L", "Very good"), sample), "FN–02 / Knitwear");
  assert.equal(sampleItemRef(item("Fisherman Cable Knit", "Knitwear", "L", "Very good", false), sample), "");
});

test("the owner's screens say sample products and sample items", () => {
  for (const file of ["app/dashboard/products/page.tsx", "app/dashboard/stall/items/page.tsx", "app/api/dashboard/stores/[id]/demo-products/route.ts"]) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /["'`>][^"'`<>\n]*\b(?:Remove|remove|Removed) [^"'`<>\n]*demo (?:products?|items?)/, file);
  }
});
