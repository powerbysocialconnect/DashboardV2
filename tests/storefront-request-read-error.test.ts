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

type Result = { data: unknown; error: { code: string; message: string } | null };
let storeResult: Result = { data: null, error: null };

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => ({
      from() {
        const builder: Record<string, unknown> = {};
        for (const method of ["select", "eq", "maybeSingle"]) builder[method] = () => builder;
        builder.then = (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
          Promise.resolve(storeResult).then(resolve, reject);
        return builder;
      },
    }),
    createServerSupabaseClient: async () => ({}),
  },
});
mock.module("next/headers", { namedExports: { cookies: async () => ({ get: () => undefined }) } });
mock.module("@/lib/storefront/resolveStoreConfig", {
  namedExports: { resolveStorefront: async () => null, resolveStorefrontShell: async () => null },
});
mock.module("@/lib/storefront/storefrontSession", {
  namedExports: { getStorefrontSessionRole: async () => null },
});
mock.module("@/lib/billing/usage", { namedExports: { recordStorefrontPageView: async () => {} } });

const { getStorefrontRequest } = await import("../lib/storefront/storefrontRequest");

test("storefront access: a store read error throws instead of returning null", async () => {
  storeResult = { data: null, error: { code: "57014", message: "statement timeout" } };
  await assert.rejects(() => getStorefrontRequest("repvale"), (error: unknown) => {
    assert.equal((error as { code: string }).code, "57014");
    return true;
  });
});

test("storefront access: no matching store still returns null (a real 404)", async () => {
  storeResult = { data: null, error: null };
  assert.equal(await getStorefrontRequest("no-such-shop"), null);
});
