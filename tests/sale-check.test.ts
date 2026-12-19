import test from "node:test";
import assert from "node:assert/strict";
import { listSaleProducts, storeHasSale } from "@/lib/menus/saleCheck";
import { buildLiveLinkContext, markDeadLinks, linksToSalePage } from "@/lib/menus/deadLinks";

type Row = Record<string, any>;

/** A tiny stand-in for the database: filters and pages rows like the real query does. */
function fakeAdmin(tables: Record<string, Row[]>, failTable?: string): any {
  return {
    from(table: string) {
      const filters: Array<(r: Row) => boolean> = [];
      let lo = 0;
      let hi = Infinity;
      const q: any = {
        select: () => q,
        order: () => q,
        or: () => {
          filters.push((r) => r.compare_at_price != null || r.sale_price != null);
          return q;
        },
        eq: (col: string, val: unknown) => {
          filters.push((r) => (col.startsWith("products.") ? r.products?.[col.slice(9)] : r[col]) === val);
          return q;
        },
        not: (col: string, op: string) => {
          if (op === "is") filters.push((r) => r[col] != null);
          return q;
        },
        range: (a: number, b: number) => {
          lo = a;
          hi = b;
          return q;
        },
        then: (resolve: any) => {
          if (table === failTable) return resolve({ data: null, error: { message: "boom" } });
          const rows = (tables[table] ?? []).filter((r) => filters.every((f) => f(r))).slice(lo, hi + 1);
          return resolve({ data: rows, error: null });
        },
      };
      return q;
    },
  };
}

const plain = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, store_id: "s1", active: true, visibility: "visible", price: 10, compare_at_price: null }));

test("the only discounted product is older than 250 others: still a sale", async () => {
  const products = [...plain(250), { id: "old", store_id: "s1", active: true, visibility: "visible", price: 5, compare_at_price: 9 }];
  assert.equal(await storeHasSale(fakeAdmin({ products, product_variants: [] }), "s1"), true);
});

test("a discounted variant that is older than 250 others counts, an inactive one does not", async () => {
  const product = { id: "v", store_id: "s1", active: true, visibility: "visible", price: 10, compare_at_price: null };
  const variants = (active: boolean) => [{ price: 6, compare_at_price: 12, active, products: { price: 10, active: true, visibility: "visible", store_id: "s1" } }];
  assert.equal(await storeHasSale(fakeAdmin({ products: [...plain(250), product], product_variants: variants(true) }), "s1"), true);
  assert.equal(await storeHasSale(fakeAdmin({ products: [...plain(250), product], product_variants: variants(false) }), "s1"), false);
});

test("no discounted product: no sale; other stores, hidden and inactive products do not count", async () => {
  const products = [
    ...plain(5),
    { id: "x", store_id: "other", active: true, visibility: "visible", price: 5, compare_at_price: 9 },
    { id: "y", store_id: "s1", active: false, visibility: "visible", price: 5, compare_at_price: 9 },
    { id: "z", store_id: "s1", active: true, visibility: "hidden", price: 5, compare_at_price: 9 },
    { id: "w", store_id: "s1", active: true, visibility: "visible", price: 9, compare_at_price: 9 },
  ];
  assert.equal(await storeHasSale(fakeAdmin({ products, product_variants: [] }), "s1"), false);
});

test("if the read fails the answer is unknown and the Sale link stays visible", async () => {
  const unknown = await storeHasSale(fakeAdmin({ products: plain(3) }, "products"), "s1");
  assert.equal(unknown, null);
  const link: any = { id: "1", menuId: "m", parentId: null, label: "Sale", linkType: "custom", targetId: null, targetUrl: "/collections/sale", resolvedHref: "/collections/sale", openInNewTab: false, position: 0 };
  const out = markDeadLinks([link], buildLiveLinkContext({ themeCode: "beauty-klub", sections: [], products: plain(200), hasSale: unknown }));
  assert.equal(out[0].targetMissing, undefined);
  assert.equal(linksToSalePage([link]), true);
});

test("the full-store answer wins over the newest-200 list", () => {
  const newest200 = plain(200);
  const link: any = { id: "1", menuId: "m", parentId: null, label: "Sale", linkType: "custom", targetId: null, targetUrl: "/collections/sale", resolvedHref: "/collections/sale", openInNewTab: false, position: 0 };
  const dead = markDeadLinks([link], buildLiveLinkContext({ themeCode: "beauty-klub", sections: [], products: newest200 }));
  assert.equal(dead[0].targetMissing, true);
  const live = markDeadLinks([link], buildLiveLinkContext({ themeCode: "beauty-klub", sections: [], products: newest200, hasSale: true }));
  assert.equal(live[0].targetMissing, undefined);
});

const dated = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, store_id: "s1", active: true, visibility: "visible", price: 10, compare_at_price: null, created_at: new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString() }));

test("sale page list: a discounted product beyond the newest 500 is found, newest first", async () => {
  const products = dated(600);
  products[0] = { ...products[0], id: "oldest", price: 5, compare_at_price: 9 };
  products[3] = { ...products[3], id: "older", price: 5, compare_at_price: 9 };
  const variantSale = [{ price: 4, compare_at_price: 8, active: true, products: { id: "p300", created_at: products[300].created_at, price: 10, active: true, visibility: "visible", store_id: "s1" } }];
  const refs = await listSaleProducts(fakeAdmin({ products, product_variants: variantSale }), "s1");
  assert.deepEqual(refs?.map((r) => r.id), ["p300", "older", "oldest"]);
});

test("sale page list: no sale is an empty list, a failed read is unknown (not 'no sale')", async () => {
  assert.deepEqual(await listSaleProducts(fakeAdmin({ products: dated(600), product_variants: [] }), "s1"), []);
  assert.equal(await listSaleProducts(fakeAdmin({ products: dated(3) }, "product_variants"), "s1"), null);
});

const DAY = 86400000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();
const scheduled = (over: Row): Row => ({ id: "sch", store_id: "s1", active: true, visibility: "visible", price: 10, compare_at_price: null, sale_price: 7, created_at: iso(-900), ...over });

test("a scheduled sale price counts only while its window is running", async () => {
  const run = (row: Row) => storeHasSale(fakeAdmin({ products: [...dated(300), row], product_variants: [] }), "s1");
  assert.equal(await run(scheduled({ sale_starts_at: iso(-1), sale_ends_at: iso(1) })), true);
  assert.equal(await run(scheduled({ sale_starts_at: null, sale_ends_at: null })), true);
  assert.equal(await run(scheduled({ sale_starts_at: iso(1), sale_ends_at: iso(2) })), false);
  assert.equal(await run(scheduled({ sale_starts_at: iso(-3), sale_ends_at: iso(-1) })), false);
  assert.equal(await run(scheduled({ sale_price: 12, sale_starts_at: null })), false);
});

test("sale page list includes a running scheduled sale and skips an ended one", async () => {
  const refs = await listSaleProducts(
    fakeAdmin({ products: [scheduled({ id: "live", sale_ends_at: iso(1) }), scheduled({ id: "over", sale_ends_at: iso(-1) })], product_variants: [] }),
    "s1"
  );
  assert.deepEqual(refs?.map((r) => r.id), ["live"]);
});
