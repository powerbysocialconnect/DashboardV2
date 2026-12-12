import test from "node:test";
import assert from "node:assert/strict";
import { usesCategoriesInCircles } from "@/lib/dashboard/categoryCirclesUsage";

const def: any = {
  editableSections: [
    { id: "category_circles", type: "bk_category_circles", defaultEnabled: true, fields: [{ key: "source", defaultValue: "categories" }] },
  ],
};

test("default circles use the store's categories", () => {
  assert.equal(usesCategoriesInCircles(def, null), true);
});
test("own list, or section off, is not a usage", () => {
  assert.equal(usesCategoriesInCircles(def, { sections: { category_circles: { source: "custom" } } }), false);
  assert.equal(usesCategoriesInCircles(def, { sections: { category_circles: { enabled: false } } }), false);
});
test("a theme without circles is not a usage", () => {
  assert.equal(usesCategoriesInCircles({ editableSections: [] } as any, null), false);
  assert.equal(usesCategoriesInCircles(null, null), false);
});
