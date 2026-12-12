import test from "node:test";
import assert from "node:assert/strict";
import { searchWords, wordFilter, containsFilterValue, wordPatterns, stripAccents } from "@/lib/storefront/searchText";
import { searchStoreProducts, SEARCH_MAX_LIMIT } from "@/lib/storefront/searchProducts";

type Row = Record<string, any>;

/** Splits "a,b,c" at the commas that are not inside quotes, braces or brackets. */
function splitTerms(expr: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quoted = false;
  let cur = "";
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (quoted) {
      cur += c;
      if (c === "\\") cur += expr[++i];
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "{" || c === "(") depth++;
    else if (c === "}" || c === ")") depth--;
    if (c === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

const unquote = (q: string) => q.slice(1, -1).replace(/\\(["\\])/g, "$1");

function likeToRegex(pattern: string): RegExp {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") re += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    else if (c === "%") re += ".*";
    else if (c === "_") re += ".";
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`, "i");
}

function matchesTerm(row: Row, term: string): boolean {
  let m = /^(\w+)\.ilike\.(".*")$/.exec(term);
  if (m) return likeToRegex(unquote(m[2])).test(String(row[m[1]] ?? ""));
  m = /^tags\.cs\.\{(".*")\}$/.exec(term);
  if (m) return (row.tags ?? []).includes(unquote(m[1]));
  m = /^category_id\.in\.\((.*)\)$/.exec(term);
  if (m) return m[1].split(",").includes(row.category_id);
  throw new Error("unexpected filter: " + term);
}

/** Stand-in for the database: applies filters, or-filters, joins, sorting and ranges like the real queries. */
function fakeClient(tables: Record<string, Row[]>, failTable = ""): any {
  return {
    from(table: string) {
      const filters: Array<(r: Row) => boolean> = [];
      let lo = 0;
      let hi = Infinity;
      let wantCount = false;
      const q: any = {
        select: (_cols: string, o?: { count?: string }) => ((wantCount = Boolean(o?.count)), q),
        eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
        in: (c: string, vals: string[]) => {
          if (c === "product_categories.category_id") filters.push((r) => (r.product_categories ?? []).some((pc: Row) => vals.includes(pc.category_id)));
          else filters.push((r) => vals.includes(r[c]));
          return q;
        },
        or: (expr: string) => (filters.push((r) => splitTerms(expr).some((t) => matchesTerm(r, t))), q),
        order: () => q,
        limit: (n: number) => ((hi = lo + n - 1), q),
        range: (a: number, b: number) => ((lo = a), (hi = b), q),
        then: (resolve: any) => {
          if (table === failTable) return resolve({ data: null, error: { message: "boom" }, count: null });
          const all = (tables[table] ?? [])
            .filter((r) => filters.every((f) => f(r)))
            .sort((a, b) => (a.created_at === b.created_at ? (a.id < b.id ? -1 : 1) : String(b.created_at).localeCompare(String(a.created_at))));
          resolve({ data: all.slice(lo, hi + 1), error: null, count: wantCount ? all.length : null });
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
  category: null,
  tags: [],
  category_id: null,
  product_categories: [],
  created_at: `2025-01-01T${String(Math.floor(i / 3600)).padStart(2, "0")}:${String(Math.floor(i / 60) % 60).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z`,
  ...extra,
});
const db = (products: Row[], categories: Row[] = []) => fakeClient({ products, categories });

test("typed text becomes plain words: wildcards, quotes, commas, braces and control characters are gone", () => {
  assert.deepEqual(searchWords("  red%  _dress*  "), ["red", "dress"]);
  assert.deepEqual(searchWords('a"b),name.eq.x'), ["a", "b", "name.eq.x"]);
  assert.deepEqual(searchWords("back\\slash\u0000x{y}"), ["back", "slash", "x", "y"]);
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
  assert.ok(wordFilter("rose").includes('name.ilike."%rose%"'));
  assert.ok(wordFilter("rose").includes('category.ilike."%rose%"'));
  assert.ok(!containsFilterValue('a"b').includes('a"b'));
});

test("accents: plain text and one-letter wildcards are tried, short words stay exact", () => {
  assert.equal(stripAccents("Crème"), "Creme");
  assert.ok(wordPatterns("creme").some((p) => p.includes("\u0001")));
  assert.ok(wordPatterns("Crème").includes("Creme"));
  assert.ok(!wordPatterns("cat").some((p) => p.includes("\u0001")));
});

test("a product older than the newest 200 is found", async () => {
  const rows = Array.from({ length: 520 }, (_, i) => row(i, { name: i === 0 ? "Old Teapot" : `Candle ${i}` }));
  const out = await searchStoreProducts(db(rows), "s1", "teapot");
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
  const out = await searchStoreProducts(db(rows), "s1", "rose");
  assert.deepEqual(out?.products.map((p) => p.id), ["p1"]);
  assert.equal(out?.total, 1);
});

test("every typed word must match (name or brand), and paging shows all matches", async () => {
  const rows = [
    ...Array.from({ length: 30 }, (_, i) => row(i, { name: `Linen cushion ${i}` })),
    row(40, { name: "Plain cushion", brand: "Linen Co" }),
    row(41, { name: "Linen towel" }),
  ];
  const client = db(rows);
  const first = await searchStoreProducts(client, "s1", "linen cushion", { limit: 6 });
  assert.equal(first?.total, 31);
  assert.equal(first?.products.length, 6);
  const second = await searchStoreProducts(client, "s1", "linen cushion", { limit: 24, offset: 6 });
  assert.equal(second?.products.length, 24);
  const rest = await searchStoreProducts(client, "s1", "linen cushion", { limit: 24, offset: 30 });
  assert.equal(rest?.products.length, 1);
});

test("accents are ignored: creme finds Crème, Crème finds creme", async () => {
  const rows = [row(1, { name: "Crème brûlée candle" }), row(2, { name: "Creme soap" }), row(3, { name: "Cream pot" })];
  const a = await searchStoreProducts(db(rows), "s1", "creme");
  assert.deepEqual(a?.products.map((p) => p.id).sort(), ["p1", "p2"]);
  const b = await searchStoreProducts(db(rows), "s1", "Crème");
  assert.deepEqual(b?.products.map((p) => p.id).sort(), ["p1", "p2"]);
});

test("tags and the category text are searched too", async () => {
  const rows = [row(1, { name: "Plain jar", tags: ["Vegan"] }), row(2, { name: "Other jar", category: "Gift sets" }), row(3, { name: "Third jar" })];
  assert.deepEqual((await searchStoreProducts(db(rows), "s1", "vegan"))?.products.map((p) => p.id), ["p1"]);
  assert.deepEqual((await searchStoreProducts(db(rows), "s1", "gift"))?.products.map((p) => p.id), ["p2"]);
});

test("a category name finds its products, linked directly or through the category list, even when old", async () => {
  const categories = [
    { id: "c1", store_id: "s1", name: "Serums" },
    { id: "c2", store_id: "other", name: "Serums" },
  ];
  const rows = [
    ...Array.from({ length: 250 }, (_, i) => row(i + 10)),
    row(1, { name: "Old glow drops", product_categories: [{ category_id: "c1" }] }),
    row(2, { name: "Direct drops", category_id: "c1" }),
    row(3, { name: "Serums are in my name" }),
    row(4, { name: "Hidden drops", visibility: "hidden", category_id: "c1" }),
    row(5, { name: "Other store drops", store_id: "s2", product_categories: [{ category_id: "c2" }] }),
  ];
  const out = await searchStoreProducts(db(rows, categories), "s1", "serums");
  assert.deepEqual(out?.products.map((p) => p.id).sort(), ["p1", "p2", "p3"]);
  assert.equal(out?.total, 3);
  // together with another word: both must match
  const both = await searchStoreProducts(db(rows, categories), "s1", "serums glow");
  assert.deepEqual(both?.products.map((p) => p.id), ["p1"]);
});

test("limit and offset are clamped, a short query finds nothing, a failed read is null", async () => {
  const rows = Array.from({ length: 60 }, (_, i) => row(i));
  const big = await searchStoreProducts(db(rows), "s1", "candle", { limit: 9999, offset: -5 });
  assert.equal(big?.products.length, SEARCH_MAX_LIMIT);
  assert.deepEqual(await searchStoreProducts(db(rows), "s1", "c"), { products: [], total: 0 });
  assert.equal(await searchStoreProducts(fakeClient({ products: rows, categories: [] }, "products"), "s1", "candle"), null);
  assert.equal(await searchStoreProducts(fakeClient({ products: rows, categories: [] }, "categories"), "s1", "candle"), null);
});

test("name matches come first, then brand, category and tag matches, each group newest first", async () => {
  const rows = [
    row(10, { name: "Satin Lip Tint", category: "Cleanser" }),
    row(11, { name: "Eye Cream", tags: ["cleanser"] }),
    row(12, { name: "Gentle Cream Cleanser" }),
    row(13, { name: "Foaming CLEANSER Wash" }),
    row(14, { name: "Plain Soap", brand: "Cleanser Co" }),
  ];
  const out = await searchStoreProducts(db(rows), "s1", "cleanser");
  assert.equal(out?.total, 5);
  assert.deepEqual(out?.products.map((p: any) => p.id), ["p13", "p12", "p14", "p11", "p10"]);
});

test("with two words, only a name holding both words ranks first", async () => {
  const rows = [
    row(20, { name: "Eye Serum Light", tags: ["Rose"] }),
    row(21, { name: "Rose Eye Serum" }),
    row(22, { name: "Rose Water", category: "Eye Serum" }),
  ];
  const out = await searchStoreProducts(db(rows), "s1", "rose serum");
  assert.deepEqual(out?.products.map((p: any) => p.id), ["p21", "p22", "p20"]);
});

test("Show more keeps the same order: no repeats and no gaps across pages", async () => {
  const rows = Array.from({ length: 30 }, (_, i) =>
    row(i, i % 3 === 0 ? { name: `Mug ${i}` } : { name: `Candle ${i}`, category: "Mug" })
  );
  const seen: string[] = [];
  for (let offset = 0; offset < 30; offset += 8) {
    const page = await searchStoreProducts(db(rows), "s1", "mug", { limit: 8, offset });
    assert.equal(page?.total, 30);
    seen.push(...(page?.products ?? []).map((p: any) => p.id));
  }
  assert.equal(seen.length, 30);
  assert.equal(new Set(seen).size, 30);
  const nameHits = new Set(rows.filter((r) => /^Mug/.test(r.name)).map((r) => r.id));
  assert.ok(seen.slice(0, nameHits.size).every((id) => nameHits.has(id)), "all name matches come before any other match");
});

test("name ranking ignores accents and capitals; category-linked products come after name matches", async () => {
  const rows = [
    row(30, { name: "Crème Riche" }),
    row(31, { name: "Soap", category_id: "c1" }),
    row(32, { name: "CREME Sample" }),
  ];
  const out = await searchStoreProducts(db(rows, [{ id: "c1", store_id: "s1", name: "Creme" }]), "s1", "creme");
  assert.deepEqual(out?.products.map((p: any) => p.id), ["p32", "p30", "p31"]);
});
