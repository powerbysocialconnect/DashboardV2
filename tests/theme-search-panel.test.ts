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

// ---- price, categories and dead ends ----------------------------------------------------------
import { toSearchItem, searchCategoryLinks } from "../lib/storefront/searchItems";
import { getCardPrice } from "../lib/commerce/productUtils";
import { buildCheckoutLines } from "../lib/commerce/checkoutLines";
import { SearchStates } from "../components/themes/shared/SearchParts";
import { DEFAULT_UI_STRINGS as UI } from "../lib/themes/uiStrings";

const saleProduct = { id: "p1", name: "Gentle Cream", handle: "gentle-cream", price: 30, compare_at_price: 30, sale_price: 21, sale_starts_at: null, sale_ends_at: null, image_url: "/a.jpg", image_urls: ["/a.jpg"], stock: 5, status: "active", active: true, requires_shipping: true, product_modifiers: [], product_variants: [] };
const link = (p: string) => p;

test("a product on sale: search price = card price = checkout price, with the old price struck", () => {
  const now = new Date();
  const item = toSearchItem(saleProduct, link, now);
  assert.equal(item.price, getCardPrice(saleProduct, now).price);
  assert.equal(item.compareAt, getCardPrice(saleProduct, now).wasPrice);
  assert.equal(item.price, 21);
  assert.equal(item.compareAt, 30);
  const res: any = buildCheckoutLines([{ productId: "p1", quantity: 1 }], new Map([["p1", saleProduct]]), now);
  assert.equal(res.ok, true);
  assert.equal(res.lines[0].unitAmount, item.price);
});

test("a product with options: search shows the price of the variant the card shows, not the product price", () => {
  const now = new Date();
  const withVariants = {
    ...saleProduct,
    id: "p2",
    price: 20,
    compare_at_price: null,
    sale_price: null,
    product_variants: [
      { id: "a", active: true, is_default: false, stock: 5, price: 30, compare_at_price: null, sale_price: null },
      { id: "b", active: true, is_default: true, stock: 5, price: 25, compare_at_price: 40, sale_price: 19 },
    ],
  };
  const item = toSearchItem(withVariants, link, now);
  const card = getCardPrice(withVariants, now);
  assert.equal(item.price, card.price);
  assert.equal(item.compareAt, card.wasPrice);
  assert.notEqual(item.price, 20);
  const res: any = buildCheckoutLines([{ productId: "p2", variantId: "b", quantity: 1 }], new Map([["p2", withVariants]]), now);
  assert.equal(res.ok, true);
  assert.equal(res.lines[0].unitAmount, item.price);
});

test("every panel prints the effective price, never the base price", () => {
  for (const code of ["core", "glowing", "morrowfen", "motion", "northform", "rosethimble", "sableacre", "velune"]) {
    const src = fs.readFileSync(`themes/${code}/SearchPanel.tsx`, "utf8");
    assert.equal(/basePrice|product\.price|item\.base/.test(src), false, `${code} must not use the base price`);
  }
  const card = fs.readFileSync("themes/northform/sections/featured_products-editorial.tsx", "utf8");
  assert.match(card, /getCardPrice\(/);
});

test("opening view lists up to 6 real categories that have products", () => {
  const cats = Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, name: `Cat ${i}`, slug: `cat-${i}` }));
  const prods = cats.map((c) => ({ id: `x${c.id}`, category_id: c.id }));
  prods.splice(1, 1); // c1 has no product
  const out = searchCategoryLinks(cats, prods, (p) => `/s${p}`);
  assert.equal(out.length, 6);
  assert.equal(out.some((c) => c.id === "c1"), false);
  assert.equal(out[0].href, "/s/collections/cat-0");
  assert.deepEqual(searchCategoryLinks([], prods, link), []);
  assert.deepEqual(searchCategoryLinks(cats, [], link), []);
});

test("no results and the opening view both offer Shop all; categories only in the opening view", () => {
  const base: any = { t: UI, shopAllHref: "/collections/all", close() {}, trimmed: "zzz", categoryLinks: [{ id: "c1", name: "Serums", href: "/collections/serums" }] };
  const empty = renderToStaticMarkup(React.createElement(SearchStates as any, { s: { ...base, view: { kind: "empty" } }, buttonClass: "b" }));
  assert.match(empty, /href="\/collections\/all"/);
  assert.equal(empty.includes("Serums"), false);
  const idle = renderToStaticMarkup(React.createElement(SearchStates as any, { s: { ...base, view: { kind: "idle" } }, buttonClass: "b" }));
  assert.match(idle, /Serums/);
  assert.match(idle, /href="\/collections\/all"/);
  const idle0 = renderToStaticMarkup(React.createElement(SearchStates as any, { s: { ...base, categoryLinks: [], view: { kind: "idle" } }, buttonClass: "b" }));
  assert.match(idle0, /href="\/collections\/all"/);
});
