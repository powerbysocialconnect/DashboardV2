import test from "node:test";
import assert from "node:assert/strict";
import { beautyKlubTheme } from "../../themes/beauty-klub/definition";
import {
  isSectionFieldVisible,
  productSourceKey,
  productSourceType,
} from "../../lib/themes/productSourceVisibility";

type Field = { key: string; defaultValue?: unknown };

/** Same field names and options as the shared featured-products builder (sectionBuilders.ts). */
const sharedFeaturedFields: Field[] = [
  { key: "sourceType", defaultValue: "latest" },
  { key: "categoryId", defaultValue: "" },
  { key: "productIds", defaultValue: [] },
  { key: "limit", defaultValue: 4 },
];

/** Beauty Klub's product shelf uses `source`, not `sourceType` (themes/beauty-klub/definition.ts). */
function beautyKlubShelfFields(): Field[] {
  // The product-detail "Content source" is also named `source`; the shelf is the one offering "manual".
  const shelf = beautyKlubTheme.editableSections.find((s) =>
    s.fields.some(
      (f) =>
        f.key === "source" &&
        f.type === "select" &&
        (f as { options?: { value: string }[] }).options?.some((o) => o.value === "manual")
    )
  );
  assert.ok(shelf, "a Beauty Klub shelf with a `source` control must exist");
  return shelf.fields as Field[];
}

test("productSourceKey picks the key the section declares", () => {
  assert.equal(productSourceKey(sharedFeaturedFields), "sourceType");
  assert.equal(productSourceKey(beautyKlubShelfFields()), "source");
  assert.equal(productSourceKey([{ key: "title" }]), null);
});

test("beauty-klub shelf: hand-picked products shows the product picker, hides the collection and skip fields", () => {
  const fields = beautyKlubShelfFields();
  const values = { source: "manual", productIds: ["a", "b"] };
  assert.equal(isSectionFieldVisible(fields, values, "productIds"), true);
  // The storefront ignores the collection filter and the skip count for hand-picked products.
  assert.equal(isSectionFieldVisible(fields, values, "categoryId"), false);
  assert.equal(isSectionFieldVisible(fields, values, "offset"), false);
});

test("beauty-klub shelf: the skip field shows only for latest products", () => {
  const fields = beautyKlubShelfFields();
  assert.equal(isSectionFieldVisible(fields, { source: "latest" }, "offset"), true);
  assert.equal(isSectionFieldVisible(fields, { source: "category" }, "offset"), false);
  assert.equal(isSectionFieldVisible(fields, { source: "manual" }, "offset"), false);
});

test("beauty-klub shelf: limit is shown for every source", () => {
  const fields = beautyKlubShelfFields();
  for (const source of ["latest", "category", "manual"]) {
    assert.equal(isSectionFieldVisible(fields, { source }, "limit"), true, source);
  }
});

test("beauty-klub shelf: collection shows the collection picker, not the product picker", () => {
  const fields = beautyKlubShelfFields();
  const values = { source: "category", categoryId: "cat-1" };
  assert.equal(isSectionFieldVisible(fields, values, "categoryId"), true);
  assert.equal(isSectionFieldVisible(fields, values, "productIds"), false);
});

test("beauty-klub shelf: latest products hides both pickers", () => {
  const fields = beautyKlubShelfFields();
  const values = { source: "latest" };
  assert.equal(isSectionFieldVisible(fields, values, "productIds"), false);
  assert.equal(isSectionFieldVisible(fields, values, "categoryId"), false);
});

test("beauty-klub shelf: falls back to the field default when the value is unset", () => {
  const fields = beautyKlubShelfFields();
  // The default for `source` is "latest", so with nothing saved the pickers stay hidden.
  assert.equal(productSourceType(fields, {}), "latest");
  assert.equal(isSectionFieldVisible(fields, {}, "productIds"), false);
});

test("shared featured-products builder: sourceType still drives the pickers", () => {
  assert.equal(isSectionFieldVisible(sharedFeaturedFields, { sourceType: "manual" }, "productIds"), true);
  assert.equal(isSectionFieldVisible(sharedFeaturedFields, { sourceType: "category" }, "productIds"), false);
  assert.equal(isSectionFieldVisible(sharedFeaturedFields, { sourceType: "category" }, "categoryId"), true);
  assert.equal(isSectionFieldVisible(sharedFeaturedFields, { sourceType: "latest" }, "categoryId"), false);
  assert.equal(isSectionFieldVisible(sharedFeaturedFields, { sourceType: "manual" }, "categoryId"), false);
});

test("a section with no source control shows its pickers (no hidden fields)", () => {
  const fields: Field[] = [{ key: "pairingProductIds", defaultValue: [] }];
  assert.equal(isSectionFieldVisible(fields, {}, "pairingProductIds"), true);
});

test("beauty-klub pairing picker is never gated by a source control", () => {
  const pairingSection = beautyKlubTheme.editableSections.find((s) =>
    s.fields.some((f) => f.key === "pairingProductIds")
  );
  assert.ok(pairingSection, "the pairing product field must exist");
  const fields = pairingSection.fields as Field[];
  for (const source of ["latest", "category", "manual", undefined]) {
    assert.equal(
      isSectionFieldVisible(fields, { source }, "pairingProductIds"),
      true,
      `pairingProductIds visible when source=${String(source)}`
    );
  }
});
