import assert from "node:assert/strict";
import test from "node:test";
import {
  handleAdminAccessGet, handleAdminAccessPatch, type AdminAccessDeps, type AdminAccessStore,
} from "../lib/storefront/adminAccessHandler";

const endpoint = "https://dashboard.pixeocommerce.com/api/admin/stores/store/storefront-password";

function fixture(overrides: Partial<AdminAccessStore> = {}) {
  const state: AdminAccessStore = {
    id: "store", subdomain: "test-shop", access_mode: "public",
    storefront_password_version: 4, storefront_password_set_at: null, hasSecret: true, blocked: false,
    updated_at: "2026-12-06T00:00:00Z",
    ...overrides,
  };
  const calls: string[] = [];
  const logs: Parameters<AdminAccessDeps["logAction"]>[0][] = [];
  const deps: AdminAccessDeps = {
    getAdminUserId: async () => ({ userId: "admin" }),
    findStore: async () => state,
    sealPassword: async (password, storeId) => {
      assert.equal(storeId, state.id);
      assert.ok(password.length >= 10);
      calls.push("seal");
      return "fixture-verifier";
    },
    upsertSecret: async (_storeId, hash) => {
      assert.equal(hash, "fixture-verifier");
      calls.push("secret");
      state.hasSecret = true;
      return { error: null };
    },
    deleteSecret: async () => {
      calls.push("delete");
      state.hasSecret = false;
      return { error: null };
    },
    updateStoreIfVersion: async (_storeId, expected, patch) => {
      calls.push("update");
      if (expected !== state.storefront_password_version) return { error: null, stale: true };
      Object.assign(state, patch);
      return { error: null, stale: false };
    },
    clearHostCache: (subdomain) => { assert.equal(subdomain, state.subdomain); calls.push("cache"); },
    logAction: async (entry) => { logs.push(entry); calls.push("audit"); },
  };
  async function patch(body: object, origin = "https://dashboard.pixeocommerce.com") {
    const result = await handleAdminAccessPatch(new Request(endpoint, {
      method: "PATCH", headers: { origin }, body: JSON.stringify(body),
    }), state.id, deps);
    assert.equal(result.headers.get("Cache-Control"), "no-store, private");
    return { status: result.status, body: await result.json() };
  }
  return { state, deps, calls, logs, patch };
}

test("admin auth and same-origin validation prevent writes or credential disclosure", async () => {
  const { deps, calls, patch } = fixture();
  assert.equal((await patch({ action: "lock" }, "https://another.example")).status, 403);
  deps.getAdminUserId = async () => ({ status: 401 });
  assert.equal((await patch({ action: "lock" })).status, 401);
  assert.equal((await handleAdminAccessGet("store", deps)).status, 401);
  deps.getAdminUserId = async () => ({ status: 403 });
  assert.equal((await patch({ action: "unlock" })).status, 403);
  assert.equal((await handleAdminAccessGet("store", deps)).status, 403);
  deps.getAdminUserId = async () => ({ userId: "admin" });
  assert.equal((await patch({ action: "reveal" })).status, 400);
  assert.equal((await patch({ action: "constructor" })).status, 400);
  const get = await handleAdminAccessGet("store", deps);
  assert.equal(get.headers.get("Cache-Control"), "no-store, private");
  assert.deepEqual(await get.json(), { mode: "public", hasPassword: true, version: 4, passwordSetAt: null, blocked: false });
  deps.findStore = async () => null;
  assert.equal((await patch({ action: "unlock" })).status, 404);
  assert.deepEqual(calls, []);
});

test("blocked stores can lock and unlock without deleting the saved secret", async () => {
  const { state, calls, logs, patch } = fixture({ blocked: true });
  assert.equal((await patch({ action: "lock", version: 4 })).body.mode, "password");
  const unlocked = await patch({ action: "unlock", version: 5 });
  assert.equal(unlocked.body.mode, "public");
  assert.equal(unlocked.body.blocked, true);
  assert.equal(state.hasSecret, true);
  assert.equal(state.storefront_password_version, 6);
  assert.deepEqual(calls, ["update", "cache", "audit", "update", "cache", "audit"]);
  assert.deepEqual(logs.map((row) => row.action), ["admin_storefront_locked", "admin_storefront_unlocked"]);
});

test("setting or generating replaces the owner-revealable secret, optionally locking it", async () => {
  const { state, calls, logs, patch } = fixture({ hasSecret: false });
  assert.equal((await patch({ action: "lock" })).body.code, "no_password");
  assert.equal((await patch({ action: "set", password: "tiny" })).status, 400);
  assert.deepEqual(calls, []);

  const set = await patch({ action: "set", password: "Fixture-typed#2026", version: 4 });
  assert.equal(set.status, 200);
  assert.equal(set.body.mode, "public");
  assert.ok(state.storefront_password_set_at);
  assert.equal(set.body.hasPassword, true);
  assert.equal(set.body.generatedPassword, undefined);
  assert.deepEqual(calls, ["seal", "update", "secret", "cache", "audit"]);

  const generated = await patch({ action: "generate", lock: true, version: 5 });
  assert.equal(generated.status, 200);
  assert.equal(generated.body.mode, "password");
  assert.equal(generated.body.generatedPassword.length, 12);
  assert.deepEqual(logs.map((row) => row.action), ["admin_storefront_password_set", "admin_storefront_password_generated"]);
  assert.deepEqual(logs[1].details, { version: 6, previousMode: "public", nextMode: "password" });
  assert.ok(!JSON.stringify(logs).includes(generated.body.generatedPassword));
});

test("delete is public-only, updates the version first, and requires a new secret to lock", async () => {
  const { calls, logs, state, patch } = fixture({ access_mode: "password", storefront_password_set_at: "2026-12-06T00:00:00Z" });
  assert.equal((await patch({ action: "delete" })).body.code, "locked");
  assert.deepEqual(calls, []);
  await patch({ action: "unlock" });
  calls.length = 0;
  const result = await patch({ action: "delete" });
  assert.equal(result.body.hasPassword, false);
  assert.equal(state.storefront_password_set_at, null);
  assert.deepEqual(calls, ["update", "cache", "delete", "audit"]);
  assert.equal(logs.at(-1)?.action, "admin_storefront_password_deleted");
  assert.equal((await patch({ action: "lock" })).body.code, "no_password");
});

test("client and database version conflicts and store errors do not log a successful update", async () => {
  const { calls, deps, patch } = fixture();
  assert.equal((await patch({ action: "set", password: "Fixture-typed#2026", version: 3 })).body.code, "stale");
  assert.deepEqual(calls, []);
  deps.updateStoreIfVersion = async () => ({ stale: true, error: null });
  const staleSet = await patch({ action: "set", password: "Fixture-typed#2026", version: 4 });
  assert.equal(staleSet.status, 409);
  assert.equal(staleSet.body.code, "stale");
  assert.deepEqual(calls, ["seal"]);
  calls.length = 0;
  deps.updateStoreIfVersion = async () => ({ stale: false, error: "fixture write failure" });
  assert.equal((await patch({ action: "generate" })).status, 500);
  assert.deepEqual(calls, ["seal"]);
});

test("a failed secret write rolls back the store only if its claimed version is current", async () => {
  for (const concurrent of [false, true]) {
    const { state, calls, deps, logs, patch } = fixture({
      access_mode: null, storefront_password_version: null, hasSecret: false,
    });
    const before = { ...state };
    deps.upsertSecret = async () => {
      assert.equal(state.storefront_password_version, 1);
      calls.push("failed secret");
      if (concurrent) state.storefront_password_version = 2;
      return { error: "fixture write failure" };
    };
    assert.equal((await patch({ action: "generate", lock: true, version: 0 })).status, 500);
    assert.deepEqual(calls, ["seal", "update", "failed secret", "update", "cache"]);
    assert.deepEqual(logs, []);
    if (concurrent) assert.equal(state.storefront_password_version, 2);
    else assert.deepEqual(state, before);
  }
});
