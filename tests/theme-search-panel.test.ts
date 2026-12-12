import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { deriveSearchView, nextFocusIndex, fillCount } from "../lib/storefront/searchPanelState";
import { ThemeFrame } from "../components/themes/shared/ThemeFrame";
import NorthformSearchPanel from "../themes/northform/SearchPanel";
import VeluneSearchPanel from "../themes/velune/SearchPanel";
import GlowingPanel from "../themes/glowing/SearchPanel";
import MorrowfenPanel from "../themes/morrowfen/SearchPanel";
import RosethimblePanel from "../themes/rosethimble/SearchPanel";
import SableAcrePanel from "../themes/sableacre/SearchPanel";
import CorePanel from "../themes/core/SearchPanel";
import MotionPanel from "../themes/motion/SearchPanel";
import NorthformLayout from "../themes/northform/Layout";
import VeluneThemeLayout from "../themes/velune/Layout";
import { DEFAULT_UI_STRINGS } from "../lib/themes/uiStrings";

const store = { name: "Shop", subdomain: "shop", currency: "GBP" } as any;
const SEARCH_THEMES = ["core", "glowing", "morrowfen", "motion", "northform", "rosethimble", "sableacre", "velune"];
const PANELS = [GlowingPanel, MorrowfenPanel, RosethimblePanel, SableAcrePanel, CorePanel, MotionPanel];
const ALL_THEMES = ["beauty-klub", "core", "glowing", "morrowfen", "motion", "northform", "rosethimble", "sableacre", "velune"];

function Stub() {
  return React.createElement("div", { "data-search-panel": "stub" });
}

test("the frame renders the theme's own panel and not the shared overlay", () => {
  const html = renderToStaticMarkup(React.createElement(ThemeFrame, { themeCode: "core", store, searchPanel: Stub }));
  assert.equal(html.includes('data-search-panel="stub"'), true);
  assert.equal(html.includes("Close search"), false);
});

test("without a theme panel the frame keeps the shared overlay, so other themes are unchanged", () => {
  const html = renderToStaticMarkup(React.createElement(ThemeFrame, { themeCode: "core", store }));
  assert.equal(html.includes("Close search"), true);
  assert.equal(html.includes("data-search-panel"), false);
});

test("every theme except Beauty Klub has its own panel file, each a different component", async () => {
  const seen = new Set<unknown>();
  for (const code of SEARCH_THEMES) {
    const src = fs.readFileSync(`themes/${code}/SearchPanel.tsx`, "utf8");
    assert.match(src, /data-search-panel="/, `${code} panel marks itself`);
    assert.match(src, /role="dialog"/, `${code} panel is a dialog`);
    const mod = await import(`../themes/${code}/SearchPanel`);
    assert.equal(typeof mod.default, "function", `${code} exports a panel`);
    assert.equal(seen.has(mod.default), false, `${code} panel is not shared`);
    seen.add(mod.default);
  }
  assert.equal(seen.size, 8);
  assert.equal(fs.existsSync("themes/beauty-klub/SearchPanel.tsx"), true);
});

test("Northform and Velune hand the frame their own panel", () => {
  const nf: any = NorthformLayout({ store, themeCode: "northform" });
  const vl: any = VeluneThemeLayout({ store, themeCode: "velune" });
  assert.equal(typeof nf.props.searchPanel, "function");
  assert.equal(typeof vl.props.searchPanel, "function");
  assert.notEqual(nf.props.searchPanel, vl.props.searchPanel);
});

test("every theme except Beauty Klub (which draws its own in its header) passes a panel to the frame", () => {
  for (const code of ALL_THEMES) {
    const src = fs.readFileSync(`themes/${code}/Layout.tsx`, "utf8");
    assert.equal(/searchPanel=/.test(src), SEARCH_THEMES.includes(code), `${code} search panel wiring`);
  }
});

test("a closed panel renders nothing (no hidden second search box, no shared overlay)", () => {
  for (const Panel of [NorthformSearchPanel, VeluneSearchPanel, ...PANELS]) {
    const html = renderToStaticMarkup(React.createElement(ThemeFrame, { themeCode: "core", store, searchPanel: Panel }));
    assert.equal(html.includes("data-search-panel"), false);
    assert.equal(html.includes("Close search"), false);
  }
});

test("panel words: Northform and Velune ask for 'Search products'; the close word has a default", () => {
  assert.equal(DEFAULT_UI_STRINGS.close, "Close");
  for (const code of SEARCH_THEMES) {
    const src = fs.readFileSync(`themes/${code}/definition.ts`, "utf8");
    assert.match(src, /searchPlaceholder: "Search products"/);
  }
});

test("states: empty box, too short, searching, results, one result, none, error", () => {
  const base = { live: true, query: "", status: "idle" as const, shown: 0, total: 0 };
  assert.equal(deriveSearchView(base).kind, "idle");
  assert.equal(deriveSearchView({ ...base, query: "a" }).kind, "idle");
  assert.equal(deriveSearchView({ ...base, query: "coat", status: "loading" }).kind, "loading");
  assert.equal(deriveSearchView({ ...base, query: "coat", status: "idle" }).kind, "loading");
  assert.equal(deriveSearchView({ ...base, query: "coat", status: "error" }).kind, "error");
  assert.equal(deriveSearchView({ ...base, query: "coat", status: "ready" }).kind, "empty");
  const found = deriveSearchView({ ...base, query: "coat", status: "ready", shown: 8, total: 20 });
  assert.deepEqual(found, { kind: "results", refreshing: false, showCount: true, canLoadMore: true });
  const one = deriveSearchView({ ...base, query: "coat", status: "ready", shown: 1, total: 1 });
  assert.equal(one.showCount && !one.canLoadMore, true);
});

test("older results are dimmed with no count while a new search runs", () => {
  const v = deriveSearchView({ live: true, query: "coats", status: "loading", shown: 8, total: 20 });
  assert.equal(v.kind, "results");
  assert.equal(v.refreshing, true);
  assert.equal(v.showCount, false);
});

test("an error replaces the list and offers a retry; the editor preview never asks the server", () => {
  assert.equal(deriveSearchView({ live: true, query: "coat", status: "error", shown: 8, total: 20 }).kind, "error");
  const preview = deriveSearchView({ live: false, query: "coat", status: "idle", shown: 3, total: 3 });
  assert.deepEqual(preview, { kind: "results", refreshing: false, showCount: true, canLoadMore: false });
  assert.equal(deriveSearchView({ live: false, query: "zzz", status: "idle", shown: 0, total: 0 }).kind, "empty");
});

test("focus stays inside the panel: Tab and Shift+Tab wrap", () => {
  assert.equal(nextFocusIndex(4, 3, false), 0);
  assert.equal(nextFocusIndex(4, 0, true), 3);
  assert.equal(nextFocusIndex(4, 1, false), 2);
  assert.equal(nextFocusIndex(4, -1, false), 0);
  assert.equal(nextFocusIndex(4, -1, true), 3);
  assert.equal(nextFocusIndex(0, 0, false), -1);
});

test("the count line fills in the number", () => {
  assert.equal(fillCount("{count} results", 12), "12 results");
});

test("Esc and the Tab trap listen on the document, so they work when focus is on the page", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync("components/themes/shared/useSearchPanel.ts", "utf8");
  assert.match(src, /document\.addEventListener\("keydown"/);
  assert.match(src, /document\.removeEventListener\("keydown"/);
});
