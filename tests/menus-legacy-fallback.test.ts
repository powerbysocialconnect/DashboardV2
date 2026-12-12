import test from "node:test";
import assert from "node:assert/strict";
import { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";

type Rows = Record<string, any[]>;

function fakeClient(rows: Rows): any {
  return {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      const q: any = {
        select: () => q,
        eq: (col: string, val: unknown) => (filters.push([col, val]), q),
        in: () => q,
        order: () => q,
        then: (resolve: (v: unknown) => unknown) => resolve({ data: (rows[table] ?? []).filter((r) => filters.every(([c, v]) => !(c in r) || r[c] === v)), error: null }),
      };
      return q;
    },
  };
}

const pages = [
  { id: "p1", title: "Shipping", slug: "shipping", is_published: true, show_in_header: false, show_in_footer: true, nav_order: 0, footer_order: 0 },
  { id: "p2", title: "Hidden one", slug: "hidden", is_published: false, show_in_header: false, show_in_footer: true, nav_order: 0, footer_order: 1 },
];

test("with no menu rows the page flags drive the footer", async () => {
  const out = await loadResolvedStoreMenus(fakeClient({ store_pages: pages }), "s1");
  assert.equal(out.source, "pages_fallback");
  assert.equal(out.footer[0].items.length, 1);
});

test("a header menu row alone never blanks the footer", async () => {
  const out = await loadResolvedStoreMenus(
    fakeClient({
      store_menus: [{ id: "m1", store_id: "s1", handle: "header", title: "Header menu", location: "header" }],
      store_menu_items: [],
      store_pages: pages,
    }),
    "s1"
  );
  assert.equal(out.source, "menus");
  assert.equal(out.footer.length, 1);
  assert.equal(out.footer[0].items[0].label, "Shipping");
});

test("a footer menu row that exists wins, even when it is empty on purpose", async () => {
  const out = await loadResolvedStoreMenus(
    fakeClient({
      store_menus: [{ id: "m2", store_id: "s1", handle: "footer", title: "Footer menu", location: "footer" }],
      store_menu_items: [],
      store_pages: pages,
    }),
    "s1"
  );
  assert.equal(out.footer.length, 1);
  assert.equal(out.footer[0].items.length, 0);
});
