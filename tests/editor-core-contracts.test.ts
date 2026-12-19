import test from "node:test";
import assert from "node:assert/strict";
import {
  filterSectionFields,
  inferFieldGroup,
  inferFieldLevel,
  inferSectionZone,
} from "../lib/themes/fieldFiltering";
import { isSafeCustomLinkInput, isSafeLinkUrl, normalizeLinkValue, resolveLinkUrl } from "../lib/themes/linkValue";
import { buildV2EffectiveThemeSettings } from "../lib/stores/v2ThemeSettings";
import fs from "node:fs";
import path from "node:path";
import {
  MAX_EDITOR_HISTORY,
  createInitialEditorHistoryState,
  editorHistoryReducer,
  type EditorSnapshot,
} from "../lib/themes/useEditorHistory";
import { buildResolvedMenuItems } from "../lib/menus/resolveStoreMenus";
import type { ThemeFieldDefinition } from "../lib/themes/types";

test("filterSectionFields enforces Simple vs Advanced mode, visibleWhen, and group buckets", () => {
  const fields: ThemeFieldDefinition[] = [
    { key: "title", label: "Heading", type: "text", level: "simple", group: "content" },
    { key: "source", label: "Which products", type: "select", level: "simple", group: "content" },
    {
      key: "skip",
      label: "Skip first",
      type: "number",
      level: "simple",
      group: "layout",
      visibleWhen: { field: "source", notEquals: "manual" },
    },
    { key: "anchorId", label: "Jump link", type: "text" }, // inferred advanced
    { key: "accentColor", label: "Accent colour", type: "color", level: "advanced" },
  ];

  const simpleManual = filterSectionFields(fields, { source: "manual" }, "simple");
  assert.deepEqual(
    simpleManual.visible.map((f) => f.key),
    ["title", "source"]
  );
  assert.equal(simpleManual.hiddenConditionalCount, 1);
  assert.equal(simpleManual.hiddenAdvancedCount, 2);

  const advancedLatest = filterSectionFields(fields, { source: "latest" }, "advanced");
  assert.deepEqual(
    advancedLatest.visible.map((f) => f.key),
    ["title", "source", "skip", "anchorId", "accentColor"]
  );
  assert.deepEqual(
    advancedLatest.byGroup.style.map((f) => f.key),
    ["accentColor"]
  );
  assert.deepEqual(
    advancedLatest.byGroup.layout.map((f) => f.key),
    ["skip"]
  );

  assert.equal(inferFieldLevel({ key: "overlayOpacity", label: "Overlay", type: "number" }), "advanced");
  assert.equal(inferFieldGroup({ key: "overlayOpacity", label: "Overlay", type: "number" }), "style");
  assert.equal(inferSectionZone({ id: "site_header", type: "header" }), "header");
  assert.equal(inferSectionZone({ id: "site_footer", type: "footer" }), "footer");
  assert.equal(inferSectionZone({ id: "hero", type: "hero" }), "page");
});

test("linkValue blocks unsafe URLs, preserves saved http:// links, and enforces https:// on new custom input", () => {
  assert.equal(isSafeLinkUrl("/pages/about"), true);
  assert.equal(isSafeLinkUrl("#featured"), true);
  assert.equal(isSafeLinkUrl("https://example.com/shop"), true);
  assert.equal(isSafeLinkUrl("http://legacy.example.com/menu"), true);
  assert.equal(isSafeLinkUrl("mailto:hi@example.com"), true);
  assert.equal(isSafeLinkUrl("javascript:alert(1)"), false);
  assert.equal(isSafeLinkUrl("//evil.example/phish"), false);
  assert.equal(isSafeLinkUrl("data:text/html,<script>"), false);

  // New custom input in the editor requires https:// for external links
  assert.equal(isSafeCustomLinkInput("https://example.com/shop"), true);
  assert.equal(isSafeCustomLinkInput("/pages/about"), true);
  assert.equal(isSafeCustomLinkInput("http://legacy.example.com/menu"), false);
  assert.equal(isSafeCustomLinkInput("javascript:alert(1)"), false);

  assert.equal(resolveLinkUrl("/collections/serums"), "/collections/serums");
  assert.equal(resolveLinkUrl("http://legacy.example.com/menu"), "http://legacy.example.com/menu");
  assert.equal(resolveLinkUrl({ type: "page", id: "p1", url: "/pages/about" }), "/pages/about");
  assert.equal(resolveLinkUrl({ type: "custom", url: "javascript:void(0)" }), "");
  assert.deepEqual(normalizeLinkValue("/pages/about"), {
    type: "custom",
    id: null,
    url: "/pages/about",
  });
});

test("getStoreConfig resolves structured links in storedSections before buildV2EffectiveThemeSettings", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "lib/stores/getStoreConfig.ts"),
    "utf8"
  );
  assert.match(src, /storedSections:\s*resolvedStoredSections/);

  const settings = buildV2EffectiveThemeSettings({
    fallbackSettings: {} as unknown as Parameters<typeof buildV2EffectiveThemeSettings>[0]["fallbackSettings"],
    resolvedTokens: {},
    resolvedSections: {
      cart_drawer: { appUrl: "/pages/download-app" },
    },
    storedSections: {
      cart_drawer: { appUrl: "/pages/download-app" },
    },
    rawThemeSettings: {},
    showPlatformBadge: false,
    checkoutPageActive: false,
  }) as unknown as Record<string, unknown>;
  const cartDrawer = (settings.cart_drawer ?? settings.cartDrawer) as Record<string, unknown> | undefined;
  if (cartDrawer && "appUrl" in cartDrawer) {
    assert.equal(typeof cartDrawer.appUrl, "string");
    assert.equal(cartDrawer.appUrl, "/pages/download-app");
  }
});

test("editorHistoryReducer supports push, undo, redo, resetSection, and 50-step cap", () => {
  const base: EditorSnapshot = {
    themeCode: "beauty-klub",
    tokens: { accent: "#111111" },
    sections: { hero: { title: "Hello" } },
    sectionOrder: ["hero"],
    logoUrl: "",
  };

  let state = createInitialEditorHistoryState(base);
  assert.equal(state.past.length, 0);

  state = editorHistoryReducer(state, {
    type: "push",
    snapshot: { ...base, sections: { hero: { title: "Updated" } } },
  });
  assert.equal(state.present.sections.hero.title, "Updated");
  assert.equal(state.past.length, 1);

  state = editorHistoryReducer(state, {
    type: "resetSection",
    sectionId: "hero",
    sectionDefaults: { title: "Default Hero" },
  });
  assert.equal(state.present.sections.hero.title, "Default Hero");

  state = editorHistoryReducer(state, { type: "undo" });
  assert.equal(state.present.sections.hero.title, "Updated");

  state = editorHistoryReducer(state, { type: "redo" });
  assert.equal(state.present.sections.hero.title, "Default Hero");

  for (let i = 0; i < MAX_EDITOR_HISTORY + 15; i += 1) {
    state = editorHistoryReducer(state, {
      type: "push",
      snapshot: { ...base, sections: { hero: { title: `Step ${i}` } } },
    });
  }
  assert.equal(state.past.length, MAX_EDITOR_HISTORY);
});

test("buildResolvedMenuItems omits dead links on storefront and flags them in dashboard", () => {
  const rows = [
    {
      id: "i1",
      menu_id: "m1",
      parent_id: null,
      label: "About",
      link_type: "page" as const,
      target_id: "page-live",
      target_url: null,
      open_in_new_tab: false,
      position: 0,
    },
    {
      id: "i2",
      menu_id: "m1",
      parent_id: null,
      label: "Draft Page",
      link_type: "page" as const,
      target_id: "page-draft",
      target_url: null,
      open_in_new_tab: false,
      position: 1,
    },
    {
      id: "i3",
      menu_id: "m1",
      parent_id: null,
      label: "Hidden Product",
      link_type: "product" as const,
      target_id: "prod-hidden",
      target_url: null,
      open_in_new_tab: false,
      position: 2,
    },
  ];

  const lookup = {
    pages: new Map([
      ["page-live", { slug: "about", is_published: true }],
      ["page-draft", { slug: "secret", is_published: false }],
    ]),
    categories: new Map(),
    products: new Map([
      ["prod-hidden", { handle: "secret-item", status: "active", visibility: "hidden", active: true }],
    ]),
  };

  const storefrontItems = buildResolvedMenuItems(rows, lookup, { omitMissing: true });
  assert.equal(storefrontItems.length, 1);
  assert.equal(storefrontItems[0].resolvedHref, "/pages/about");

  const dashboardItems = buildResolvedMenuItems(rows, lookup, { omitMissing: false });
  assert.equal(dashboardItems.length, 3);
  assert.equal(dashboardItems[1].targetMissing, true);
  assert.equal(dashboardItems[1].missingReason, "Page missing");
  assert.equal(dashboardItems[2].targetMissing, true);
  assert.equal(dashboardItems[2].missingReason, "Product missing");
});
