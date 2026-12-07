import test from "node:test";
import assert from "node:assert/strict";
import { planVariantMatrix, variantKey, VariantLimitError, VARIANT_LIMIT } from "../../lib/commerce/variantMatrix.ts";
import { applyBulkVariantEdit } from "../../lib/commerce/bulkVariantEdit.ts";
import { resolveModifiers, modifierKey } from "../../lib/commerce/modifiers.ts";

// ---------- variantKey / planVariantMatrix ----------
test("variantKey ignores option order and group-name case", () => {
  assert.equal(variantKey({ Size: "S", Colour: "Clay" }), variantKey({ colour: "Clay", size: "S" }));
  assert.notEqual(variantKey({ Colour: "Clay" }), variantKey({ Colour: "clay" }));
});

test("planVariantMatrix builds every combination in group order", () => {
  const rows = planVariantMatrix(
    [
      { name: "Colour", values: ["Clay", "Sage"] },
      { name: "Size", values: ["S", "M", "L"] },
    ],
    [],
    { price: 40 }
  );
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0].options, { Colour: "Clay", Size: "S" });
  assert.deepEqual(rows[5].options, { Colour: "Sage", Size: "L" });
  assert.equal(rows[0].price, 40);
  assert.equal(rows[0].stock, 0);
  assert.equal(rows[0].active, true);
});

test("planVariantMatrix keeps edits of rows that still exist", () => {
  const existing = [{ options: { Size: "S", Colour: "Clay" }, price: 55, stock: 7, sku: "CL-S", id: "v1" }];
  const rows = planVariantMatrix(
    [
      { name: "Colour", values: ["Clay"] },
      { name: "Size", values: ["S", "M"] },
    ],
    existing,
    { price: 40 }
  );
  assert.equal(rows[0].id, "v1");
  assert.equal(rows[0].price, 55);
  assert.equal(rows[0].sku, "CL-S");
  assert.equal(rows[1].price, 40);
  assert.equal(rows[1].id, undefined);
});

test("planVariantMatrix ignores empty groups, blank and duplicate values", () => {
  const rows = planVariantMatrix(
    [
      { name: "Colour", values: ["Clay", " clay ", "", "Clay"] },
      { name: "  ", values: ["x"] },
      { name: "Size", values: [] },
    ],
    [],
    {}
  );
  assert.deepEqual(
    rows.map((r) => r.options),
    [{ Colour: "Clay" }, { Colour: "clay" }]
  );
});

test("planVariantMatrix with no groups returns no variants", () => {
  assert.deepEqual(planVariantMatrix([], [], {}), []);
});

test("planVariantMatrix refuses more than the variant limit", () => {
  const values = Array.from({ length: 11 }, (_, i) => `v${i}`);
  assert.throws(
    () => planVariantMatrix([{ name: "A", values }, { name: "B", values }], [], {}),
    (err: unknown) => err instanceof VariantLimitError && (err as VariantLimitError).count === 121
  );
  assert.equal(VARIANT_LIMIT, 100);
});

// ---------- bulk edit ----------
const base = [
  { options: { Size: "S" }, price: 40, stock: 2, sale_price: null, active: true },
  { options: { Size: "M" }, price: 40, stock: 0, sale_price: null, active: true },
  { options: { Size: "L" }, price: 50, stock: 5, sale_price: 45, active: true },
];

test("bulk set price applies only to selected rows and does not mutate input", () => {
  const out = applyBulkVariantEdit(base, [0, 2], { kind: "set_price", value: 42 });
  assert.deepEqual(out.map((r) => r.price), [42, 40, 42]);
  assert.equal(base[0].price, 40);
});

test("bulk adjust price by percent rounds to pence and never goes below 0", () => {
  const out = applyBulkVariantEdit(base, [0, 1, 2], { kind: "adjust_price_percent", value: -12.5 });
  assert.deepEqual(out.map((r) => r.price), [35, 35, 43.75]);
  const zero = applyBulkVariantEdit(base, [0], { kind: "adjust_price_percent", value: -150 });
  assert.equal(zero[0].price, 0);
});

test("bulk stock set/adjust clamps at 0 and uses whole numbers", () => {
  assert.deepEqual(applyBulkVariantEdit(base, [0, 1, 2], { kind: "adjust_stock", value: -3 }).map((r) => r.stock), [0, 0, 2]);
  assert.deepEqual(applyBulkVariantEdit(base, [1], { kind: "set_stock", value: 9.7 }).map((r) => r.stock), [2, 9, 5]);
});

test("bulk sale price: set drops rows where it would not be lower; clear removes it", () => {
  const out = applyBulkVariantEdit(base, [0, 2], { kind: "set_sale_price", value: 45 });
  assert.deepEqual(out.map((r) => r.sale_price), [null, null, 45]);
  const ok = applyBulkVariantEdit(base, [0, 1], { kind: "set_sale_price", value: 30 });
  assert.deepEqual(ok.map((r) => r.sale_price), [30, 30, 45]);
  assert.deepEqual(applyBulkVariantEdit(base, [2], { kind: "clear_sale_price" }).map((r) => r.sale_price), [null, null, null]);
});

test("bulk active toggles selected rows", () => {
  assert.deepEqual(applyBulkVariantEdit(base, [1], { kind: "set_active", value: false }).map((r) => r.active), [true, false, true]);
});

// ---------- modifiers ----------
const defs = [
  { id: "m1", kind: "text", label: "Monogram", required: false, max_length: 3, price_delta: 5, options: [] },
  { id: "m2", kind: "checkbox", label: "Gift wrap", required: false, max_length: 100, price_delta: 2.5, options: [] },
  {
    id: "m3",
    kind: "select",
    label: "Thread",
    required: true,
    max_length: 100,
    price_delta: 0,
    options: [{ label: "Gold", price_delta: 3 }, { label: "Silver" }],
  },
  { id: "m4", kind: "textarea", label: "Note", required: false, max_length: 20, price_delta: 0, options: [] },
];

test("resolveModifiers prices choices on the server and builds a stable key", () => {
  const res = resolveModifiers(defs as any, [
    { id: "m3", value: "Gold" },
    { id: "m1", value: " ABC " },
    { id: "m2", value: true },
  ]);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.total, 10.5);
  assert.deepEqual(
    res.selections.map((s) => [s.id, s.value, s.priceDelta]),
    [
      ["m1", "ABC", 5],
      ["m2", "Yes", 2.5],
      ["m3", "Gold", 3],
    ]
  );
  const again = resolveModifiers(defs as any, [
    { id: "m2", value: true },
    { id: "m1", value: "ABC" },
    { id: "m3", value: "Gold" },
  ]);
  assert.equal(again.ok && again.key, res.key);
});

test("resolveModifiers: empty optional values and unticked boxes are dropped", () => {
  const res = resolveModifiers(defs as any, [
    { id: "m1", value: "  " },
    { id: "m2", value: false },
    { id: "m3", value: "Silver" },
  ]);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.selections.map((s) => s.id), ["m3"]);
  assert.equal(res.total, 0);
});

test("resolveModifiers rejects tampering", () => {
  const cases: any[] = [
    [{ id: "nope", value: "x" }, { id: "m3", value: "Gold" }],
    [{ id: "m1", value: "ABCD" }, { id: "m3", value: "Gold" }],
    [{ id: "m3", value: "Platinum" }],
    [],
    [{ id: "m3", value: "Gold" }, { id: "m3", value: "Silver" }],
    [{ id: "m3", value: "Gold" }, { id: "m1", value: 12 }],
  ];
  for (const input of cases) {
    const res = resolveModifiers(defs as any, input);
    assert.equal(res.ok, false, JSON.stringify(input));
    if (!res.ok) assert.equal(res.code, "MODIFIER_INVALID");
  }
});

test("resolveModifiers strips control characters and keeps line breaks only in textarea", () => {
  const res = resolveModifiers(defs as any, [
    { id: "m3", value: "Silver" },
    { id: "m4", value: "Hi\u0000 there\nLove" },
  ]);
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.selections.find((s) => s.id === "m4")!.value, "Hi there\nLove");
  const text = resolveModifiers(defs as any, [
    { id: "m3", value: "Silver" },
    { id: "m1", value: "A\nB" },
  ]);
  assert.equal(text.ok && text.selections.find((s) => s.id === "m1")!.value, "A B");
});

test("product with no modifiers: empty input is fine, any input is rejected", () => {
  const none = resolveModifiers([], undefined);
  assert.deepEqual(none.ok && [none.total, none.key, none.selections.length], [0, "", 0]);
  assert.equal(resolveModifiers([], [{ id: "x", value: "y" }]).ok, false);
});

test("modifierKey is empty for no selections", () => {
  assert.equal(modifierKey([]), "");
});

test("modifier metadata survives Stripe's 500-character value limit", async () => {
  const { encodeModifiersMetadata, decodeModifiersMetadata, describeModifiers } = await import("../../lib/commerce/modifiers.ts");
  const long = "x".repeat(480);
  const sel = [
    { id: "m4", label: "Note", value: long, priceDelta: 0 },
    { id: "m1", label: "Monogram", value: "ABC", priceDelta: 5 },
  ];
  const meta = encodeModifiersMetadata(sel);
  assert.ok(Object.keys(meta).length >= 2);
  for (const v of Object.values(meta)) assert.ok(v.length <= 500);
  assert.deepEqual(decodeModifiersMetadata({ other: "1", ...meta }), sel);
  assert.deepEqual(encodeModifiersMetadata([]), {});
  assert.deepEqual(decodeModifiersMetadata({ supabase_modifiers_0: "{bad" }), []);
  assert.equal(describeModifiers(sel.slice(1)), "Monogram: ABC");
});

test("bulk price edits treat a product price of 0 as no price (row left alone)", () => {
  const rows = [{ price: null, stock: 1, sale_price: null, active: true }] as any[];
  const out = applyBulkVariantEdit(rows, [0], { kind: "adjust_price_percent", value: 10 }, 0);
  assert.equal(out[0].price, null);
});
