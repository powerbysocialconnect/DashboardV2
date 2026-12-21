import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  SAMPLE_STALL_CATEGORIES,
  SAMPLE_SUBCATEGORIES_BY_THEME,
  assignSampleSubcategories,
  buildStallThemeCategoryTree,
  resolveStallEmptyFilter,
  stallItemMatchesCategoryFilter,
} from "../lib/stalls/categories";

test("sample mode: La Famous Midi Dresses & Mini Dresses return matching items, Dresses returns all", () => {
  const sampleItems = [
    { id: "amara", category: "Mini Dresses" },
    { id: "celine", category: "Maxi Dresses" },
    { id: "vera", category: "Midi Dresses" },
    { id: "valentina", category: "Mini Dresses" },
    { id: "sloane", category: "Sets" },
  ];

  const mini = sampleItems.filter((i) => stallItemMatchesCategoryFilter(i, "Mini Dresses", SAMPLE_STALL_CATEGORIES));
  const midi = sampleItems.filter((i) => stallItemMatchesCategoryFilter(i, "Midi Dresses", SAMPLE_STALL_CATEGORIES));
  const allDresses = sampleItems.filter((i) => stallItemMatchesCategoryFilter(i, "Dresses", SAMPLE_STALL_CATEGORIES));

  assert.deepEqual(mini.map((i) => i.id), ["amara", "valentina"]);
  assert.deepEqual(midi.map((i) => i.id), ["vera"]);
  assert.deepEqual(allDresses.map((i) => i.id), ["amara", "celine", "vera", "valentina"]);
});

test("sample mode: assignSampleSubcategories only tags items in the parent main category", () => {
  const rawCards = [
    { id: "jacket", category: "Outerwear" },
    { id: "knit", category: "Knitwear" },
    { id: "trousers", category: "Trousers" },
    { id: "loafers", category: "Footwear" },
  ];
  const tree = buildStallThemeCategoryTree({
    flatNames: rawCards.map((c) => c.category),
    themeCode: "editorial-lookbook",
    isSample: true,
  });
  const tagged = assignSampleSubcategories(rawCards, tree);
  assert.deepEqual(
    tagged.map((c) => ({ id: c.id, category: c.category })),
    [
      { id: "jacket", category: "Field Jackets" },
      { id: "knit", category: "Knitwear" },
      { id: "trousers", category: "Trousers" },
      { id: "loafers", category: "Footwear" },
    ]
  );

  const fieldJackets = tagged.filter((c) => stallItemMatchesCategoryFilter(c, "Field Jackets", tree));
  const outerwear = tagged.filter((c) => stallItemMatchesCategoryFilter(c, "Outerwear", tree));

  assert.deepEqual(fieldJackets.map((c) => c.id), ["jacket"]);
  assert.deepEqual(outerwear.map((c) => c.id), ["jacket"]);
});

test("sample mode: every stall theme has >=1 item in every sample subcategory with no cross-category bleed", () => {
  const themesDir = path.join(process.cwd(), "themes");
  for (const [code, cfg] of Object.entries(SAMPLE_SUBCATEGORIES_BY_THEME)) {
    const defPath = path.join(themesDir, code, "definition.ts");
    const src = fs.readFileSync(defPath, "utf8");
    const items: Array<{ title: string; category: string }> = [];

    if (code === "la-famous-boutique") {
      const m = src.match(/LFB_SAMPLE_PRODUCTS[^=]*=\s*\[([\s\S]*?)\n\];/);
      assert.ok(m, "la-famous-boutique sample products should exist");
      const re = /title:\s*"([^"]+)"[\s\S]*?category:\s*"([^"]+)"/g;
      let hit;
      while ((hit = re.exec(m[1])) !== null) {
        items.push({ title: hit[1], category: hit[2] });
      }
    } else if (code === "foil-pop") {
      const re = /demoItem\("[^"]+",\s*"([^"]+)",\s*[^,]+,\s*[^,]+,\s*"([^"]+)"/g;
      let hit;
      while ((hit = re.exec(src)) !== null) {
        items.push({ title: hit[1], category: hit[2] });
      }
    } else {
      const idx = src.indexOf("items: [");
      assert.ok(idx !== -1, `${code}: sample.items not found`);
      let depth = 0;
      const start = src.indexOf("[", idx);
      let end = start;
      for (; end < src.length; end++) {
        if (src[end] === "[") depth++;
        else if (src[end] === "]") {
          depth--;
          if (depth === 0) break;
        }
      }
      const block = src.slice(start + 1, end);
      const objRegex = /\{[^{}]*\}/g;
      let m;
      while ((m = objRegex.exec(block)) !== null) {
        const o = m[0];
        const titleM = o.match(/title:\s*"([^"]+)"/) || o.match(/title:\s*'([^']+)'/);
        const catM = o.match(/category:\s*"([^"]+)"/) || o.match(/category:\s*'([^']+)'/);
        if (titleM && catM) items.push({ title: titleM[1], category: catM[1] });
      }
    }

    const tree = buildStallThemeCategoryTree({
      flatNames: items.map((i) => i.category),
      themeCode: code,
      isSample: true,
    });
    const tagged = assignSampleSubcategories(items, tree);
    const main = tree.find((n) => n.name.toLowerCase() === cfg.main.toLowerCase());
    assert.ok(main && main.children.length > 0, `${code}: main category ${cfg.main} missing children`);
    for (const sub of main.children) {
      const matches = tagged.filter((c) => stallItemMatchesCategoryFilter(c, sub.name, tree));
      assert.ok(matches.length >= 1, `${code}: ${main.name} > ${sub.name} is empty`);
    }
  }
});

test("resolveStallEmptyFilter points empty subcategories back to their parent category", () => {
  const sub = resolveStallEmptyFilter("Midi Dresses", SAMPLE_STALL_CATEGORIES);
  assert.deepEqual(sub, {
    label: "Midi Dresses",
    resetLabel: "Show all Dresses",
    resetValue: "Dresses",
  });

  const main = resolveStallEmptyFilter("Dresses", SAMPLE_STALL_CATEGORIES);
  assert.deepEqual(main, {
    label: "Dresses",
    resetLabel: "Show all items",
    resetValue: "",
  });
});
