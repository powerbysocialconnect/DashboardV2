import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CartCountBadge, WheeledCartIcon } from "../components/themes/streetwear-kit/CartIcon";
import { resolveTokens, tokenStyle, mapTokensToLegacyThemeSettings } from "../components/themes/shared/tokens";
import { createShopKitTheme, type ShopKitOptions } from "../lib/themes/shopKit";
import { STREETWEAR_TEMPLATES } from "../lib/themes/streetwearTemplates";
import { canUseTheme, THEME_REQUIRED_TIER, STORE_THEME_CODES } from "../lib/billing/plans";

const light = {
  background: "#EDEDEA", surface: "#E2E2DE", text: "#101110", muted: "#454943", accent: "#101110",
  accentText: "#FFFFFF", border: "#CACCC4", headingFont: "Archivo Black", bodyFont: "Work Sans",
  labelFont: "Work Sans", radius: 0, buttonStyle: "solid" as const,
};
const dark = {
  background: "#171818", surface: "#292B2B", text: "#F7F7F6", muted: "#BDBFBD", accent: "#F7F7F6",
  accentText: "#101110", border: "#4A4D4C",
};
const content: ShopKitOptions["content"] = {
  announcement: "", logoText: "Demo", heroPanels: [], slider: { eyebrow: "", heading: "", linkLabel: "" },
  collections: { eyebrow: "", heading: "", tiles: [] }, menuPanels: [],
  sizeGuide: { columns: "", rows: [], fitHeading: "", fitNotes: "" }, specs: { heading: "", rows: [] },
};
const theme = createShopKitTheme({ code: "demo", name: "Demo", tokens: light, darkTokens: dark, cartWord: "cart", popularSearches: ["Hoodies", "Tees"], content });
const plain = createShopKitTheme({ code: "demo", name: "Demo", tokens: light, content });
const field = (section: string, key: string) => theme.editableSections.find((s) => s.id === section)?.fields.find((f) => f.key === key);
// The editor saves every token, so the light defaults arrive as "stored" values too.
const saved = { ...light };

test("the cart badge shows positive counts only", () => {
  const html = (count: number) => renderToStaticMarkup(React.createElement(CartCountBadge, { count }));
  for (const count of [0, -1, Number.NaN]) assert.equal(html(count), "");
  assert.match(html(2), />2</);
  assert.match(html(120), />99\+</);
});

test("both wheeled carts use the current text colour", () => {
  for (const variant of ["stillblock", "kerbline"] as const) {
    const html = renderToStaticMarkup(React.createElement(WheeledCartIcon, { variant }));
    assert.match(html, /stroke="currentColor"/);
    assert.equal((html.match(/<circle/g) ?? []).length, 2);
  }
});

test("only a theme with a Dark palette gets the Colour mode setting", () => {
  assert.ok(theme.editableTokens?.some((t) => t.key === "colorMode"));
  assert.ok(!plain.editableTokens?.some((t) => t.key === "colorMode"));
  assert.equal(resolveTokens({ colorMode: "dark" }, plain).background, light.background);
});

test("Light is the default; Dark swaps the page colours and survives the settings bridge", () => {
  assert.equal(resolveTokens(saved, theme).background, light.background);
  const tokens = resolveTokens({ ...saved, colorMode: "dark" }, theme);
  assert.equal(tokens.background, dark.background);
  assert.equal(tokens.text, dark.text);
  assert.equal(tokens.accent, dark.accent);
  assert.equal((tokenStyle(tokens) as Record<string, string>).colorScheme, "dark");
  assert.equal((mapTokensToLegacyThemeSettings({ colorMode: "dark" }) as Record<string, unknown>).colorMode, "dark");
});

test("in Dark an accent the owner changed is kept, page colours are not", () => {
  const tokens = resolveTokens({ ...saved, accent: "#D9FF39", accentText: "#101110", colorMode: "dark" }, theme);
  assert.equal(tokens.accent, "#D9FF39");
  assert.equal(tokens.background, dark.background);
});

test("cart wording and search settings", () => {
  assert.equal(field("cart_words", "title")?.defaultValue, "Your cart");
  assert.equal(field("cart_words", "checkoutLabel")?.defaultValue, "Checkout");
  assert.equal(field("search_overlay", "popular")?.defaultValue, "Hoodies, Tees");
  assert.equal(field("search_overlay", "popular")?.isDemo, true);
  assert.ok(!plain.editableSections.some((s) => s.id === "search_overlay"));
});

test("Stillblock and Kerbline are free store themes with matching Templates rows", () => {
  const sql = fs.readFileSync("scripts/sql/streetwear-templates.sql", "utf8");
  for (const t of STREETWEAR_TEMPLATES) {
    assert.equal(THEME_REQUIRED_TIER[t.code], 0);
    assert.ok(STORE_THEME_CODES.has(t.code));
    assert.equal(canUseTheme("launch", t.code), true);
    assert.ok(sql.includes(`'${t.name}', '${t.tagline} ${t.intro}'`), t.name);
    for (const tag of t.tags) assert.ok(sql.includes(`'${tag}'`), tag);
  }
});
