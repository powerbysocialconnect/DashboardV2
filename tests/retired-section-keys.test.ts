import test from "node:test";
import assert from "node:assert/strict";
import { validateThemeConfig } from "../lib/themes/validateThemeConfig";
import { createAnnouncementBarSection } from "../lib/themes/sectionBuilders";
import type { ThemeDefinition } from "../lib/themes/types";

const theme = (fields: ReturnType<typeof createAnnouncementBarSection>["fields"]) =>
  ({
    code: "retired-keys-test",
    editableTokens: [],
    editableSections: [{ ...createAnnouncementBarSection(), fields }],
  }) as unknown as ThemeDefinition;

const saved = { tokens: {}, sections: { announcement_bar: { text: "Hello", linkLabel: "Shop now", linkUrl: "/collections/all" } } };
const all = createAnnouncementBarSection().fields;

test("announcement link words and address are saved when the theme declares them", () => {
  const result = validateThemeConfig(theme(all), saved);
  assert.equal(result.valid, true);
  assert.equal(result.sanitized?.sections.announcement_bar.linkLabel, "Shop now");
  assert.equal(result.sanitized?.sections.announcement_bar.linkUrl, "/collections/all");
});

test("a theme that retired them drops them without an error", () => {
  const result = validateThemeConfig(theme(all.filter((f) => f.key !== "linkLabel" && f.key !== "linkUrl")), saved);
  assert.equal(result.valid, true);
  assert.equal(result.sanitized?.sections.announcement_bar.text, "Hello");
  assert.equal("linkLabel" in (result.sanitized?.sections.announcement_bar ?? {}), false);
  assert.equal("linkUrl" in (result.sanitized?.sections.announcement_bar ?? {}), false);
});
