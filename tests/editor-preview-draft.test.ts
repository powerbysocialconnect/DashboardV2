import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EDITOR_MESSAGE_TYPES } from "../lib/themes/editorPreviewBridge";
import {
  buildEditorDraftMessage,
  parseEditorDraftMessage,
  resolvePreviewDraft,
  type EditorDraft,
} from "../lib/themes/previewDraft";
import { getAllThemes, getThemeByCode } from "../lib/themes/registry";
import { orderThemeSections, isSectionReorderable } from "../lib/themes/sectionOrder";

const empty: EditorDraft = { themeCode: "core", tokens: {}, sections: {}, order: [], logoUrl: "" };

test("a draft message survives the trip from the editor to the preview", () => {
  const draft: EditorDraft = {
    themeCode: "core",
    tokens: { accentColor: "#112233" },
    sections: { hero: { heading: "Hello", items: [{ title: "One" }] } },
    order: ["hero"],
    logoUrl: "https://example.com/logo.png",
  };
  const message = structuredClone(buildEditorDraftMessage(draft));
  assert.equal(message.type, "pixeo:editor:draft");
  assert.deepEqual(parseEditorDraftMessage(message, "core"), draft);
});

test("other messages and drafts for another theme are ignored", () => {
  assert.equal(parseEditorDraftMessage(null, "core"), null);
  assert.equal(parseEditorDraftMessage("pixeo:editor:draft", "core"), null);
  assert.equal(parseEditorDraftMessage({ type: EDITOR_MESSAGE_TYPES.HIGHLIGHT, payload: empty }, "core"), null);
  assert.equal(parseEditorDraftMessage(buildEditorDraftMessage(empty), "velune"), null);
  assert.equal(parseEditorDraftMessage({ type: EDITOR_MESSAGE_TYPES.DRAFT }, "core"), null);
});

test("a malformed draft falls back to safe empty values", () => {
  const parsed = parseEditorDraftMessage(
    {
      type: EDITOR_MESSAGE_TYPES.DRAFT,
      payload: { themeCode: "core", tokens: [], sections: { hero: "x", footer: { a: 1 } }, order: [1, "hero"], logoUrl: 5 },
    },
    "core"
  );
  assert.deepEqual(parsed, {
    themeCode: "core",
    tokens: {},
    sections: { footer: { a: 1 } },
    order: ["hero"],
    logoUrl: "",
  });
});

test("every theme renders an edited word, colour and order from a draft", () => {
  const themes = getAllThemes();
  assert.ok(themes.some((t) => t.websiteOnly), "a website theme is covered");
  for (const theme of themes) {
    const section = theme.editableSections.find((s) => s.fields.some((f) => f.type === "text"))!;
    const field = section.fields.find((f) => f.type === "text")!;
    const colour = theme.editableTokens!.find((t) => t.type === "color")!;
    const movable = theme.editableSections.filter(isSectionReorderable).map((s) => s.id);
    const order = orderThemeSections(theme, [...movable].reverse()).map((s) => s.id);

    for (const trusted of [true, false]) {
      const out = resolvePreviewDraft(
        theme,
        { tokens: { [colour.key]: "#123456" }, sections: { [section.id]: { [field.key]: "New words" } }, order },
        trusted
      );
      assert.equal(out.settings[colour.key], "#123456", `${theme.code} colour`);
      assert.equal(out.sections.find((s) => s.id === section.id)?.[field.key], "New words", `${theme.code} words`);
      assert.deepEqual(out.sections.map((s) => s.id), order, `${theme.code} order`);
    }
  }
});

test("an owner's draft is validated, so an unsafe value falls back to the theme", () => {
  const theme = getThemeByCode("core")!;
  const colour = theme.editableTokens!.find((t) => t.type === "color")!;
  const bad = { tokens: { [colour.key]: "red;}body{display:none" }, sections: {}, order: [] };
  assert.notEqual(resolvePreviewDraft(theme, bad, false).settings[colour.key], bad.tokens[colour.key]);
});

test("the editor keeps the draft out of the preview address, so typing never reloads it", () => {
  const source = readFileSync("components/theme-editor/ThemeEditor.tsx", "utf8");
  const start = source.indexOf("const computedPreviewUrl = useMemo");
  const memo = source.slice(start, source.indexOf("const draftMessage", start));
  const deps = memo.slice(memo.lastIndexOf("}, ["));
  assert.doesNotMatch(deps, /\b(tokens|sections|sectionOrder|logoUrl)\b/);
  assert.doesNotMatch(memo, /params\.set\("(tokens|sections|order|logoUrl)"/);
});

test("a draft saved under the legacy code 'portfolio' reaches the Groundwork preview", () => {
  // The editor keeps the saved code ("portfolio"); the preview route renders the canonical code.
  const legacy: EditorDraft = { ...empty, themeCode: "portfolio", tokens: { accentColor: "#123456" } };
  const parsed = parseEditorDraftMessage(structuredClone(buildEditorDraftMessage(legacy)), "groundwork");
  assert.ok(parsed, "the draft must not be dropped by a code mismatch");
  assert.equal(parsed.themeCode, "groundwork");
  assert.deepEqual(parsed.tokens, { accentColor: "#123456" });
});

test("a canonical draft still reaches a legacy-coded preview, and other themes stay ignored", () => {
  const canonical: EditorDraft = { ...empty, themeCode: "groundwork" };
  assert.ok(parseEditorDraftMessage(buildEditorDraftMessage(canonical), "portfolio"));
  assert.equal(parseEditorDraftMessage(buildEditorDraftMessage({ ...empty, themeCode: "portfolio" }), "core"), null);
});
