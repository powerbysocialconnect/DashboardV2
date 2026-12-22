import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { resolveActiveSiteRole } from "../dashboard/ownerSites";
import {
  getCachedStallData,
  getStallDataCacheVersion,
  invalidateStallDataCache,
  resolveInitialStallData,
  setCachedStallData,
  stallDataCacheKey,
  stallDataCacheSize,
} from "./stallDataCache";
import {
  clearPublicLookupCache,
  loadCachedSocialNetworks,
  loadCachedStallThemeCatalog,
} from "./publicLookupCache";

describe("resolveActiveSiteRole", () => {
  it("returns owner when owner_id matches the signed-in user", () => {
    assert.equal(resolveActiveSiteRole({ owner_id: "user-1" }, "user-1"), "owner");
  });

  it("returns co_owner when owner_id belongs to someone else", () => {
    assert.equal(resolveActiveSiteRole({ owner_id: "user-2" }, "user-1"), "co_owner");
  });

  it("fails safe to co_owner when owner_id is missing or site is null", () => {
    assert.equal(resolveActiveSiteRole({ owner_id: null }, "user-1"), "co_owner");
    assert.equal(resolveActiveSiteRole({}, "user-1"), "co_owner");
    assert.equal(resolveActiveSiteRole(null, "user-1"), "co_owner");
  });
});

describe("stallDataCache", () => {
  beforeEach(() => {
    invalidateStallDataCache();
  });

  it("keys entries by stallId and endpoint so stalls never leak into each other", () => {
    assert.equal(stallDataCacheKey("s1", "stall-items"), "s1::stall-items");
    setCachedStallData("s1", "stall-items", { items: ["a"] });
    setCachedStallData("s2", "stall-items", { items: ["b"] });

    assert.deepEqual(getCachedStallData("s1", "stall-items"), { items: ["a"] });
    assert.deepEqual(getCachedStallData("s2", "stall-items"), { items: ["b"] });
    assert.equal(getCachedStallData("s1", "stall-settings"), undefined);
  });

  it("clears all entries on global invalidation (sign-out / site switch)", () => {
    setCachedStallData("s1", "stall-items", { v: 1 });
    setCachedStallData("s2", "stall-orders", { v: 2 });
    assert.equal(stallDataCacheSize(), 2);

    invalidateStallDataCache();
    assert.equal(stallDataCacheSize(), 0);
    assert.equal(getCachedStallData("s1", "stall-items"), undefined);
  });

  it("prevents an older in-flight reply from overwriting a key invalidated after a save", () => {
    const startedAt = getStallDataCacheVersion("s1", "stall-settings");
    setCachedStallData("s1", "stall-settings", { title: "Before save" }, startedAt);

    // User saves settings -> reload invalidates this key
    invalidateStallDataCache("s1", "stall-settings");
    assert.equal(getCachedStallData("s1", "stall-settings"), undefined);

    // Older reply arrives late and must be rejected
    const wrote = setCachedStallData("s1", "stall-settings", { title: "Stale" }, startedAt);
    assert.equal(wrote, false);
    assert.equal(getCachedStallData("s1", "stall-settings"), undefined);

    // Fresh reply started after invalidation succeeds
    const afterSave = getStallDataCacheVersion("s1", "stall-settings");
    assert.equal(setCachedStallData("s1", "stall-settings", { title: "After save" }, afterSave), true);
    assert.deepEqual(getCachedStallData("s1", "stall-settings"), { title: "After save" });
  });

  it("rejects replies from before a sign-out or site switch", () => {
    const beforeSwitch = getStallDataCacheVersion("s1", "stall-items");
    invalidateStallDataCache();
    assert.equal(setCachedStallData("s1", "stall-items", { leaked: true }, beforeSwitch), false);
    assert.equal(getCachedStallData("s1", "stall-items"), undefined);
  });

  it("invalidates all endpoints for a single stall without touching others", () => {
    setCachedStallData("s1", "stall-items", { a: 1 });
    setCachedStallData("s1", "stall-orders", { b: 2 });
    setCachedStallData("s2", "stall-items", { c: 3 });

    invalidateStallDataCache("s1");
    assert.equal(getCachedStallData("s1", "stall-items"), undefined);
    assert.equal(getCachedStallData("s1", "stall-orders"), undefined);
    assert.deepEqual(getCachedStallData("s2", "stall-items"), { c: 3 });
  });

  it("keeps cached data out of forms unless cache is explicitly opted in", () => {
    setCachedStallData("s1", "stall-settings", { store: { name: "Old" } });

    // Default (forms/editors) never seeds from cache, avoiding stale useDraft values.
    assert.equal(resolveInitialStallData("s1", "stall-settings", false), null);

    // Read-only views opt in explicitly and receive the cached entry immediately.
    assert.deepEqual(resolveInitialStallData("s1", "stall-settings", true), {
      store: { name: "Old" },
    });
  });
});

describe("publicLookupCache", () => {
  beforeEach(() => {
    clearPublicLookupCache();
  });

  it("caches stall_theme_catalog across calls until cleared", async () => {
    let calls = 0;
    const mockAdmin = {
      from() {
        return {
          async select() {
            calls += 1;
            return { data: [{ theme_code: "noir", price_tier: "standard", included_in_plus: true, pro_only: false }], error: null };
          },
        };
      },
    };

    const first = await loadCachedStallThemeCatalog(mockAdmin as never);
    const second = await loadCachedStallThemeCatalog(mockAdmin as never);
    assert.equal(calls, 1);
    assert.deepEqual(first, second);

    clearPublicLookupCache();
    await loadCachedStallThemeCatalog(mockAdmin as never);
    assert.equal(calls, 2);
  });

  it("caches enabled stall_social_networks and preserves last good value on DB error", async () => {
    let calls = 0;
    let shouldFail = false;
    const mockAdmin = {
      from() {
        return {
          select() {
            return {
              async eq() {
                calls += 1;
                if (shouldFail) return { data: null, error: { message: "boom" } };
                return {
                  data: [{ slug: "instagram", name: "Instagram", svg_markup: "<svg/>", url_pattern: "https://instagram.com/{handle}" }],
                  error: null,
                };
              },
            };
          },
        };
      },
    };

    const first = await loadCachedSocialNetworks(mockAdmin as never, 1);
    assert.equal(calls, 1);
    assert.equal(first.length, 1);

    // Wait past 1ms TTL and simulate transient DB error -> returns last good list
    await new Promise((r) => setTimeout(r, 15));
    shouldFail = true;
    const fallback = await loadCachedSocialNetworks(mockAdmin as never, 1);
    assert.equal(calls, 2);
    assert.equal(fallback.length, 1);
  });
});
