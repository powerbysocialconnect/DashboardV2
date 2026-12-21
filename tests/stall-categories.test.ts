import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStallCategoryTree,
  buildStallThemeCategoryTree,
  SAMPLE_STALL_CATEGORIES,
  SAMPLE_SUBCATEGORIES_BY_THEME,
  splitCategorySelection,
  stallItemMatchesCategoryFilter,
} from "@/lib/stalls/categories";

test("buildStallCategoryTree builds ordered 2-level tree and promotes orphans", () => {
  const tree = buildStallCategoryTree([
    { id: "c-midi", name: "Midi Dresses", slug: "midi-dresses", parent_id: "c-dresses", sort_order: 2 },
    { id: "c-tops", name: "Tops", slug: "tops", parent_id: null, sort_order: 2 },
    { id: "c-dresses", name: "Dresses", slug: "dresses", parent_id: null, sort_order: 1 },
    { id: "c-mini", name: "Mini Dresses", slug: "mini-dresses", parent_id: "c-dresses", sort_order: 1 },
    { id: "c-orphan", name: "Orphan", slug: "orphan", parent_id: "missing-parent", sort_order: 3 },
  ]);

  assert.deepEqual(
    tree.map((n) => n.name),
    ["Dresses", "Tops", "Orphan"]
  );
  assert.deepEqual(
    tree[0].children.map((c) => c.name),
    ["Mini Dresses", "Midi Dresses"]
  );
});

test("stallItemMatchesCategoryFilter matches main category + children, and exact subcategory", () => {
  const tree = SAMPLE_STALL_CATEGORIES;
  const midiItem = { category: "Midi Dresses", categoryId: "sample-midi-dresses" };
  const miniItem = { category: "Mini Dresses", categoryId: "sample-mini-dresses" };
  const topItem = { category: "Tops", categoryId: "sample-tops" };

  // Main category includes its subcategories.
  assert.equal(stallItemMatchesCategoryFilter(midiItem, "Dresses", tree), true);
  assert.equal(stallItemMatchesCategoryFilter(miniItem, "Dresses", tree), true);
  assert.equal(stallItemMatchesCategoryFilter(topItem, "Dresses", tree), false);

  // Subcategory matches only that subcategory.
  assert.equal(stallItemMatchesCategoryFilter(midiItem, "Midi Dresses", tree), true);
  assert.equal(stallItemMatchesCategoryFilter(miniItem, "Midi Dresses", tree), false);

  // Empty filter matches everything.
  assert.equal(stallItemMatchesCategoryFilter(topItem, "", tree), true);
});

test("splitCategorySelection resolves main and subcategory ids", () => {
  const tree = SAMPLE_STALL_CATEGORIES;
  assert.deepEqual(splitCategorySelection("sample-midi-dresses", "Midi Dresses", tree), {
    mainId: "sample-dresses",
    subId: "sample-midi-dresses",
  });
  assert.deepEqual(splitCategorySelection("sample-tops", "Tops", tree), {
    mainId: "sample-tops",
    subId: "",
  });
  assert.deepEqual(splitCategorySelection(null, "Midi Dresses", tree), {
    mainId: "sample-dresses",
    subId: "sample-midi-dresses",
  });
});

test("buildStallThemeCategoryTree gives every stall theme a fitting main > sub sample", () => {
  const themeCodes = Object.keys(SAMPLE_SUBCATEGORIES_BY_THEME);
  assert.ok(themeCodes.length >= 15);
  for (const code of themeCodes) {
    const sample = SAMPLE_SUBCATEGORIES_BY_THEME[code];
    const tree = buildStallThemeCategoryTree({ themeCode: code, isSample: true, flatNames: [sample.main] });
    const main = tree.find((n) => n.name === sample.main);
    assert.ok(main, `${code} missing main category ${sample.main}`);
    assert.ok(main.children.length >= 3, `${code} should have at least 3 sample subcategories`);
  }
});
