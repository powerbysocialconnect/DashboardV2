import { test } from "node:test";
import assert from "node:assert/strict";
import { contrastRatio, resolveNewsletterColours, BUTTON_MIN_CONTRAST, TEXT_MIN_CONTRAST } from "../lib/themes/newsletterContrast";
import motion from "../themes/motion/definition";
import glowing from "../themes/glowing/definition";
import core from "../themes/core/definition";

function tokenDefault(theme: any, key: string): string | undefined {
  return theme.editableTokens?.find((t: any) => t.key === key)?.defaultValue;
}

function newsletterDefault(theme: any, key: string): string | undefined {
  const section = theme.editableSections?.find((s: any) => s.type === "newsletter");
  return section?.fields?.find((f: any) => f.key === key)?.defaultValue;
}

test("contrast ratio matches WCAG reference values", () => {
  assert.equal(contrastRatio("#000000", "#FFFFFF")?.toFixed(2), "21.00");
  assert.equal(contrastRatio("#777777", "#777777")?.toFixed(2), "1.00");
  assert.equal(contrastRatio("var(--pc-surface)", "#FFFFFF"), null);
});

test("short hex is measured the same as long hex", () => {
  assert.equal(contrastRatio("#fff", "#000"), contrastRatio("#FFFFFF", "#000000"));
});

test("hex background: text below 4.5:1 is replaced, button meets 3:1", () => {
  // Dark grey text on a near-black band fails 4.5:1.
  const colours = resolveNewsletterColours("#1A1A1A", "#222222");
  assert.ok(contrastRatio(colours.text, "#1A1A1A")! >= TEXT_MIN_CONTRAST);
  assert.ok(colours.button);
  assert.ok(contrastRatio(colours.button.background, "#1A1A1A")! >= BUTTON_MIN_CONTRAST);
  assert.ok(contrastRatio(colours.button.color, colours.button.background)! >= TEXT_MIN_CONTRAST);
});

test("hex background: a dark accent button on a dark band is replaced (the Motion fault)", () => {
  // The accent button alone cannot be checked here, so the guard always returns a
  // black or white button for measurable backgrounds.
  const colours = resolveNewsletterColours("#1A1A1A", "#FFFFFF");
  assert.equal(colours.text, "#FFFFFF");
  assert.deepEqual(colours.button, { background: "#FFFFFF", color: "#000000" });
});

test("light hex background keeps good text and gets a dark button", () => {
  const colours = resolveNewsletterColours("#FFFFFF", "#111111");
  assert.equal(colours.text, "#111111");
  assert.deepEqual(colours.button, { background: "#000000", color: "#FFFFFF" });
});

test("CSS variable background is left to the theme (nothing to measure)", () => {
  assert.deepEqual(resolveNewsletterColours("var(--pc-surface)", "var(--pc-text)"), {
    text: "var(--pc-text)",
    button: null,
  });
});

test("Motion default band: accent button and text meet the rules on the theme surface", () => {
  const surface = tokenDefault(motion, "surface")!;
  const accent = tokenDefault(motion, "accent")!;
  const text = tokenDefault(motion, "text")!;
  assert.equal(newsletterDefault(motion, "backgroundColor"), "");
  assert.ok(contrastRatio(accent, surface)! >= BUTTON_MIN_CONTRAST);
  assert.ok(contrastRatio(text, surface)! >= TEXT_MIN_CONTRAST);
});

test("Glowing default band: gold accent button is now on a dark band (was 1.69:1 on surface)", () => {
  const bg = newsletterDefault(glowing, "backgroundColor")!;
  assert.equal(bg, "#111111");
  assert.ok(contrastRatio(newsletterDefault(glowing, "textColor")!, bg)! >= TEXT_MIN_CONTRAST);
  const colours = resolveNewsletterColours(bg, newsletterDefault(glowing, "textColor")!);
  assert.ok(contrastRatio(colours.button!.background, bg)! >= BUTTON_MIN_CONTRAST);
});

test("Core newsletter section exists but is off by default", () => {
  const section = core.editableSections.find((s: any) => s.type === "newsletter");
  assert.ok(section, "Core must have a newsletter section for owners to switch on");
  assert.equal(section.defaultEnabled, false);
});
