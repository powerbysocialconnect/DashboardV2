import { test } from "node:test";
import assert from "node:assert/strict";
import { renderedAnchors } from "../themes/beauty-klub/homeAnchors";
import { beautyKlubProductList } from "../lib/storefront/beautyKlubProductList";

// Four product shelves that page through the same list by offset (0, 4, 8, 12), like the default home page.
const shelves = [
  { type: "bk_product_shelf", anchorId: "new", source: "latest", offset: 0, limit: 4 },
  { type: "bk_product_shelf", anchorId: "serums", source: "latest", offset: 4, limit: 4 },
  { type: "bk_product_shelf", anchorId: "hair", source: "latest", offset: 8, limit: 4 },
  { type: "bk_product_shelf", anchorId: "body", source: "latest", offset: 12, limit: 4 },
];

function products(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    category_id: null,
    product_categories: [],
    created_at: `2026-01-${String(20 - i).padStart(2, "0")}`,
  }));
}

// Fake client that records the chain and returns the first `n` rows, like the real query would after its limit.
function fakeSupabase(rows: unknown[]) {
  const calls: Array<[string, unknown[]]> = [];
  const chain: any = {
    select: (...a: unknown[]) => (calls.push(["select", a]), chain),
    eq: (...a: unknown[]) => (calls.push(["eq", a]), chain),
    order: (...a: unknown[]) => (calls.push(["order", a]), chain),
    limit: (n: number) => (calls.push(["limit", [n]]), Promise.resolve({ data: rows.slice(0, n), error: null })),
  };
  return { client: { from: (t: string) => (calls.push(["from", [t]]), chain) } as any, calls };
}

test("with 20 products every product shelf anchor stays on the cart and checkout link check", async () => {
  const { client } = fakeSupabase(products(20));
  const list = await beautyKlubProductList(client, "store-1");
  assert.equal(list.length, 20);
  assert.deepEqual([...renderedAnchors(shelves, list)].sort(), ["body", "hair", "new", "serums"]);
});

test("with 3 products only the first shelf anchor stays, the offset shelves are empty", async () => {
  const { client } = fakeSupabase(products(3));
  const list = await beautyKlubProductList(client, "store-1");
  assert.deepEqual([...renderedAnchors(shelves, list)], ["new"]);
});

test("the shell list uses the same filters, order and cap as the full storefront", async () => {
  const { client, calls } = fakeSupabase(products(3));
  await beautyKlubProductList(client, "store-1");
  assert.deepEqual(calls.map(([k]) => k), ["from", "select", "eq", "eq", "eq", "order", "limit"]);
  assert.deepEqual(calls.find(([k]) => k === "limit")?.[1], [200]);
  assert.deepEqual(calls.find(([k]) => k === "order")?.[1], ["created_at", { ascending: false }]);
  assert.deepEqual(calls.filter(([k]) => k === "eq").map(([, a]) => a), [
    ["store_id", "store-1"],
    ["active", true],
    ["visibility", "visible"],
  ]);
});
