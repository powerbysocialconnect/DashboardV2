import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { readStoreThemeConfig } from "../../lib/stores/readStoreThemeConfig.ts";

test("readStoreThemeConfig reads the saved row for one store", async () => {
  const row = {
    store_id: "store-1",
    theme_code: "core",
    theme_settings: { tokens: {}, sections: {} },
  };
  const calls: unknown[][] = [];
  const chain = {
    select(columns: string) {
      calls.push(["select", columns]);
      return chain;
    },
    eq(column: string, value: string) {
      calls.push(["eq", column, value]);
      return chain;
    },
    async maybeSingle() {
      calls.push(["maybeSingle"]);
      return { data: row, error: null };
    },
  };
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return chain;
    },
  };

  const result = await readStoreThemeConfig(client as never, "store-1");

  assert.deepEqual(result, row);
  assert.deepEqual(calls, [
    ["from", "store_theme_configs"],
    ["select", "*"],
    ["eq", "store_id", "store-1"],
    ["maybeSingle"],
  ]);
});

test("getStoreConfig gates on the caller client but reads theme config with the admin client", async () => {
  const source = await readFile(
    fileURLToPath(
      new URL("../../lib/stores/getStoreConfig.ts", import.meta.url)
    ),
    "utf8"
  );

  // Public-access gate stays on the caller's client.
  assert.match(source, /await supabase\s*\.from\("stores"\)/);
  // Theme config read goes through the service-role client.
  assert.match(source, /const adminClient = createAdminClient\(\);/);
  assert.match(source, /readStoreThemeConfig\(adminClient, storeId\)/);
  assert.doesNotMatch(source, /supabase\s*\.from\("store_theme_configs"\)/);
});
