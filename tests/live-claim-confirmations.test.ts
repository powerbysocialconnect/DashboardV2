import test from "node:test";
import assert from "node:assert/strict";
import { getThemeByCode } from "../lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "../lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig, validateThemeConfig } from "../lib/themes/validateThemeConfig";
import {
  applyLiveHonestWords,
  applySectionFieldEdit,
  CONFIRMED_SAMPLES_KEY,
  getLiveSampleFieldState,
  isClaimSampleField,
  toggleConfirmedSample,
} from "../lib/themes/liveHonestWords";

test("Claim fields helper still classifies promise wording accurately", () => {
  assert.equal(isClaimSampleField("announcement_bar", "text", "Welcome"), true);
  assert.equal(isClaimSampleField("newsletter", "subheading", "Early access and 10% off your first order."), true);
  assert.equal(isClaimSampleField("hero", "overlayHeading", "Welcome"), false);
});

test("Old _confirmedSamples data loads, validates, and renders safely without errors", () => {
  const theme = getThemeByCode("motion")!;
  const stored = {
    tokens: {},
    sections: {
      hero: {
        enabled: true,
        overlayHeading: "Find your own pace.",
        [CONFIRMED_SAMPLES_KEY]: ["overlayHeading"],
      },
      announcement_bar: {
        enabled: true,
        text: "Welcome to the studio",
        [CONFIRMED_SAMPLES_KEY]: ["text"],
      },
    },
  };

  const validated = validateThemeConfig(theme, stored);
  assert.equal(validated.valid, true, JSON.stringify(validated.errors));
  const sanitized = sanitizeStoredConfig(theme, stored);
  const merged = mergeThemeConfigWithDefaults(theme, sanitized);

  const live = applyLiveHonestWords({
    themeCode: "motion",
    sections: theme.editableSections.map((d) => ({ id: d.id, type: d.type, ...merged.sections[d.id] })),
    settings: {},
    isPreview: false,
  });
  const ann = live.sections.find((s: any) => s.id === "announcement_bar");
  const hero = live.sections.find((s: any) => s.id === "hero");
  assert.equal(ann.enabled, true);
  assert.equal(ann.text, "Welcome to the studio");
  assert.equal(hero.overlayHeading, "Find your own pace.");
});

test("applySectionFieldEdit and toggleConfirmedSample remain safe for legacy state", () => {
  const confirmed = toggleConfirmedSample({}, "overlayHeading", true);
  assert.deepEqual(confirmed, ["overlayHeading"]);
  const edited = applySectionFieldEdit(
    { overlayHeading: "Old", [CONFIRMED_SAMPLES_KEY]: ["overlayHeading"] },
    "overlayHeading",
    "Owner heading"
  );
  assert.equal(edited.overlayHeading, "Owner heading");
  assert.equal(edited[CONFIRMED_SAMPLES_KEY], undefined);
  assert.equal(getLiveSampleFieldState("motion", "hero", "hero", "overlayHeading", "Find your own pace."), null);
});
