import test from "node:test";
import assert from "node:assert/strict";
import {
  droppedRowsWithData,
  EMPTY_VARIANTS,
  missingOptions,
  NEW_VARIANT_DEFAULTS,
  renameGroup,
  replanRows,
  toSavePayload,
  type VariantGroup,
  type VariantsState,
} from "@/components/dashboard/products/variantsData";

const group = (key: string, name: string, values: string[], id: string | null = null): VariantGroup => ({
  key,
  id,
  name,
  attributeId: null,
  values: values.map((value) => ({ value, attributeValueId: null })),
});

/** A saved Colour x Size product with typed data on every row. */
function saved(): VariantsState {
  const s = replanRows(EMPTY_VARIANTS, [group("c", "Colour", ["Clay", "Sage"], "gc"), group("s", "Size", ["S", "M"], "gs")], NEW_VARIANT_DEFAULTS);
  return {
    ...s,
    rows: s.rows.map((r, i) => ({ ...r, id: `v${i}`, sku: `SKU${i}`, stock: 10 + i, price: 30 + i, image_url: `https://img/${i}.jpg` })),
  };
}
const byId = (s: VariantsState) => Object.fromEntries(s.rows.map((r) => [r.id, r]));

test("new variant rows have no own price (product price applies), even when the product price is 0", () => {
  const s = replanRows(EMPTY_VARIANTS, [group("s", "Size", ["S", "M"])], NEW_VARIANT_DEFAULTS);
  assert.deepEqual(s.rows.map((r) => r.price), [null, null]);
  assert.deepEqual(toSavePayload(s).variants.map((v) => v.price), [null, null]);
});

test("renaming an option keeps every row's data and id, and sends the group id", () => {
  const before = saved();
  const after = renameGroup(before, "s", "Sizes", NEW_VARIANT_DEFAULTS)!;
  assert.equal(after.rows.length, 4);
  for (const r of before.rows) {
    const now = byId(after)[r.id!];
    assert.equal(now.sku, r.sku);
    assert.equal(now.stock, r.stock);
    assert.equal(now.image_url, r.image_url);
    assert.equal(now.options.Sizes, r.options.Size);
    assert.equal("Size" in now.options, false);
  }
  const payload = toSavePayload(after);
  assert.deepEqual(payload.groups.map((g) => [g.id, g.name]), [["gc", "Colour"], ["gs", "Sizes"]]);
  assert.ok(payload.variants.every((v) => typeof v.id === "string"));
});

test("renaming to another option's name is refused", () => {
  assert.equal(renameGroup(saved(), "s", " colour ", NEW_VARIANT_DEFAULTS), null);
});

test("removing a value and adding it back restores the rows", () => {
  const before = saved();
  const removed = replanRows(before, [group("c", "Colour", ["Clay", "Sage"], "gc"), group("s", "Size", ["S"], "gs")], NEW_VARIANT_DEFAULTS);
  assert.equal(removed.rows.length, 2);
  const back = replanRows(removed, [group("c", "Colour", ["Clay", "Sage"], "gc"), group("s", "Size", ["S", "M"], "gs")], NEW_VARIANT_DEFAULTS);
  assert.deepEqual(byId(back), byId(before));
  assert.deepEqual(back.stash, {});
});

test("adding an option carries each row onto its first new combination; removing it carries back", () => {
  const before = saved();
  const groups3 = [group("c", "Colour", ["Clay", "Sage"], "gc"), group("s", "Size", ["S", "M"], "gs"), group("m", "Material", ["Cotton", "Wool"])];
  const added = replanRows(before, groups3, NEW_VARIANT_DEFAULTS);
  assert.equal(added.rows.length, 8);
  const cotton = added.rows.filter((r) => r.options.Material === "Cotton");
  const wool = added.rows.filter((r) => r.options.Material === "Wool");
  assert.deepEqual(cotton.map((r) => r.id).sort(), ["v0", "v1", "v2", "v3"]);
  assert.ok(cotton.every((r) => r.sku && r.stock! >= 10));
  assert.ok(wool.every((r) => !r.id && r.price === null && !r.sku));

  const removed = replanRows(added, before.groups, NEW_VARIANT_DEFAULTS);
  assert.deepEqual(byId(removed), byId(before));
});

test("removing an option keeps the first row per remaining combination and stashes the rest", () => {
  const before = saved();
  const colourOnly = replanRows(before, [group("c", "Colour", ["Clay", "Sage"], "gc")], NEW_VARIANT_DEFAULTS);
  assert.equal(colourOnly.rows.length, 2);
  assert.ok(colourOnly.rows.every((r) => r.id && r.sku));
  assert.equal(Object.keys(colourOnly.stash || {}).length, 2);
  const back = replanRows(colourOnly, before.groups, NEW_VARIANT_DEFAULTS);
  assert.deepEqual(byId(back), byId(before));
});

test("turned-off rows are never carried onto new combinations", () => {
  const before = saved();
  before.rows[0] = { ...before.rows[0], active: false };
  const added = replanRows(before, [...before.groups, group("m", "Material", ["Cotton"])], NEW_VARIANT_DEFAULTS);
  assert.equal(added.rows.some((r) => r.id === before.rows[0].id), false);
  assert.ok(Object.values(added.stash || {}).some((r) => r.id === before.rows[0].id));
});

test("rows to confirm before removing, and the 'option removed' label data", () => {
  const before = saved();
  const removed = replanRows(before, [group("c", "Colour", ["Clay"], "gc"), group("s", "Size", ["S", "M"], "gs")], NEW_VARIANT_DEFAULTS);
  assert.deepEqual(droppedRowsWithData(before, removed).map((r) => r.options.Colour), ["Sage", "Sage"]);
  const fresh = replanRows(EMPTY_VARIANTS, [group("s", "Size", ["S", "M"])], NEW_VARIANT_DEFAULTS);
  const fewer = replanRows(fresh, [group("s", "Size", ["S"])], NEW_VARIANT_DEFAULTS);
  assert.equal(droppedRowsWithData(fresh, fewer).length, 0);

  // A deactivated ordered variant loaded from the database with only its Colour link left.
  assert.deepEqual(missingOptions({ options: { Colour: "Clay" } }, before.groups), ["Size"]);
  assert.deepEqual(missingOptions({ options: { Colour: "Clay", Size: "XL" } }, before.groups), ["Size"]);
  assert.deepEqual(missingOptions(before.rows[0], before.groups), []);
});

test("removing an option whose rows carry over asks nothing", () => {
  const typed = replanRows(EMPTY_VARIANTS, [group("s", "Size", ["S"])], NEW_VARIANT_DEFAULTS);
  typed.rows[0] = { ...typed.rows[0], stock: 7, sku: "S1" };
  const added = replanRows(typed, [...typed.groups, group("m", "Material", ["Cotton", "Wool"])], NEW_VARIANT_DEFAULTS);
  const removed = replanRows(added, typed.groups, NEW_VARIANT_DEFAULTS);
  assert.equal(droppedRowsWithData(added, removed).length, 0);
  assert.equal(removed.rows[0].sku, "S1");
});

test("bulk % change and sale price use the product price for rows without their own", async () => {
  const { applyBulkVariantEdit } = await import("@/lib/commerce/bulkVariantEdit");
  const rows = [{ price: null }, { price: 40 }] as { price: number | null; sale_price?: number | null }[];
  const pct = applyBulkVariantEdit(rows, [0, 1], { kind: "adjust_price_percent", value: -10 }, 20);
  assert.deepEqual(pct.map((r) => r.price), [18, 36]);
  const sale = applyBulkVariantEdit(rows, [0, 1], { kind: "set_sale_price", value: 15 }, 20);
  assert.deepEqual(sale.map((r) => r.sale_price), [15, 15]);
  // No row price and no product price: leave the row alone, never write £0.00.
  const none = applyBulkVariantEdit(rows, [0], { kind: "adjust_price_percent", value: 10 }, null);
  assert.equal(none[0], rows[0]);
  const noneSale = applyBulkVariantEdit(rows, [0], { kind: "set_sale_price", value: 5 }, null);
  assert.equal(noneSale[0], rows[0]);
});

test("clearing a named option is refused (the editor keeps the old name)", () => {
  assert.equal(renameGroup(saved(), "s", "   ", NEW_VARIANT_DEFAULTS), null);
  // A new, still unnamed option can stay empty.
  const withNew = { ...saved(), groups: [...saved().groups, group("n", "", [])] };
  assert.ok(renameGroup(withNew, "n", "", NEW_VARIANT_DEFAULTS));
});

test("a turned-off 'option removed' leftover can't replace a live variant when an option is removed", () => {
  const before = saved();
  // As loaded from the database: an ordered variant whose Size value was removed earlier.
  const leftover = { id: "old", options: { Colour: "Clay" }, active: false, sku: "OLD", stock: 0, price: null };
  const loaded: VariantsState = { ...before, rows: [...before.rows, leftover], stash: {} };
  const colourOnly = replanRows(loaded, [group("c", "Colour", ["Clay", "Sage"], "gc")], NEW_VARIANT_DEFAULTS);
  const clay = colourOnly.rows.find((r) => r.options.Colour === "Clay")!;
  assert.equal(clay.id, "v0");
  assert.equal(clay.active, true);
  assert.equal(colourOnly.rows.some((r) => r.id === "old"), false);
  assert.equal(Object.values(colourOnly.stash || {}).some((r) => r.id === "old"), false);
  // A normal turned-off variant (all options present) survives a rename.
  const off = { ...before, rows: before.rows.map((r, i) => (i === 0 ? { ...r, active: false } : r)) };
  const renamed = renameGroup(off, "s", "Sizes", NEW_VARIANT_DEFAULTS)!;
  assert.equal(renamed.rows.find((r) => r.id === "v0")?.active, false);
});
