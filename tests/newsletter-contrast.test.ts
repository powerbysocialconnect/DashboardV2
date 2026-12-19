import { test } from "node:test";
import assert from "node:assert/strict";
import { contrastRatio, resolveNewsletterColours } from "../lib/themes/newsletterContrast";
import core from "../themes/core/definition";

const kept = { text: null, button: null };

test("contrast ratio matches WCAG reference values", () => {
  assert.equal(contrastRatio("#000000", "#FFFFFF")?.toFixed(2), "21.00");
  assert.equal(contrastRatio("#777777", "#777777")?.toFixed(2), "1.00");
  assert.equal(contrastRatio("var(--pc-surface)", "#FFFFFF"), null);
});

test("short hex is measured the same as long hex", () => {
  assert.equal(contrastRatio("#fff", "#000"), contrastRatio("#FFFFFF", "#000000"));
});

test("light band: Glowing gold accent (1.69:1) is kept, label stays", () => {
  const r = resolveNewsletterColours({ band: "#EDE8E0", text: "#111111", accent: "#C8B28A", accentText: "#111111" });
  assert.deepEqual(r, kept);
});

test("light band: Morrowfen and Sable Acre keep their buttons", () => {
  assert.deepEqual(
    resolveNewsletterColours({ band: "#C0CAB6", text: "#2B251E", accent: "#2E2820", accentText: "#FFFFFF" }),
    kept
  );
  assert.deepEqual(
    resolveNewsletterColours({ band: "#D0C4AA", text: "#2E2620", accent: "#332A22", accentText: "#FFFFFF" }),
    kept
  );
});

test("dark band: Motion accent vanishes (1.08:1), gets a white button with black label", () => {
  const r = resolveNewsletterColours({ band: "#1A1A1A", text: "#FFFFFF", accent: "#222724", accentText: "#FFFFFF" });
  assert.equal(r.text, null, "white text on the band passes, so it is kept");
  assert.deepEqual(r.button, { background: "#FFFFFF", color: "#000000" });
});

test("dark band: Northform and Velune accents are replaced", () => {
  const northform = resolveNewsletterColours({ band: "#1A1A1A", text: "#FFFFFF", accent: "#111111", accentText: "#FFFFFF" });
  assert.deepEqual(northform.button, { background: "#FFFFFF", color: "#000000" });
  const velune = resolveNewsletterColours({ band: "#1A1A1A", text: "#FFFFFF", accent: "#331E40", accentText: "#FFFFFF" });
  assert.deepEqual(velune.button, { background: "#FFFFFF", color: "#000000" });
});

test("owner's own accent: a fine accent is kept, a vanishing one is replaced", () => {
  assert.deepEqual(
    resolveNewsletterColours({ band: "#FFFFFF", text: "#111111", accent: "#F27BA8", accentText: "#111111" }),
    kept
  );
  const bad = resolveNewsletterColours({ band: "#1A1A1A", text: "#FFFFFF", accent: "#2A2A2A", accentText: "#FFFFFF" });
  assert.deepEqual(bad.button, { background: "#FFFFFF", color: "#000000" });
});

test("label fails on a passing accent: keep the accent, pick a readable label", () => {
  const r = resolveNewsletterColours({ band: "#FFFFFF", text: "#111111", accent: "#C8B28A", accentText: "#C8B28A" });
  assert.deepEqual(r.button, { background: "#C8B28A", color: "#000000" });
});

test("text that fails 4.5:1 on the band is replaced; passing text is kept", () => {
  const failing = resolveNewsletterColours({ band: "#1A1A1A", text: "#222222", accent: "#C8B28A", accentText: "#111111" });
  assert.equal(failing.text, "#FFFFFF");
  const passing = resolveNewsletterColours({ band: "#1A1A1A", text: "#F5F5F5", accent: "#C8B28A", accentText: "#111111" });
  assert.equal(passing.text, null);
});

test("dark mode: light text and light accent on a dark store are kept", () => {
  const r = resolveNewsletterColours({ band: "#16191A", text: "#EDEDEB", accent: "#D6DCD5", accentText: "#16191A" });
  assert.deepEqual(r, kept);
});

test("CSS variable inputs cannot be measured, so the store values are left alone", () => {
  // Callers pass resolved hex from the tokens; a non-hex value falls back to keeping everything.
  assert.deepEqual(
    resolveNewsletterColours({ band: "var(--pc-surface)", text: "#111111", accent: "#111111", accentText: "#FFFFFF" }),
    kept
  );
});

test("Core newsletter section exists but is off by default", () => {
  const section = core.editableSections.find((s: any) => s.type === "newsletter");
  assert.ok(section, "Core must have a newsletter section for owners to switch on");
  assert.equal(section.defaultEnabled, false);
});
