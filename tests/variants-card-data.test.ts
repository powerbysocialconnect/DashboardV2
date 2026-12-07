import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_VARIANTS,
  replanRows,
  toSavePayload,
  variantSaveMessage,
  variantsError,
  VARIANT_LIMIT_MESSAGE,
  type VariantGroup,
} from "@/components/dashboard/products/variantsData";

const group = (name: string, values: string[], attributeId: string | null = null): VariantGroup => ({
  key: name,
  name,
  attributeId,
  values: values.map((value) => ({ value, attributeValueId: null })),
});

test("replanRows builds the matrix, keeps typed rows and marks one default", () => {
  const s1 = replanRows(EMPTY_VARIANTS, [group("Colour", ["Clay", "Sage"]), group("Size", ["S", "M"])], { price: 20 });
  assert.equal(s1.rows.length, 4);
  assert.equal(s1.rows.filter((r) => r.is_default).length, 1);
  assert.equal(s1.rows[0].price, 20);

  const edited = { ...s1, rows: s1.rows.map((r, i) => (i === 1 ? { ...r, id: "v2", price: 25, sku: "CL-M" } : r)) };
  const s2 = replanRows(edited, [group("Colour", ["Clay", "Sage"]), group("Size", ["S", "M", "L"])], { price: 20 });
  assert.equal(s2.rows.length, 6);
  const kept = s2.rows.find((r) => r.id === "v2");
  assert.equal(kept?.price, 25);
  assert.equal(kept?.sku, "CL-M");
});

test("over 100 combinations keeps the old rows and blocks saving", () => {
  const many = Array.from({ length: 11 }, (_, i) => `v${i}`);
  const s = replanRows(EMPTY_VARIANTS, [group("A", many), group("B", many)], { price: 1 });
  assert.equal(s.overLimit, 121);
  assert.equal(s.rows.length, 0);
  assert.equal(variantsError(s, 1), VARIANT_LIMIT_MESSAGE);
});

test("variantsError checks names, duplicates and sale price", () => {
  assert.match(variantsError({ ...EMPTY_VARIANTS, groups: [group("", ["S"])] }) || "", /name/);
  assert.match(variantsError({ ...EMPTY_VARIANTS, groups: [group("Size", ["S"]), group("size", ["M"])] }) || "", /Two options/);
  const s = replanRows(EMPTY_VARIANTS, [group("Size", ["S"])], { price: 10 });
  assert.equal(variantsError(s, 10), null);
  const badSale = { ...s, rows: [{ ...s.rows[0], sale_price: 12 }] };
  assert.match(variantsError(badSale, 10) || "", /sale price/i);
  // Empty price falls back to the product price.
  const noPrice = { ...s, rows: [{ ...s.rows[0], price: null, sale_price: 8 }] };
  assert.equal(variantsError(noPrice, 10), null);
});

test("toSavePayload sends cost only when touched and keeps attribute links", () => {
  const s = replanRows(EMPTY_VARIANTS, [group("Size", ["S", "M"], "attr-1")], { price: 10 });
  const rows = [{ ...s.rows[0], cost: 4, costTouched: true }, { ...s.rows[1], cost: 3 }];
  const { groups, variants } = toSavePayload({ ...s, rows });
  assert.equal(groups[0].attribute_id, "attr-1");
  assert.deepEqual(groups[0].values.map((v) => v.value), ["S", "M"]);
  assert.equal(variants[0].cost, 4);
  assert.equal("cost" in variants[1], false);
  const cleared = toSavePayload({ ...s, rows: [{ ...s.rows[0], cost: null, costTouched: true }, s.rows[1]] });
  assert.equal(cleared.variants[0].cost, null);
});

test("variantSaveMessage reads like the brief", () => {
  assert.equal(variantSaveMessage({ created: 2, updated: 3, deactivated: 1, deleted: 0 }), "Saved. 2 added, 1 turned off because it has orders");
  assert.equal(variantSaveMessage({ created: 0, updated: 4, deactivated: 0, deleted: 0 }), "Saved.");
  assert.equal(variantSaveMessage({ created: 0, updated: 0, deactivated: 2, deleted: 1 }), "Saved. 1 removed, 2 turned off because they have orders");
});
