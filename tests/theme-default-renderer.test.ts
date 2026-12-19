import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { virtualDefaultThemeConfig } from "@/lib/stores/getStoreConfig";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig } from "@/lib/themes/validateThemeConfig";

/**
 * A website with no theme row yet shows Groundwork to its visitors, not Core, until the owner first saves.
 * A store with no row keeps Core. A saved row always wins (checked in the source: the virtual row is only
 * used when readStoreThemeConfig found nothing).
 */

test("website with no theme row: the public renderer starts on groundwork", () => {
  for (const plan of ["starter-site", "basic-site", "growth-site", "maintenance-site", "premium-site", "pro-site", "website-blog", "website-bookings-blog"]) {
    const row = virtualDefaultThemeConfig("store-1", plan);
    assert.ok(row, plan);
    assert.equal(row.theme_code, "groundwork", plan);
    // it goes down the same schema-driven path as a saved row and resolves Groundwork's own sections
    const def = getThemeByCode(row.theme_code)!;
    const raw = row.theme_settings as unknown as { tokens: Record<string, unknown>; sections: Record<string, Record<string, unknown>> };
    const resolved = mergeThemeConfigWithDefaults(def, sanitizeStoredConfig(def, raw));
    assert.ok(Object.keys(resolved.sections).length > 0, plan);
  }
});

test("store with no theme row: the public renderer stays on core", () => {
  for (const plan of ["launch", "starter", "growth-store", "maintenance", "premium", "pro", "website-store-blog", "custom", "custom-site"]) {
    assert.equal(virtualDefaultThemeConfig("store-1", plan), null, plan);
  }
});

test("a saved row wins over the default, and the default is never written", () => {
  const src = readFileSync("lib/stores/getStoreConfig.ts", "utf8");
  assert.ok(src.includes("storedThemeConfig ?? virtualDefaultThemeConfig("));
  // overrides and writes only look at a real row
  assert.ok(src.includes("if (storedThemeConfig) {"));
  assert.ok(!/\.(insert|update|upsert)\(/.test(src));
});
