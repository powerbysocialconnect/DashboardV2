import test from "node:test";
import assert from "node:assert/strict";
import { motionTheme } from "@/themes/motion/definition";

/** WCAG contrast ratio between two #RRGGBB colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const channels = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const night = motionTheme.brandingSpec?.colorPresets.find((p) => p.name === "Night Session");

test("Motion Night Session preset is defined", () => {
  assert.ok(night, "Night Session preset missing");
});

test("Night Session text pairs meet 4.5:1 on their real backgrounds", () => {
  assert.ok(night);
  const surface = night.surface ?? night.background;
  const muted = night.muted;
  assert.ok(muted, "Night Session must define a muted colour");

  const pairs: Array<[string, string, string]> = [
    ["body text on page", night.text, night.background],
    ["body text on card", night.text, surface],
    ["muted text on page", muted, night.background],
    ["muted text on card", muted, surface],
    ["accent text on page", night.accent, night.background],
    ["accent text on card", night.accent, surface],
    ["strip text on strip band", night.motion_stripText ?? night.text, night.motion_stripBg ?? "#D6DCD5"],
    ["button text on button", night.accentText ?? "#FFFFFF", night.accent],
  ];

  for (const [label, fg, bg] of pairs) {
    const ratio = contrast(fg, bg);
    assert.ok(ratio >= 4.5, `${label}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs 4.5:1`);
  }
});

test("Presets without strip colours keep the Motion strip band", () => {
  const studioWhite = motionTheme.brandingSpec?.colorPresets.find((p) => p.name === "Studio White");
  assert.ok(studioWhite);
  assert.equal(studioWhite.motion_stripBg, undefined);
  assert.equal(studioWhite.motion_stripText, undefined);
  const band = motionTheme.editableTokens?.find((t) => t.key === "motion_stripBg");
  assert.equal(band?.defaultValue, "#D6DCD5");
});

test("Night Session keeps its colours; only muted and the strip are added", () => {
  assert.ok(night);
  assert.equal(night.background, "#16191A");
  assert.equal(night.surface, "#222724");
  assert.equal(night.text, "#EDEDEB");
  assert.equal(night.accent, "#D6DCD5");
  assert.equal(night.accentText, "#16191A");
});

test("Night Session colour set writes soft text and the dark strip band", async () => {
  const { colorSetValues } = await import("@/lib/themes/colorSets");
  assert.ok(night);
  const presets = motionTheme.brandingSpec?.colorPresets ?? [];
  const tokens = motionTheme.editableTokens ?? [];
  const values = colorSetValues(night, tokens, presets);
  assert.equal(values.muted, "#9AA39C");
  assert.equal(values.motion_stripBg, "#222724");
  assert.equal(values.motion_stripText, "#EDEDEB");
});

test("Switching to a set without strip colours resets the band and soft text", async () => {
  const { colorSetValues } = await import("@/lib/themes/colorSets");
  const presets = motionTheme.brandingSpec?.colorPresets ?? [];
  const tokens = motionTheme.editableTokens ?? [];
  const studioWhite = presets.find((p) => p.name === "Studio White");
  assert.ok(studioWhite);
  const values = colorSetValues(studioWhite, tokens, presets);
  assert.equal(values.muted, "");
  assert.equal(values.motion_stripBg, "");
  assert.equal(values.motion_stripText, "");
});

test("Themes whose sets never use these tokens get no extra colour keys", async () => {
  const { colorSetValues } = await import("@/lib/themes/colorSets");
  const { veluneTheme: velune } = await import("@/themes/velune/definition");
  const preset = velune.brandingSpec?.colorPresets[0];
  assert.ok(preset);
  const values = colorSetValues(preset, velune.editableTokens ?? [], velune.brandingSpec?.colorPresets);
  assert.equal("muted" in values, false);
  assert.equal("motion_stripBg" in values, false);
  assert.equal("motion_stripText" in values, false);
});

test("Fresh Motion store: first colour set shows selected; picking Night moves the selection and back again", async () => {
  const { colorSetValues, isColorSetSelected, usableColorSets } = await import("@/lib/themes/colorSets");
  const presets = motionTheme.brandingSpec?.colorPresets ?? [];
  const tokens = motionTheme.editableTokens ?? [];
  const sets = usableColorSets(presets);
  // The editor passes tokenValuesWithDefaults: a fresh store shows every token's default.
  const fresh: Record<string, unknown> = Object.fromEntries(tokens.map((t) => [t.key, t.defaultValue]));
  const selectedNames = (values: Record<string, unknown>) =>
    sets.filter((s) => isColorSetSelected(s, tokens, values, sets)).map((s) => s.name);

  assert.deepEqual(selectedNames(fresh), [sets[0].name]);

  const afterNight = { ...fresh, ...colorSetValues(night!, tokens, presets) };
  assert.deepEqual(selectedNames(afterNight), ["Night Session"]);

  const studioWhite = sets.find((s) => s.name === "Studio White");
  assert.ok(studioWhite);
  const backToWhite = { ...afterNight, ...colorSetValues(studioWhite, tokens, presets) };
  assert.ok(selectedNames(backToWhite).includes("Studio White"));
  assert.ok(!selectedNames(backToWhite).includes("Night Session"));
});
