import test from "node:test";
import assert from "node:assert/strict";
import {
  BUTTON_TOKEN_AUTO,
  BUTTON_TOKENS,
  buttonLookOf,
  MAIN_LOOK,
  buttonColourProps,
  buttonColourStyle,
  contrastRatio,
  hoverColour,
  isReadablePair,
  readButtonColour,
  siteButtonVars,
  withButtonColours,
} from "../lib/themes/buttonColours";
import { colorSetValues } from "../lib/themes/colorSets";
import { inferSectionZone } from "../lib/themes/fieldFiltering";
import { getAllThemes } from "../lib/themes/registry.generated";

test("old data (no button fields) keeps today's look", () => {
  assert.deepEqual(siteButtonVars({}), {});
  assert.deepEqual(siteButtonVars(BUTTON_TOKEN_AUTO), {});
  const style = buttonColourStyle({ ctaLabel: "Shop" }, "ctaLabel", "main", MAIN_LOOK) as Record<string, string>;
  assert.equal(style["--pc-btn-bg"], undefined);
  assert.equal(style["--pc-bc-bg"], "var(--pc-btn-bg, var(--pc-accent))");
});

test("a custom choice sets fill, text and an automatic hover", () => {
  const data = { ctaLabelColour: "custom", ctaLabelColourFill: "#112233", ctaLabelColourText: "#ffffff" };
  assert.equal(readButtonColour(data, "ctaLabel").custom, true);
  const style = buttonColourStyle(data, "ctaLabel", "main", MAIN_LOOK) as Record<string, string>;
  assert.equal(style["--pc-btn-bg"], "#112233");
  assert.equal(style["--pc-btn-fg"], "#ffffff");
  assert.ok(style["--pc-btn-bg-hover"]);
  assert.notEqual(style["--pc-btn-bg-hover"], "#112233");
  assert.equal(buttonColourProps(data, "ctaLabel", "main", MAIN_LOOK).className, "pc-bc");
});

test("fill and text saved but mode not Custom are ignored", () => {
  const data = { ctaLabelColour: "", ctaLabelColourFill: "#112233", ctaLabelColourText: "#ffffff" };
  assert.equal(readButtonColour(data, "ctaLabel").custom, false);
});

test("hover is darker on a light fill and lighter on a dark fill", () => {
  const light = hoverColour("#f0f0f0")!;
  const dark = hoverColour("#101010")!;
  assert.ok(contrastRatio(light, "#000000")! < contrastRatio("#f0f0f0", "#000000")!);
  assert.ok(contrastRatio(dark, "#000000")! > contrastRatio("#101010", "#000000")!);
});

test("contrast under 4.5 is flagged, readable pairs are not", () => {
  assert.equal(isReadablePair("#ffffff", "#fefefe"), false);
  assert.equal(isReadablePair("#000000", "#ffffff"), true);
});

test("site-wide button colours only appear once the owner sets them", () => {
  const vars = siteButtonVars({ buttonFill: "#aa0000", buttonText: "#ffffff" });
  assert.equal(vars["--pc-btn-bg"], "#aa0000");
  assert.equal(vars["--pc-btn-fg"], "#ffffff");
  assert.equal(vars["--pc-btn2-bg"], undefined);
});

test("withButtonColours adds the site-wide group and companion fields to every theme", () => {
  for (const theme of getAllThemes()) {
    const keys = (theme.editableTokens ?? []).map((t: any) => t.key);
    for (const t of BUTTON_TOKENS) assert.ok(keys.includes(t.key), `${theme.code} has ${t.key}`);
    const again = withButtonColours(theme);
    assert.equal(again.editableTokens?.length, theme.editableTokens?.length, "does not add twice");
  }
  const hero = getAllThemes().find((t) => t.code === "core")!.editableSections.find((s) => s.fields.some((f) => f.buttonColour))!;
  const label = hero.fields.find((f) => f.buttonColour)!.key;
  const fieldKeys = hero.fields.map((f) => f.key);
  assert.ok(fieldKeys.includes(`${label}Colour`));
  assert.ok(fieldKeys.includes(`${label}ColourFill`));
  assert.ok(fieldKeys.includes(`${label}ColourText`));
});

test("colour sets reset site-wide button colours but have no way to touch per-button choices", () => {
  const core = getAllThemes().find((t) => t.code === "core")!;
  const values = colorSetValues(
    { name: "x", background: "#fff", surface: "#eee", text: "#111", accent: "#c00", accentText: "#fff" } as any,
    core.editableTokens ?? []
  );
  assert.equal(values.buttonFill, BUTTON_TOKEN_AUTO.buttonFill);
  assert.equal(values.accent, "#c00");
  assert.equal(Object.keys(values).some((k) => k.endsWith("ColourFill")), false);
});

test("announcement bar sits in the header zone", () => {
  assert.equal(inferSectionZone({ id: "announcement_bar", type: "announcement_bar" }), "header");
  assert.equal(inferSectionZone({ id: "site_footer", type: "footer" }), "footer");
  assert.equal(inferSectionZone({ id: "hero", type: "hero" }), "page");
});

test("low-contrast warning sits under its own pair and names it", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("components/theme-editor/ThemeFieldEditor.tsx", "utf8");
  const main = src.indexOf('data-testid="theme-buttons-warning-main"');
  const second = src.indexOf('data-testid="theme-buttons-warning-second"');
  const secondFields = src.indexOf(`withAuto(buttons.filter((t) => t.key.startsWith("button2")))`);
  assert.ok(main > 0 && second > main, "both warnings exist, main first");
  assert.ok(main < secondFields, "main warning comes before the second button fields");
  assert.ok(secondFields < second, "second warning comes after the second button fields");
  assert.match(src, /Main button: \{LOW_CONTRAST_WARNING/);
  assert.match(src, /Second button: \{LOW_CONTRAST_WARNING/);
});

test("Auto swatches and the readability check use the real colours of each theme", async () => {
  const { autoButtonColours, effectiveButtonPair, buttonLookOf } = await import("../lib/themes/buttonColours");
  const tokens = { background: "#FFFFFF", surface: "#F3F3EE", text: "#171915", accent: "#D4F56C", accentText: "#141610" };
  const portfolio = getAllThemes().find((t) => t.code === "groundwork")!;
  // Portfolio second button is dark with light text, not the soft panel colour.
  assert.deepEqual(autoButtonColours(portfolio.buttonLooks, "second", tokens), { fill: "#171915", text: "#FFFFFF" });
  assert.deepEqual(autoButtonColours(portfolio.buttonLooks, "main", tokens), { fill: "#D4F56C", text: "#141610" });
  // Only the fill is Custom: the text half is the real light text, so a light fill is flagged.
  const light = effectiveButtonPair(portfolio.buttonLooks, "second", { ...tokens, button2Fill: "#F0F0F0" });
  assert.equal(light.custom, true);
  assert.equal(light.text, "#FFFFFF");
  assert.equal(isReadablePair(light.fill, light.text), false);
  // A dark custom fill is fine, and nothing is flagged while on Auto.
  const dark = effectiveButtonPair(portfolio.buttonLooks, "second", { ...tokens, button2Fill: "#222222" });
  assert.equal(isReadablePair(dark.fill, dark.text), true);
  assert.equal(effectiveButtonPair(portfolio.buttonLooks, "second", tokens).custom, false);
  // Outline (transparent) takes the page colour behind it.
  const bk = getAllThemes().find((t) => t.code === "beauty-klub")!;
  assert.equal(autoButtonColours(bk.buttonLooks, "second", tokens).fill, "#FFFFFF");
  // Hints differ per theme, and the default says a theme with no second buttons has none.
  assert.notEqual(buttonLookOf(portfolio.buttonLooks, "second").hint, buttonLookOf(undefined, "second").hint);
  const core = getAllThemes().find((t) => t.code === "core")!;
  assert.match(String(core.editableTokens?.find((t: any) => t.key === "button2Fill")?.helpText), /no second-style buttons/);
  assert.match(String(portfolio.editableTokens?.find((t: any) => t.key === "button2Fill")?.helpText), /header button/);
});

test("button colours never decide a colour set's selected state, and undo still restores them", async () => {
  const { isColorSetSelected, canUndoColorSet } = await import("../lib/themes/colorSets");
  const core = getAllThemes().find((t) => t.code === "core")!;
  const tokens = core.editableTokens ?? [];
  const set = { name: "x", background: "#ffffff", surface: "#eeeeee", text: "#111111", accent: "#cc0000", accentText: "#ffffff" } as any;
  const applied = colorSetValues(set, tokens);
  const withCustomButtons = { ...applied, buttonFill: "#0044cc", button2Text: "#00aa00" };
  assert.equal(isColorSetSelected(set, tokens, withCustomButtons), true);
  assert.equal(canUndoColorSet(applied, tokens, withCustomButtons), true);
  assert.equal(isColorSetSelected(set, tokens, { ...withCustomButtons, accent: "#123456" }), false);
  // Undo data still carries the owner's button colours.
  const { readFileSync } = await import("node:fs");
  const picker = readFileSync("components/theme-editor/ColorSetPicker.tsx", "utf8");
  assert.ok(/previous\[key\] = String\(values\[key\]/.test(picker));
  assert.ok(applied.buttonFill !== undefined, "a set resets button colours, so previous must hold them");
});

test("Second button fields only show in themes that have second-style buttons", async () => {
  const { themeHasSecondButtons } = await import("../lib/themes/buttonColours");
  const { readFileSync } = await import("node:fs");
  const core = getAllThemes().find((t) => t.code === "core")!;
  const portfolio = getAllThemes().find((t) => t.code === "groundwork")!;
  assert.equal(themeHasSecondButtons(core.buttonLooks), false);
  assert.equal(themeHasSecondButtons(portfolio.buttonLooks), true);
  const src = readFileSync("components/theme-editor/ThemeFieldEditor.tsx", "utf8");
  assert.ok(src.includes("hasSecond &&"));
});

test("the default Main button hint is true for every theme", () => {
  assert.equal(buttonLookOf(undefined, "main").hint, "Buttons in the page sections. Some theme buttons keep their own colour.");
});
