import test from "node:test";
import assert from "node:assert/strict";
import { validateThemeConfig } from "../lib/themes/validateThemeConfig";
import { createAnnouncementBarSection } from "../lib/themes/sectionBuilders";
import { getThemeByCode } from "../lib/themes/registry";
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

const barOf = (code: string, bar: Record<string, unknown>) =>
  validateThemeConfig(getThemeByCode(code)!, { tokens: {}, sections: { announcement_bar: bar } });

test("La Famous still drops its old saved keys without an error", () => {
  const result = barOf("la-famous-boutique", { text: "Hello", linkLabel: "Shop now", linkUrl: "/collections/all" });
  assert.equal(result.valid, true);
  assert.equal("linkLabel" in result.sanitized.sections.announcement_bar, false);
  assert.equal("linkUrl" in result.sanitized.sections.announcement_bar, false);
  const looks = validateThemeConfig(getThemeByCode("la-famous-boutique")!, { tokens: {}, sections: { irl_looks: { look1ProductId: "a", look4ProductId: "b" } } });
  assert.equal(looks.valid, true);
  assert.equal("look1ProductId" in looks.sanitized.sections.irl_looks, false);
});

test("Fresh and Fit keeps both link fields", { skip: getThemeByCode("fresh-and-fit")?.code !== "fresh-and-fit" }, () => {
  const result = barOf("fresh-and-fit", { text: "Hello", linkLabel: "Shop now", linkUrl: "/collections/all" });
  assert.equal(result.valid, true);
  assert.equal(result.sanitized.sections.announcement_bar.linkLabel, "Shop now");
  assert.ok(result.sanitized.sections.announcement_bar.linkUrl);
});

test("an unsafe announcement link is refused, as text or as a picked link", () => {
  for (const linkUrl of ["javascript:alert(1)", { type: "custom", url: "javascript:alert(1)" }, "data:text/html,x", "//evil.example"]) {
    const result = validateThemeConfig(theme(all), { tokens: {}, sections: { announcement_bar: { linkUrl } } });
    assert.equal(result.valid, false, JSON.stringify(linkUrl));
    assert.equal(result.sanitized.sections.announcement_bar.linkUrl, undefined);
  }
});
