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

type QueryResult = { data: unknown; error: null };

function makeBuilder(result: QueryResult) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "maybeSingle", "single", "order", "limit"]) {
    builder[method] = () => builder;
  }
  builder.then = (resolve: (v: QueryResult) => unknown, reject?: (r: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const fakeStore = {
  id: "store-no-theme",
  owner_id: "owner-1",
  name: "No Theme Store",
  subdomain: "no-theme",
  description: null,
  public_status: "active",
  is_disabled: false,
  currency: "GBP",
  branding: {},
  stripe_connected: false,
  status: "active",
};

const fakeAdminClient = {
  from(table: string) {
    if (table === "store_theme_configs") {
      return makeBuilder({ data: null, error: null });
    }
    if (table === "stores") {
      return makeBuilder({
        data: {
          current_plan_name: "launch",
          lane: "store",
          branding: {},
          reviews_addon_active: false,
          bookings_addon_active: false,
          bookings_addon_admin_grant: false,
        },
        error: null,
      });
    }
    return makeBuilder({ data: [], error: null });
  },
};

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => fakeAdminClient,
    createServerSupabaseClient: async () => fakeAdminClient,
  },
});

const { getStoreConfig } = await import("../lib/stores/getStoreConfig");

test("getStoreConfig returns null themeConfig (no crash) for a Core-default store without a saved theme row", async () => {
  const supabase = {
    from(table: string) {
      if (table === "stores") return makeBuilder({ data: fakeStore, error: null });
      return makeBuilder({ data: [], error: null });
    },
  };
  const cfg = await getStoreConfig(supabase as never, fakeStore.id);
  assert.ok(cfg);
  assert.equal(cfg.themeConfig, null);
  assert.equal(cfg.isUsingNewConfig, false);
});
