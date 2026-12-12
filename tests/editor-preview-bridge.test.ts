import test from "node:test";
import assert from "node:assert/strict";
import {
  EDITOR_MESSAGE_TYPES,
  buildEditorInlineEditMessage,
  buildEditorSelectMessage,
  formatEditorPartLabel,
  isEditorPreviewContext,
} from "../lib/themes/editorPreviewBridge";

test("isEditorPreviewContext never activates on a live store or top-level preview tab", () => {
  const sameWin = {};
  assert.equal(isEditorPreviewContext(false, { self: sameWin, top: sameWin, location: { search: "" } }), false);
  assert.equal(isEditorPreviewContext(true, { self: sameWin, top: sameWin, location: { search: "?editor=1" } }), false);

  const iframeWin = { self: {}, top: {} };
  assert.equal(isEditorPreviewContext(false, { ...iframeWin, location: { search: "" } }), false);
  assert.equal(isEditorPreviewContext(true, { ...iframeWin, location: { search: "" } }), true);
  assert.equal(isEditorPreviewContext(false, { ...iframeWin, location: { search: "?editor=1" } }), true);
  assert.equal(isEditorPreviewContext(false, { ...iframeWin, location: { search: "?previewDraft=1" } }), true);
});

test("buildEditorSelectMessage matches ThemeEditor pixeo:editor:select contract", () => {
  const msg = buildEditorSelectMessage({ sectionId: "hero", fieldKey: "overlayHeading" });
  assert.deepEqual(msg, {
    type: EDITOR_MESSAGE_TYPES.SELECT,
    payload: { sectionId: "hero", fieldKey: "overlayHeading" },
  });

  const blockMsg = buildEditorSelectMessage({
    sectionId: "promo_tiles",
    repeaterKey: "tiles",
    blockIndex: 1,
    blockId: "1",
    fieldKey: "title",
  });
  assert.deepEqual(blockMsg, {
    type: EDITOR_MESSAGE_TYPES.SELECT,
    payload: {
      sectionId: "promo_tiles",
      repeaterKey: "tiles",
      blockIndex: 1,
      blockId: "1",
      fieldKey: "title",
    },
  });
});

test("buildEditorInlineEditMessage emits plain-text and repeater payloads", () => {
  const topLevel = buildEditorInlineEditMessage(
    { sectionId: "hero", fieldKey: "overlayHeading" },
    "Autumn Collection"
  );
  assert.deepEqual(topLevel, {
    type: EDITOR_MESSAGE_TYPES.INLINE_EDIT,
    payload: {
      sectionId: "hero",
      fieldKey: "overlayHeading",
      value: "Autumn Collection",
    },
  });

  const repeater = buildEditorInlineEditMessage(
    { sectionId: "faq_accordion", repeaterKey: "items", blockIndex: 2, blockId: "2", fieldKey: "question" },
    "How long does shipping take?"
  );
  assert.deepEqual(repeater, {
    type: EDITOR_MESSAGE_TYPES.INLINE_EDIT,
    payload: {
      sectionId: "faq_accordion",
      repeaterKey: "items",
      blockIndex: 2,
      blockId: "2",
      fieldKey: "question",
      value: "How long does shipping take?",
    },
  });

  assert.equal(buildEditorInlineEditMessage({ sectionId: "hero" }, "x"), null);
});

test("formatEditorPartLabel prefers themeDef label, then explicit label, then title-cased id", () => {
  const themeDef = {
    editableSections: [{ id: "featured_products", type: "featured_products", label: "Best Sellers", fields: [] }],
  };
  assert.equal(formatEditorPartLabel("featured_products", themeDef), "Best Sellers");
  assert.equal(formatEditorPartLabel("hero", themeDef, "Main Banner"), "Main Banner");
  assert.equal(formatEditorPartLabel("announcement_bar", null, null), "Announcement Bar");
});
