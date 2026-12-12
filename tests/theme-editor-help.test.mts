import test from "node:test";
import assert from "node:assert/strict";
import {
  getThemeEditorHelp,
  THEME_EDITOR_GLOSSARY,
  THEME_EDITOR_HELP,
  toOwnerFacingTerm,
} from "../lib/theme-editor/helpContent.ts";

test("owner-facing glossary replaces the editor's internal terms", () => {
  assert.deepEqual(THEME_EDITOR_GLOSSARY, {
    Section: "Part of the page",
    Block: "Item",
    "Repeater item": "Item",
    Template: "Page type",
    Anchor: "Jump link",
    "Anchor ID": "Jump link",
    Slug: "Web address",
    Handle: "Web address",
    Token: "Theme colour or font",
    Collection: "Category",
  });
  assert.equal(toOwnerFacingTerm("Slug"), "Web address");
  assert.equal(toOwnerFacingTerm("Unmapped wording"), "Unmapped wording");
});

test("help is available for all shared theme parts and theme settings", () => {
  assert.equal(Object.keys(THEME_EDITOR_HELP).length, 30);
  for (const [key, content] of Object.entries(THEME_EDITOR_HELP)) {
    assert.ok(content.title, `${key} needs a title`);
    assert.ok(content.text.length > 20 && content.text.length < 180, `${key} needs a short useful tip`);
  }
  assert.equal(getThemeEditorHelp("section.hero")?.title, "Main picture and message");
  assert.equal(getThemeEditorHelp("section.category_circles")?.title, "Category circles");
  assert.equal(getThemeEditorHelp("section.hero_wordmark")?.title, "Big store name on the main banner");
  assert.equal(getThemeEditorHelp("section.sticky_buy_bar")?.title, "Buy button that follows you as you scroll");
  assert.equal(getThemeEditorHelp("section.unknown"), undefined);
});

test("help copy avoids jargon and unsupported claims", () => {
  const copy = Object.values(THEME_EDITOR_HELP).map(({ title, text }) => `${title} ${text}`).join(" ").toLowerCase();
  for (const jargon of ["anchor", "slug", "template", "repeater", "token", "section", "block"]) {
    assert.equal(copy.includes(jargon), false, `help copy includes ${jargon}`);
  }
  assert.match(copy, /genuine customer feedback only/);
  assert.match(copy, /offer banner use this for a current offer only/);
});
