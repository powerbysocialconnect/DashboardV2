import { test } from "node:test";
import assert from "node:assert/strict";
import { readStoreThemeConfig } from "../lib/stores/readStoreThemeConfig";

type Result = { data: unknown; error: { code: string; message: string } | null };

// Minimal chainable, awaitable stand-in for the Supabase query builder (one table: "store_theme_configs").
function fakeSupabase(result: Result) {
  return {
    from() {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq", "maybeSingle"]) {
        builder[method] = () => builder;
      }
      builder.then = (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(result).then(resolve, reject);
      return builder;
    },
  };
}

const TIMEOUT = { code: "57014", message: "canceling statement due to statement timeout" };

test("theme config: a read error (statement timeout) throws instead of returning null", async () => {
  const supabase = fakeSupabase({ data: null, error: TIMEOUT });
  await assert.rejects(() => readStoreThemeConfig(supabase as never, "store-1"), (error: unknown) => {
    assert.equal((error as { code: string }).code, "57014");
    return true;
  });
});

test("theme config: no saved row returns null so the caller uses its fallback", async () => {
  const supabase = fakeSupabase({ data: null, error: null });
  assert.equal(await readStoreThemeConfig(supabase as never, "store-1"), null);
});

test("theme config: a saved row is returned as is", async () => {
  const row = { store_id: "store-1", theme_code: "rosethimble", theme_settings: {} };
  const supabase = fakeSupabase({ data: row, error: null });
  assert.deepEqual(await readStoreThemeConfig(supabase as never, "store-1"), row);
});
