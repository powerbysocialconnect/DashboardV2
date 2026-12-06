import test from "node:test";
import assert from "node:assert/strict";

import {
  DISCOUNT_VALIDATE_COLUMNS,
  lookupAndValidateDiscount,
} from "../lib/discounts/validateDiscount";

interface DiscountRow {
  id: string;
  store_id: string;
  code: string;
  type: string;
  value: number;
  min_order_amount: number | null;
  max_uses: number | null;
  uses_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

function createMockAdmin(rows: DiscountRow[], capturedEqs: Array<[string, unknown]>, capturedSelects: string[]) {
  return {
    from: (table: string) => {
      assert.equal(table, "discounts");
      const filters: Record<string, unknown> = {};
      const chain = {
        select: (cols: string) => {
          capturedSelects.push(cols);
          return chain;
        },
        eq: (col: string, val: unknown) => {
          capturedEqs.push([col, val]);
          filters[col] = val;
          return chain;
        },
        maybeSingle: async () => {
          const match = rows.find(
            (r) =>
              r.store_id === filters.store_id &&
              r.code === filters.code &&
              r.is_active === filters.is_active
          );
          return { data: match ?? null, error: null };
        },
      };
      return chain;
    },
  } as unknown as Parameters<typeof lookupAndValidateDiscount>[0];
}

const SAMPLE_ROWS: DiscountRow[] = [
  {
    id: "disc-1",
    store_id: "store-a",
    code: "SAVE20",
    type: "percentage",
    value: 20,
    min_order_amount: 50,
    max_uses: 100,
    uses_count: 5,
    starts_at: null,
    expires_at: null,
    is_active: true,
  },
  {
    id: "disc-2",
    store_id: "store-b",
    code: "OTHER10",
    type: "percentage",
    value: 10,
    min_order_amount: null,
    max_uses: null,
    uses_count: 0,
    starts_at: null,
    expires_at: null,
    is_active: true,
  },
  {
    id: "disc-3",
    store_id: "store-a",
    code: "INACTIVE50",
    type: "percentage",
    value: 50,
    min_order_amount: null,
    max_uses: null,
    uses_count: 0,
    starts_at: null,
    expires_at: null,
    is_active: false,
  },
];

test("lookupAndValidateDiscount validates active code for matching store and scopes by store_id", async () => {
  const eqs: Array<[string, unknown]> = [];
  const selects: string[] = [];
  const admin = createMockAdmin(SAMPLE_ROWS, eqs, selects);

  const res = await lookupAndValidateDiscount(admin, "store-a", " save20 ");
  assert.deepEqual(res, {
    valid: true,
    discount: {
      id: "disc-1",
      code: "SAVE20",
      type: "percentage",
      value: 20,
      min_order_amount: 50,
    },
  });
  assert.equal(selects[0], DISCOUNT_VALIDATE_COLUMNS);
  assert.ok(eqs.some(([col, val]) => col === "store_id" && val === "store-a"));
  assert.ok(eqs.some(([col, val]) => col === "is_active" && val === true));
});

test("lookupAndValidateDiscount rejects code from another store", async () => {
  const eqs: Array<[string, unknown]> = [];
  const admin = createMockAdmin(SAMPLE_ROWS, eqs, []);

  const res = await lookupAndValidateDiscount(admin, "store-a", "OTHER10");
  assert.equal(res.valid, false);
  if (!res.valid) {
    assert.equal(res.reason, "INVALID_DISCOUNT");
  }
  assert.ok(eqs.some(([col, val]) => col === "store_id" && val === "store-a"));
});

test("lookupAndValidateDiscount rejects inactive code", async () => {
  const eqs: Array<[string, unknown]> = [];
  const admin = createMockAdmin(SAMPLE_ROWS, eqs, []);

  const res = await lookupAndValidateDiscount(admin, "store-a", "INACTIVE50");
  assert.equal(res.valid, false);
  if (!res.valid) {
    assert.equal(res.reason, "INVALID_DISCOUNT");
  }
  assert.ok(eqs.some(([col, val]) => col === "store_id" && val === "store-a"));
});
