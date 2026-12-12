import test from "node:test";
import assert from "node:assert/strict";
import { seedMenuFromPageFlags } from "@/lib/menus/seedFromPageFlags";

const pages = [
  { id: "3c144397-25ef-4913-ba0c-bb76248e648c", title: "About us", slug: "about-us", show_in_header: true, show_in_footer: false, nav_order: 0, footer_order: 0 },
];

function fakeAdmin(opts: { existingItems?: number; rpcError?: string }) {
  const rpcCalls: any[] = [];
  const admin: any = {
    from(table: string) {
      const q: any = {
        select: (_cols?: string, o?: any) => {
          q._head = Boolean(o?.head);
          return q;
        },
        eq: () => q,
        maybeSingle: async () => ({ data: { id: "m1", store_id: "s1", handle: "header-menu", title: "Header menu", location: "header" }, error: null }),
        then: (resolve: (v: unknown) => unknown) => {
          if (table === "store_menu_items") return resolve({ data: null, count: opts.existingItems ?? 0, error: null });
          if (table === "store_pages") return resolve({ data: pages, error: null });
          return resolve({ data: [], error: null });
        },
      };
      return q;
    },
    rpc: async (name: string, args: any) => {
      rpcCalls.push({ name, args });
      return opts.rpcError ? { data: null, error: { message: opts.rpcError } } : { data: [], error: null };
    },
  };
  return { admin, rpcCalls };
}

test("a new header menu is filled with the pages the store already shows", async () => {
  const { admin, rpcCalls } = fakeAdmin({});
  const n = await seedMenuFromPageFlags(admin, { storeId: "s1", menuId: "m1", location: "header" });
  assert.equal(n, 1);
  assert.equal(rpcCalls.length, 1);
});

test("a menu that already has links is left alone", async () => {
  const { admin, rpcCalls } = fakeAdmin({ existingItems: 2 });
  assert.equal(await seedMenuFromPageFlags(admin, { storeId: "s1", menuId: "m1", location: "header" }), 0);
  assert.equal(rpcCalls.length, 0);
});

test("a failed save throws so the caller can undo the new menu", async () => {
  const { admin } = fakeAdmin({ rpcError: "boom" });
  await assert.rejects(() => seedMenuFromPageFlags(admin, { storeId: "s1", menuId: "m1", location: "header" }));
});

test("custom menus are never seeded", async () => {
  const { admin, rpcCalls } = fakeAdmin({});
  assert.equal(await seedMenuFromPageFlags(admin, { storeId: "s1", menuId: "m1", location: "custom" }), 0);
  assert.equal(rpcCalls.length, 0);
});
