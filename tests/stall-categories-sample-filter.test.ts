import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_STALL_CATEGORIES,
  assignSampleSubcategories,
  buildStallThemeCategoryTree,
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
      { id: "jacket", category: "Trench Coats" },
      { id: "knit", category: "Knitwear" },
      { id: "trousers", category: "Trousers" },
      { id: "loafers", category: "Footwear" },
    ]
  );

  const trench = tagged.filter((c) => stallItemMatchesCategoryFilter(c, "Trench Coats", tree));
  const blazers = tagged.filter((c) => stallItemMatchesCategoryFilter(c, "Blazers", tree));
  const woolCoats = tagged.filter((c) => stallItemMatchesCategoryFilter(c, "Wool Coats", tree));
  const outerwear = tagged.filter((c) => stallItemMatchesCategoryFilter(c, "Outerwear", tree));

  assert.deepEqual(trench.map((c) => c.id), ["jacket"]);
  assert.deepEqual(blazers.map((c) => c.id), []);
  assert.deepEqual(woolCoats.map((c) => c.id), []);
  assert.deepEqual(outerwear.map((c) => c.id), ["jacket"]);
});
