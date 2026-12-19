import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

// "server-only" is a Next.js guard package with no runtime code here: resolve it to an empty module.
register(
  "data:text/javascript," +
    encodeURIComponent(
      'export async function resolve(s, c, n) { if (s === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true }; return n(s, c); }'
    )
);

// A failed catalog read (for example a Postgres statement timeout, code 57014) must throw,
// not return null. Null means "no store", and the pages turn it into a 404.
mock.module("@/lib/stores/getStoreConfig", {
  namedExports: {
    getStoreConfig: async () => ({
      store: { id: "store-1", subdomain: "repvale" },
      themeConfig: { theme_code: "repvale" },
      effectiveThemeSettings: {},
    }),
  },
});
mock.module("@/lib/menus/resolveStoreMenus", {
  namedExports: { loadResolvedStoreMenus: async () => ({ header: [], footer: [] }) },
});
mock.module("@/lib/storefront/liveMenus", {
  namedExports: { applyLiveMenuLinks: async (_db: unknown, _config: unknown, menus: unknown) => menus },
});
mock.module("@/lib/storefront/beautyKlubProductList", {
  namedExports: { beautyKlubProductList: async () => null },
});

const { resolveStorefront } = await import("../lib/storefront/resolveStoreConfig");

type Result = { data: unknown; error: { code: string; message: string } | null };

// Minimal chainable, awaitable stand-in for the Supabase query builder.
function fakeSupabase(results: Record<string, Result>) {
  return {
    from(table: string) {
      const result = results[table] ?? { data: [], error: null };
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq", "neq", "order", "limit"]) {
        builder[method] = () => builder;
      }
      builder.then = (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(result).then(resolve, reject);
      return builder;
    },
  };
}

const TIMEOUT = { code: "57014", message: "canceling statement due to statement timeout" };

test("catalog: a products statement timeout throws instead of looking like no store", async () => {
  const supabase = fakeSupabase({ products: { data: null, error: TIMEOUT } });
  await assert.rejects(() => resolveStorefront(supabase as never, "store-1"), (error: unknown) => {
    assert.equal((error as { code: string }).code, "57014");
    return true;
  });
});

test("catalog: a categories read error also throws", async () => {
  const supabase = fakeSupabase({ categories: { data: null, error: TIMEOUT } });
  await assert.rejects(() => resolveStorefront(supabase as never, "store-1"), (error: unknown) => {
    assert.equal((error as { code: string }).code, "57014");
    return true;
  });
});

test("catalog: healthy reads still return the catalog", async () => {
  const supabase = fakeSupabase({
    products: { data: [{ id: "p1", name: "Studio rib tank" }], error: null },
    categories: { data: [{ id: "c1", name: "Tops" }], error: null },
  });
  const catalog = await resolveStorefront(supabase as never, "store-1");
  assert.ok(catalog);
  assert.equal(catalog.products.length, 1);
  assert.equal(catalog.categories.length, 1);
});
