import test from "node:test";
import assert from "node:assert/strict";
import { searchWords, wordFilter, containsFilterValue } from "@/lib/storefront/searchText";
import { searchStoreProducts, SEARCH_MAX_LIMIT } from "@/lib/storefront/searchProducts";

type Row = Record<string, any>;

/** Stand-in for the database: applies eq filters, the or-filters (name or brand contains), sorting and range. */
function fakeClient(rows: Row[], fail = false): any {
  return {
    from() {
      const filters: Array<(r: Row) => boolean> = [];
      let sortKey = "";
      let lo = 0;
      let hi = Infinity;
      const q: any = {
        select: () => q,
        eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
        or: (expr: string) => {
          const m = /^name\.ilike\."%(.*)%",brand\.ilike\./.exec(expr);
          const needle = (m?.[1] ?? "").replace(/\\\\/g, "\\").replace(/\\([%_])/g, "$1").toLowerCase();
          filters.push((r) => String(r.name).toLowerCase().includes(needle) || String(r.brand ?? "").toLowerCase().includes(needle));
          return q;
        },
        order: (c: string) => ((sortKey ||= c), q),
        range: (a: number, b: number) => ((lo = a), (hi = b), q),
        then: (resolve: any) => {
          if (fail) return resolve({ data: null, error: { message: "boom" }, count: null });
          const all = rows.filter((r) => filters.every((f) => f(r))).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
          resolve({ data: all.slice(lo, hi + 1), error: null, count: all.length });
        },
      };
      return q;
    },
  };
}

const row = (i: number, extra: Row = {}): Row => ({
  id: `p${i}`,
  store_id: "s1",
  active: true,
  visibility: "visible",
  name: `Candle ${i}`,
  brand: null,
  created_at: `2025-01-01T00:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z`,
  ...extra,
});

test("typed text becomes plain words: wildcards, quotes, commas and control characters are gone", () => {
  assert.deepEqual(searchWords("  red%  _dress*  "), ["red", "dress"]);
  assert.deepEqual(searchWords('a"b),name.eq.x'), ["a", "b", "name.eq.x"]);
  assert.deepEqual(searchWords("back\\slash\u0000x"), ["back", "slash", "x"]);
});

test("too short is no search, and long text is capped", () => {
  assert.deepEqual(searchWords("a"), []);
  assert.deepEqual(searchWords("  %  "), []);
  assert.deepEqual(searchWords(undefined), []);
  const long = searchWords("word ".repeat(100));
  assert.ok(long.length <= 5);
  assert.ok(long.join(" ").length <= 60);
  assert.ok(searchWords("x".repeat(500))[0].length <= 40);
});

test("the database pattern is quoted and escapes wildcards even if one slips through", () => {
  assert.equal(containsFilterValue("50%_off"), '"%50\\\\%\\\\_off%"');
  assert.equal(wordFilter("rose"), 'name.ilike."%rose%",brand.ilike."%rose%"');
  assert.ok(!containsFilterValue('a"b').includes('a"b'));
});

test("a product older than the newest 200 is found", async () => {
  const rows = Array.from({ length: 520 }, (_, i) => row(i, { name: i === 0 ? "Old Teapot" : `Candle ${i}` }));
  const out = await searchStoreProducts(fakeClient(rows), "s1", "teapot");
  assert.equal(out?.total, 1);
  assert.equal(out?.products[0].id, "p0");
});

test("hidden, inactive and other stores' products are never returned", async () => {
  const rows = [
    row(1, { name: "Rose mug" }),
    row(2, { name: "Rose hidden", visibility: "hidden" }),
    row(3, { name: "Rose off", active: false }),
    row(4, { name: "Rose other", store_id: "s2" }),
  ];
  const out = await searchStoreProducts(fakeClient(rows), "s1", "rose");
  assert.deepEqual(out?.products.map((p) => p.id), ["p1"]);
  assert.equal(out?.total, 1);
});

test("every typed word must match (name or brand), and paging shows all matches", async () => {
  const rows = [
    ...Array.from({ length: 30 }, (_, i) => row(i, { name: `Linen cushion ${i}` })),
    row(40, { name: "Plain cushion", brand: "Linen Co" }),
    row(41, { name: "Linen towel" }),
  ];
  const client = fakeClient(rows);
  const first = await searchStoreProducts(client, "s1", "linen cushion", { limit: 6 });
  assert.equal(first?.total, 31);
  assert.equal(first?.products.length, 6);
  const second = await searchStoreProducts(client, "s1", "linen cushion", { limit: 24, offset: 6 });
  assert.equal(second?.products.length, 24);
  const rest = await searchStoreProducts(client, "s1", "linen cushion", { limit: 24, offset: 30 });
  assert.equal(rest?.products.length, 1);
});

test("limit and offset are clamped, a short query finds nothing, a failed read is null", async () => {
  const rows = Array.from({ length: 60 }, (_, i) => row(i));
  const big = await searchStoreProducts(fakeClient(rows), "s1", "candle", { limit: 9999, offset: -5 });
  assert.equal(big?.products.length, SEARCH_MAX_LIMIT);
  assert.deepEqual(await searchStoreProducts(fakeClient(rows), "s1", "c"), { products: [], total: 0 });
  assert.equal(await searchStoreProducts(fakeClient(rows, true), "s1", "candle"), null);
});
