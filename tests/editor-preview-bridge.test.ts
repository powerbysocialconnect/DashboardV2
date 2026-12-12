import test from "node:test";
import assert from "node:assert/strict";
import {
  EDITOR_MESSAGE_TYPES,
  buildEditorInlineEditMessage,
  buildEditorSelectMessage,
  formatEditorPartLabel,
  isEditorPreviewContext,
} from "../lib/themes/editorPreviewBridge";
import { circleItems } from "../themes/beauty-klub/categoryCircles";

test("isEditorPreviewContext never activates on a live store, top-level tab, or cross-origin iframe", () => {
  const origin = "http://localhost:5423";
  const sameWin = {};
  assert.equal(
    isEditorPreviewContext(false, {
      self: sameWin,
      top: sameWin,
      parent: { location: { origin } },
      location: { origin, search: "" },
    }),
    false
  );
  assert.equal(
    isEditorPreviewContext(true, {
      self: sameWin,
      top: sameWin,
      parent: { location: { origin } },
      location: { origin, search: "?editor=1" },
    }),
    false
  );

  // Same-origin iframe
  const sameOriginIframe = {
    self: {},
    top: {},
    parent: { location: { origin } },
  };
  assert.equal(
    isEditorPreviewContext(false, { ...sameOriginIframe, location: { origin, search: "" } }),
    false
  );
  assert.equal(
    isEditorPreviewContext(true, { ...sameOriginIframe, location: { origin, search: "" } }),
    true
  );
  assert.equal(
    isEditorPreviewContext(false, { ...sameOriginIframe, location: { origin, search: "?editor=1" } }),
    true
  );
  assert.equal(
    isEditorPreviewContext(false, {
      ...sameOriginIframe,
      location: { origin, search: "?previewDraft=1" },
    }),
    true
  );

  // Cross-origin iframe (parent origin differs or throws SecurityError) must stay OFF even with ?editor=1
  assert.equal(
    isEditorPreviewContext(true, {
      self: {},
      top: {},
      parent: { location: { origin: "https://attacker.example" } },
      location: { origin, search: "?editor=1" },
    }),
    false
  );
  assert.equal(
    isEditorPreviewContext(false, {
      self: {},
      top: {},
      parent: {
        get location(): { origin?: string } {
          throw new Error("Blocked a frame with origin");
        },
      },
      location: { origin, search: "?editor=1" },
    }),
    false
  );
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

test("Beauty Klub circleItems keeps sourceIndex on custom items and omits it on store categories", () => {
  const custom = circleItems(
    "custom",
    [
      { label: "", image: "", url: "/#skip" },
      { label: "Cleansers", image: "", url: "/#new" },
      { label: "Serums", image: "", url: "/#serums" },
    ],
    [{ id: "c1", name: "Real Category", slug: "real" }]
  );
  assert.equal(custom.length, 2);
  assert.equal(custom[0].label, "Cleansers");
  assert.equal(custom[0].sourceIndex, 1);
  assert.equal(custom[0].fromCategory, undefined);
  assert.equal(custom[1].label, "Serums");
  assert.equal(custom[1].sourceIndex, 2);

  const fromCats = circleItems(
    "categories",
    [{ label: "Sample", image: "", url: "/#new" }],
    [{ id: "c1", name: "Real Category", slug: "real" }]
  );
  assert.equal(fromCats.length, 1);
  assert.equal(fromCats[0].fromCategory, true);
  assert.equal(fromCats[0].sourceIndex, undefined);
});
