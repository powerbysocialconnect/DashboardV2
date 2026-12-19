import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import {
  canUndoColorSet,
  colorSetValues,
  isColorSetSelected,
  OPTIONAL_COLOR_SET_KEYS,
  usableColorSets,
} from "@/lib/themes/colorSets";
import { isOwnerHiddenField, OWNER_HIDDEN_FIELD_KEYS } from "@/lib/themes/fieldFiltering";
import { getThemeByCode } from "@/lib/themes/registry";

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const THEMES = ["beauty-klub", "core", "glowing", "morrowfen", "motion", "northform", "rosethimble", "sableacre", "velune"];

test("every theme offers colour sets that only fill real colour settings", () => {
  for (const code of THEMES) {
    const def = getThemeByCode(code);
    assert.ok(def, code);
    const sets = usableColorSets(def!.brandingSpec?.colorPresets);
    assert.ok(sets.length > 0, `${code} has colour sets`);
    const tokenKeys = new Set((def!.editableTokens ?? []).map((t) => t.key));
    for (const set of sets) {
      const values = colorSetValues(set, def!.editableTokens ?? []);
      assert.ok(Object.keys(values).length > 0);
      for (const key of Object.keys(values)) {
        assert.ok(tokenKeys.has(key), `${code}/${set.name} sets only theme colours (${key})`);
        assert.ok(
          ["background", "surface", "text", "accent", "accentText", "buttonFill", "buttonText", "button2Fill", "button2Text", ...OPTIONAL_COLOR_SET_KEYS].includes(key as never),
          `${code}/${set.name} writes an unexpected colour key (${key})`
        );
      }
    }
  }
});

test("a colour set changes only colours; hand edits afterwards still win; selected state follows values", () => {
  const def = getThemeByCode("northform")!;
  const tokens = def.editableTokens!;
  const noir = usableColorSets(def.brandingSpec?.colorPresets).find((s) => s.name === "Noir")!;
  const before: Record<string, unknown> = { headingFont: "Inter", radius: "4", background: "#ffffff" };
  const next = { ...before, ...colorSetValues(noir, tokens) };
  assert.equal(next.headingFont, "Inter");
  assert.equal(next.radius, "4");
  assert.equal(next.background, noir.background);
  assert.equal(isColorSetSelected(noir, tokens, next), true);
  const edited = { ...next, accent: "#ff0000" };
  assert.equal(isColorSetSelected(noir, tokens, edited), false);
  assert.equal(isColorSetSelected(noir, tokens, { background: noir.background.toLowerCase(), surface: noir.surface, text: noir.text, accent: noir.accent, accentText: noir.accentText }), true);
});

test("editor shows colour sets on every plan (no plan gate) in the Theme settings pane", () => {
  const editor = read("components/theme-editor/ThemeEditor.tsx");
  assert.ok(editor.includes("ColorSetPicker"));
  assert.ok(!/planSlug|themeCustomization|entitlements/.test(read("components/theme-editor/ColorSetPicker.tsx")));
  assert.ok(/function applyColorSet[\s\S]{0,200}setTokens/.test(editor), "applies to draft tokens only");
});

test("store name field is hidden from owners and its saved value is kept", () => {
  assert.ok(OWNER_HIDDEN_FIELD_KEYS.includes("logoText"));
  assert.ok(isOwnerHiddenField({ key: "logoText" }));
  assert.ok(isOwnerHiddenField({ key: "brandName" }));
  assert.ok(!isOwnerHiddenField({ key: "tagline" }));
  const fe = read("components/theme-editor/ThemeFieldEditor.tsx");
  assert.ok(fe.includes("!isOwnerHiddenField(field)"));
  // hiding only filters what is shown; nothing deletes the saved value
  assert.ok(!/delete\s+\w+\.logoText|logoText:\s*undefined/.test(fe));
});

test("all 9 live headers and footers show the store name before any saved override", () => {
  for (const code of THEMES) {
    const header = read(`themes/${code}/Header.tsx`);
    const footer = read(`themes/${code}/Footer.tsx`);
    assert.ok(!/logoText\s*\|\|\s*(store\??\.name|brand\.name)/.test(header), `${code} header`);
    assert.ok(!/brandName\s*\|\|\s*(store\??\.name|brand\.name)/.test(footer), `${code} footer`);
    if (code === "beauty-klub") {
      assert.ok(/brand\.name\s*\|\|\s*str\(h\.logoText\)/.test(header));
      assert.ok(/brand\.name\s*\|\|\s*str\(s\.brandName\)/.test(footer));
    } else {
      assert.ok(/store\?\.name\s*\|\|\s*headerSection\.logoText/.test(header), `${code} header name first`);
      assert.ok(/store\?\.name\s*\|\|\s*footerSection\.brandName/.test(footer), `${code} footer name first`);
    }
  }
});

test("broken logo or icon addresses show a placeholder and a plain message", () => {
  const card = read("components/dashboard/BrandSettingsCard.tsx");
  assert.equal((card.match(/onError=\{\(\) => markBroken/g) ?? []).length, 3);
  assert.ok(card.includes("We could not load this logo"));
  assert.ok(card.includes("We could not load this picture"));
  assert.ok(existsSync(new URL("../components/theme-editor/ColorSetPicker.tsx", import.meta.url)));
  assert.ok(readdirSync(new URL("../themes", import.meta.url)).length >= 9);
});

test("Themes page: one Your theme card, no duplicate buttons, no jargon box, gallery without the active theme", () => {
  const page = read("app/dashboard/theme/page.tsx").replace(/\r/g, "");
  assert.ok(!page.includes("Customise sections"));
  assert.ok(!page.includes("Preview Live Store"));
  assert.ok(!page.includes("Active Theme Details"));
  assert.ok(!page.includes("Design Tokens"));
  assert.ok(!page.includes("Editable Sections"));
  assert.ok(page.includes('data-testid="your-theme-card"'));
  assert.ok(page.includes('isSiteMode ? "View website" : "View your store"'));
  assert.ok(read("components/dashboard/dashboard-shell.tsx").includes('isSiteMode ? "View website" : "View your store"'));
  assert.equal(page.split("Customise\n").length - 1, 1, "exactly one Customise button");
  assert.ok(page.includes("Other themes"));
  assert.ok(page.includes("allThemes.filter((t) => t.code !== activeCode)"));
  assert.ok(page.includes("getPageCount(otherThemes.length"));
});

test("colour-set Undo is offered only while the colours still equal the applied set, and resets per theme", () => {
  const def = getThemeByCode("northform")!;
  const tokens = def.editableTokens!;
  const noir = usableColorSets(def.brandingSpec?.colorPresets).find((s) => s.name === "Noir")!;
  const applied = colorSetValues(noir, tokens);
  assert.equal(canUndoColorSet(applied, tokens, { ...applied }), true);
  // a hand change afterwards, a discard or another theme's values: no Undo
  assert.equal(canUndoColorSet(applied, tokens, { ...applied, accent: "#ff0000" }), false);
  assert.equal(canUndoColorSet(applied, tokens, {}), false);
  assert.equal(canUndoColorSet({}, tokens, {}), false);
  const editor = read("components/theme-editor/ThemeEditor.tsx");
  assert.equal((editor.match(/<ColorSetPicker\s+key=\{themeCode\}/g) || []).length, 2, "both pickers restart on theme change");
  assert.ok(/canUndoColorSet\(undo\.applied/.test(read("components/theme-editor/ColorSetPicker.tsx")));
});
