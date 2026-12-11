import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  escapeLikePattern,
  lookupPickerProducts,
  normalizePickerSearch,
  parsePickerIds,
  PICKER_SEARCH_LIMIT,
} from "../../lib/themes/productPickerSearch";

type Row = {
  id: string;
  store_id: string;
  name: string;
  category_id: string | null;
  active: boolean;
  created_at: string;
  price: number;
};

/** A UUID-shaped id for test row n. */
function uid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

/** Ilike with escapes: \% and \_ are literal, other chars match case-insensitively. */
function ilikeToRegExp(pattern: string): RegExp {
  let src = "^";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\" && i + 1 < pattern.length) {
      src += pattern[i + 1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      i++;
    } else if (c === "%") src += ".*";
    else if (c === "_") src += ".";
    else src += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(src + "$", "is");
}

/**
 * A tiny in-memory stand-in for the Supabase query builder. It applies the same
 * filters the picker lookup uses and records them, so tests can check what was asked.
 */
function fakeAdmin(rows: Row[]) {
  const calls: Array<{ op: string; args: unknown[] }> = [];
  function builder(table: string) {
    const state: {
      filters: Array<(r: Row) => boolean>;
      order?: string;
      limit?: number;
    } = { filters: [] };
    const api = {
      select(...args: unknown[]) {
        calls.push({ op: "select", args });
        return api;
      },
      eq(col: keyof Row, val: unknown) {
        calls.push({ op: "eq", args: [col, val] });
        state.filters.push((r) => r[col] === val);
        return api;
      },
      ilike(col: keyof Row, pattern: string) {
        calls.push({ op: "ilike", args: [col, pattern] });
        const re = ilikeToRegExp(pattern);
        state.filters.push((r) => re.test(String(r[col])));
        return api;
      },
      in(col: keyof Row, vals: unknown[]) {
        calls.push({ op: "in", args: [col, vals] });
        state.filters.push((r) => vals.includes(r[col]));
        return api;
      },
      order(col: string, opts: { ascending: boolean }) {
        calls.push({ op: "order", args: [col, opts] });
        state.order = col;
        return api;
      },
      limit(n: number) {
        calls.push({ op: "limit", args: [n] });
        state.limit = n;
        return api;
      },
      then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
        let out = rows.filter((r) => r.store_id !== undefined && table === "products");
        for (const f of state.filters) out = out.filter(f);
        if (state.order) {
          out = [...out].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
        }
        if (state.limit !== undefined) out = out.slice(0, state.limit);
        return Promise.resolve({ data: out, error: null }).then(resolve, reject);
      },
    };
    return api;
  }
  return {
    calls,
    client: { from: (table: string) => builder(table) } as never,
  };
}

const STORE = "store-a";
const OTHER = "store-b";
const CAT = "10000000-0000-4000-8000-000000000001";

/** 250 active products in STORE, plus noise: inactive, other store, and a few matches. */
function catalogue(): Row[] {
  const rows: Row[] = [];
  for (let n = 1; n <= 250; n++) {
    rows.push({
      id: uid(n),
      store_id: STORE,
      name: n === 3 ? "Old Rose Serum" : `Item ${n}`,
      category_id: n % 2 === 0 ? CAT : null,
      active: true,
      // Higher n = newer. Product 3 is among the oldest, past the old 200 cap.
      created_at: `2026-01-01T00:00:${String(n).padStart(3, "0")}Z`,
      price: n,
    });
  }
  rows.push({ id: uid(900), store_id: STORE, name: "Hidden Rose Serum", category_id: null, active: false, created_at: "2027-01-01T00:00:00Z", price: 5 });
  rows.push({ id: uid(901), store_id: OTHER, name: "Rose Serum Elsewhere", category_id: null, active: true, created_at: "2027-01-01T00:00:00Z", price: 5 });
  return rows;
}

describe("picker query helpers", () => {
  it("trims and caps search text, empty for non-strings", () => {
    assert.equal(normalizePickerSearch("  rose  "), "rose");
    assert.equal(normalizePickerSearch("x".repeat(500)).length, 100);
    assert.equal(normalizePickerSearch(undefined), "");
    assert.equal(normalizePickerSearch(["a"]), "");
  });

  it("escapes LIKE wildcards so they match literally", () => {
    assert.equal(escapeLikePattern("50%_off\\"), "50\\%\\_off\\\\");
  });

  it("parses id lists, keeps only uuids, removes duplicates", () => {
    const ids = parsePickerIds(`${uid(1)}, ${uid(2)},not-an-id,${uid(1)}`);
    assert.deepEqual(ids, [uid(1), uid(2)]);
    assert.deepEqual(parsePickerIds(undefined), []);
  });
});

describe("lookupPickerProducts with a store of more than 200 products", () => {
  it("finds a product that is beyond the newest 200 by name", async () => {
    const { client } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, { q: "old rose" });
    assert.deepEqual(found.map((p: { id: string }) => p.id), [uid(3)]);
  });

  it("returns at most PICKER_SEARCH_LIMIT rows and the newest first", async () => {
    const { client, calls } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, {});
    assert.equal(found.length, PICKER_SEARCH_LIMIT);
    assert.equal((found[0] as { id: string }).id, uid(250));
    assert.ok(calls.some((c) => c.op === "limit" && c.args[0] === PICKER_SEARCH_LIMIT));
  });

  it("is scoped to the owner's store and to active products", async () => {
    const { client } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, { q: "rose" });
    const names = found.map((p: { name: string }) => p.name);
    assert.deepEqual(names, ["Old Rose Serum"]);
  });

  it("filters by collection when categoryId is a uuid", async () => {
    const { client } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, { q: "item 1", categoryId: CAT });
    const ids = found.map((p: { id: string }) => p.id);
    assert.ok(ids.length > 0);
    assert.ok(ids.every((id: string) => (catalogue().find((r) => r.id === id)?.category_id) === CAT));
  });

  it("ignores a categoryId that is not a uuid", async () => {
    const { client, calls } = fakeAdmin(catalogue());
    await lookupPickerProducts(client, STORE, { categoryId: "x'; drop" });
    assert.equal(calls.some((c) => c.op === "eq" && c.args[0] === "category_id"), false);
  });

  it("treats % and _ in the search as plain characters", async () => {
    const { client } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, { q: "%" });
    assert.equal(found.length, 0);
    const underscore = await lookupPickerProducts(client, STORE, { q: "_" });
    assert.equal(underscore.length, 0);
  });

  it("fetches hand-picked products by id, even when they are old and past the 200 cap", async () => {
    const { client, calls } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, { ids: `${uid(3)},${uid(1)}` });
    assert.deepEqual(found.map((p: { id: string }) => p.id).sort(), [uid(1), uid(3)].sort());
    const inCall = calls.find((c) => c.op === "in");
    assert.deepEqual(inCall?.args, ["id", [uid(3), uid(1)]]);
    assert.equal(calls.some((c) => c.op === "limit"), false);
  });

  it("does not return inactive or other-store products by id", async () => {
    const { client } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, { ids: `${uid(900)},${uid(901)}` });
    assert.deepEqual(found, []);
  });

  it("returns nothing and skips the query when ids has no valid uuid", async () => {
    const { client, calls } = fakeAdmin(catalogue());
    const found = await lookupPickerProducts(client, STORE, { ids: "nope,also-nope" });
    assert.deepEqual(found, []);
    assert.equal(calls.some((c) => c.op === "in"), false);
  });
});
