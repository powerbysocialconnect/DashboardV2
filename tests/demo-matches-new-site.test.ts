/** A new store, website or stall looks like its theme's demo: the founder's decisions of 28 Dec 2026. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { getThemeByCode, THEME_REGISTRY } from "../lib/themes/registry";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import { loadThemeDemoPayload } from "../lib/themes/seedDemoContent";
import { applyShowcase, withCategoryNames } from "../lib/themes/showcase";
import { valuesInOrder } from "../lib/commerce/productUtils";
import { pruneOptionGroups } from "../lib/headless/variants";
import { offerShown } from "../components/themes/overprint-kit/offer";
import { optionGroups as overprintGroups } from "../components/themes/overprint-kit/options";
import { optionGroups as pegGroups } from "../components/themes/pegandgable-kit/options";
import { optionGroups as repvaleGroups } from "../components/themes/repvale-kit/options";
import { optionGroups as stillblockGroups } from "../components/themes/stillblock-kit/options";
import { optionGroups as freshGroups } from "../themes/fresh-and-fit/options";
import { CARD_OPTION_THEMES } from "../lib/storefront/cardOptionThemes";
import { showcase as itGirl } from "../themes/it-girl/showcase";
import { showcase as core } from "../themes/core/showcase";
import { SAMPLE_SUBCATEGORIES_BY_THEME, assignSampleSubcategories, buildStallThemeCategoryTree } from "../lib/stalls/categories";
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

test("a new stall lists its categories in the demo's order: the pinned item's first, then the items'", async () => {
  const stalls = Object.values(THEME_REGISTRY).filter((t: any) => t.stallOnly && t.code !== "la-famous-boutique" && t.stallSample?.items?.length);
  assert.ok(stalls.length > 10);
  for (const theme of stalls as any[]) {
    const sample = theme.stallSample;
    // These two draw their own menu, straight from the written list.
    const ownMenu = ["rose-reverie", "noir-editorial"].includes(theme.code);
    const demo = (ownMenu ? sample.categories : [sample.pinnedCategory, ...sample.items.map((i: any) => i.category)]).map((c: unknown) => String(c ?? "").split("/").pop()!.trim()).filter(Boolean);
    const seeded = (await loadThemeDemoPayload(theme.code))!.categories.map((c) => c.name);
    const wanted = [...new Set(demo)];
    assert.deepEqual(seeded.slice(0, wanted.length), wanted, theme.code);
  }
});

test("Static FM's vinyl and merch are posted items, with the demo's postage", async () => {
  const payload = (await loadThemeDemoPayload("static-fm"))!;
  for (const item of [payload.pinnedProduct!, ...payload.products]) {
    assert.equal(item.extra?.item_type, "physical", item.name);
    assert.equal(item.extra?.postage_price, 3.49, item.name);
  }
});

test("a new stall gets the demo's example sub-categories, with the same items under each", async () => {
  for (const [code, sub] of Object.entries(SAMPLE_SUBCATEGORIES_BY_THEME)) {
    const payload = await loadThemeDemoPayload(code);
    if (!payload) continue; // La Famous Boutique is never seeded.
    assert.deepEqual(payload.subcategories, { parent: sub.main, names: sub.subs }, code);
    assert.ok(payload.categories.some((c) => c.name === sub.main), `${code} has ${sub.main}`);
    assert.ok(!payload.categories.some((c) => sub.subs.includes(c.name)), `${code} has no clash`);

    const rows = (getThemeByCode(code)!.stallSample as any).items as Array<{ title: string; category: string }>;
    const tree = buildStallThemeCategoryTree({ flatNames: rows.map((r) => r.category), themeCode: code, isSample: true });
    const demo = assignSampleSubcategories(rows, tree);
    const seeded = [...payload.products, payload.pinnedProduct!];
    rows.forEach((row, i) => {
      const item = seeded.find((p) => p.name.toLowerCase() === row.title.toLowerCase())!;
      assert.equal(item.extra!.categoryName, row.category, `${code}: ${row.title}`);
      assert.equal(item.extra!.subcategoryName ?? row.category, demo[i].category, `${code}: ${row.title}`);
    });
  }
});

const SHUFFLED = {
  category_id: "c1",
  product_option_groups: [
    { id: "g2", name: "Size", position: 1, product_option_values: ["S:1", "XL:4", "2XL:5", "XS:0", "L:3", "M:2"].map((v) => ({ id: v, value: v.split(":")[0], position: Number(v.split(":")[1]) })) },
    { id: "g1", name: "Colour", position: 0, product_option_values: [{ id: "b", value: "Paper cream", position: 1 }, { id: "a", value: "Washed black", position: 0 }] },
  ],
};
const SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

test("sizes and colours show in the owner's order, however the database returns them", () => {
  for (const [kit, optionGroups] of Object.entries({ overprintGroups, pegGroups, repvaleGroups, stillblockGroups, freshGroups })) {
    const groups = optionGroups(SHUFFLED);
    assert.deepEqual(groups.map((g) => g.name), ["Colour", "Size"], kit);
    assert.deepEqual(groups[0].values.map((v) => v.value), ["Washed black", "Paper cream"], kit);
    assert.deepEqual(groups[1].values.map((v) => v.value), SIZES, kit);
  }
  const variants = SHUFFLED.product_option_groups[0].product_option_values.map((v) => ({ product_variant_options: [{ option_value_id: v.id }] }));
  assert.deepEqual(pruneOptionGroups(SHUFFLED.product_option_groups, variants as any)[0].product_option_values?.map((v) => v.value), SIZES);
  // Values without a position keep the order they came in.
  assert.deepEqual(valuesInOrder([{ value: "S" }, { value: "M" }, { value: "L" }] as any[]).map((v) => v.value), ["S", "M", "L"]);
});

test("no page lists option values without ordering them, and every query asks for their position", () => {
  const files = ["app", "components", "lib", "themes"].flatMap((dir) =>
    (fs.readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.endsWith("showcase.ts")).map((f) => `${dir}/${f}`));
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(source, /product_option_values( \?\? \[\]\)| \|\| \[\]\))?\??\.(map|flatMap|filter)\(/, file);
    for (const [, fields] of source.matchAll(/product_option_groups\([^()]*product_option_values\(([^()]*)\)/g)) {
      assert.match(fields, /\bposition\b/, file);
    }
  }
});

test("Overprint's demo shows no offer, like a new store; the editor and a store with a code do", () => {
  const offer = { type: "overprint_promo_popup", enabled: true, code: "" };
  assert.equal(offerShown(offer, true, true), false, "demo");
  assert.equal(offerShown(offer, false, false), false, "new store");
  assert.equal(offerShown(offer, true, false), true, "editor");
  assert.equal(offerShown({ ...offer, code: "FIRST" }, false, false), true, "store with a code");
  assert.equal(offerShown({ ...offer, enabled: false, code: "FIRST" }, true, false), false, "switched off");
  assert.equal((applyShowcase(buildThemeFixture(), beautyKlub).store as any).isShowcase, true);
  assert.equal((buildThemeFixture().store as any).isShowcase, undefined);
});

test("every theme whose cards, filters or bag read a product's options gets them from the store", () => {
  const own = /ProductView\.tsx$|ProductPage\.tsx$|showcase\.ts$|options\.ts$/;
  const folders: Array<[string, string]> = [
    ...fs.readdirSync("components/themes").filter((d) => d.endsWith("-kit")).map((d): [string, string] => [d.slice(0, -4).replace("shelike", "she-like"), `components/themes/${d}`]),
    ...fs.readdirSync("themes").map((d): [string, string] => [d, `themes/${d}`]),
  ].filter(([, dir]) => fs.statSync(dir).isDirectory());
  const reading = new Set<string>();
  for (const [code, dir] of folders) {
    for (const file of fs.readdirSync(dir, { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(file) || own.test(file)) continue;
      if (/optionGroups\(|product_option_groups/.test(fs.readFileSync(`${dir}/${file}`, "utf8"))) reading.add(code);
    }
  }
  assert.ok(reading.size >= 10);
  for (const code of reading) assert.ok(CARD_OPTION_THEMES.includes(code), code);
  for (const code of CARD_OPTION_THEMES) assert.ok(getThemeByCode(code), code);
});

test("It Girl's sample products carry the demo's product tabs", async () => {
  const seeded = (await loadThemeDemoPayload("it-girl"))!.products;
  assert.equal(seeded.length, itGirl.products.length);
  for (const product of seeded) {
    assert.ok(product.description, product.name);
    assert.deepEqual(Object.keys((product.extra as any).custom_content.tabs), ["materials", "size_fit", "shipping_returns"]);
  }
  assert.doesNotMatch(fs.readFileSync("themes/it-girl/ProductView.tsx", "utf8"), /ctx\.isPreview \? "/);
});

test("Core's demo footer has no heading of its own, like a new store", () => {
  assert.equal(applyShowcase(buildThemeFixture(), core).store.footer_headline, "");
});

test("the demo product page names the product's category, as a live store does", () => {
  const demo = applyShowcase(buildThemeFixture(), core);
  assert.equal(withCategoryNames(demo.products[0], demo.categories).categories.name, "Dresses");
  const linked = withCategoryNames({ product_categories: [{ category_id: "x" }] }, [{ id: "x", name: "Coats" }]);
  assert.equal(linked.product_categories[0].categories.name, "Coats");
  const plain = { category_id: null };
  assert.equal(withCategoryNames(plain, demo.categories), plain);
});
