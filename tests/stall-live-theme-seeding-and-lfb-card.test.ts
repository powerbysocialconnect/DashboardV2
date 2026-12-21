import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import laFamousTheme from "../themes/la-famous-boutique/definition";
import noirEditorialTheme from "../themes/noir-editorial/definition";
import roseReverieTheme from "../themes/rose-reverie/definition";
import foilPopTheme from "../themes/foil-pop/definition";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

test("LaFamousHome removes single-size line from cards while item page and quick shop keep it", () => {
  const home = read("themes/la-famous-boutique/LaFamousHome.tsx");
  assert.doesNotMatch(home, /lfb-size-meta/);
  assert.doesNotMatch(home, /formatLfbSizeMeta/);

  const itemPage = read("themes/la-famous-boutique/LaFamousItemPage.tsx");
  assert.match(itemPage, /lfb-size-meta/);

  const quickShop = read("themes/la-famous-boutique/LaFamousQuickShop.tsx");
  assert.match(quickShop, /lfb-size-meta/);
});

test("buildDefaultThemeConfig({ live: true }) uses liveValue instead of sample defaultValue across stall themes", () => {
  // Demo/default mode keeps sample defaults unchanged.
  const lfbDemo = buildDefaultThemeConfig(laFamousTheme);
  assert.equal(lfbDemo.sections.header.tabLabel, "WOMEN");

  // Live mode uses liveValue only where defined; isDemo fields without liveValue keep defaultValue.
  const lfbLive = buildDefaultThemeConfig(laFamousTheme, { live: true });
  assert.equal(lfbLive.sections.header.tabLabel, "");
  assert.equal(lfbLive.sections.announcement_bar.text, "");
  assert.equal(lfbLive.sections.header.promoHeading, "The Occasion Edit");
  assert.ok(String(lfbLive.sections.header.promoImageUrl || "").length > 0);
  assert.equal(lfbLive.sections.catalog.heading, "New Arrivals");

  // Buyer-relied-on claim patterns must not seed into live stall scalar fields.
  const claimPattern =
    /\b(free\s+(uk\s+)?(delivery|shipping)|orders?\s+over|%\s*off|discount|money[- ]back|guarantee|free\s+returns?|\d+\s+sold|in\s+stock|stars?|\d+(\.\d+)?\/5)\b/i;
  for (const theme of [laFamousTheme, noirEditorialTheme, roseReverieTheme, foilPopTheme]) {
    const live = buildDefaultThemeConfig(theme, { live: true });
    for (const section of theme.editableSections) {
      for (const field of section.fields) {
        if (field.type !== "text" && field.type !== "textarea") continue;
        const val = String(live.sections[section.id]?.[field.key] ?? "");
        assert.doesNotMatch(
          val,
          claimPattern,
          `${theme.code}.${section.id}.${field.key} leaked a claim value in live mode: "${val}"`
        );
      }
    }
  }

  for (const theme of [laFamousTheme, noirEditorialTheme, roseReverieTheme, foilPopTheme]) {
    const live = buildDefaultThemeConfig(theme, { live: true });
    for (const section of theme.editableSections) {
      for (const field of section.fields) {
        if (
          field.type === "repeater" ||
          field.type === "product_multi" ||
          field.type === "post_multi" ||
          field.type === "category_list" ||
          field.type === "boolean" ||
          field.type === "number"
        ) {
          continue;
        }
        const saved = live.sections[section.id]?.[field.key];
        if (field.liveValue !== undefined) {
          assert.equal(
            saved,
            field.liveValue,
            `${theme.code}.${section.id}.${field.key} should seed liveValue`
          );
        } else if (field.isDemo) {
          assert.equal(
            saved,
            field.defaultValue ?? "",
            `${theme.code}.${section.id}.${field.key} (isDemo without liveValue) should keep defaultValue`
          );
        }
      }
    }
  }
});

test("theme apply/switch route seeds liveValue defaults for stall stores", () => {
  const route = read("app/api/dashboard/store/theme/route.ts");
  assert.match(route, /buildDefaultThemeConfig\(themeDef,\s*\{\s*live:\s*isStallStore\(store\)\s*\}\)/);
});
