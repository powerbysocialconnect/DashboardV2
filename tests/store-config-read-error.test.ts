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

// The service-role client is only reached after the store row is read, so these tests never call it.
mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => {
      throw new Error("admin client must not be used before the store row is read");
    },
    createServerSupabaseClient: async () => ({}),
  },
});

const { getStoreConfig } = await import("../lib/stores/getStoreConfig");

type Result = { data: unknown; error: { code: string; message: string } | null };

// Minimal chainable, awaitable stand-in for the Supabase query builder (one table: "stores").
function fakeSupabase(result: Result) {
  return {
    from() {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq", "maybeSingle", "single"]) {
        builder[method] = () => builder;
      }
      builder.then = (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(result).then(resolve, reject);
      return builder;
    },
  };
}

const TIMEOUT = { code: "57014", message: "canceling statement due to statement timeout" };

test("store row: a read error (statement timeout) throws instead of returning null", async () => {
  const supabase = fakeSupabase({ data: null, error: TIMEOUT });
  await assert.rejects(() => getStoreConfig(supabase as never, "store-1"), (error: unknown) => {
    assert.equal((error as { code: string }).code, "57014");
    return true;
  });
});

test("store row: no matching row returns null (a real 404, not an error)", async () => {
  const supabase = fakeSupabase({ data: null, error: null });
  assert.equal(await getStoreConfig(supabase as never, "missing-store"), null);
});
