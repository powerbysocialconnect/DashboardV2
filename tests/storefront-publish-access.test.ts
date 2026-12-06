import test from "node:test";
import assert from "node:assert/strict";
import { hashStorefrontPassword, verifyStorefrontPassword } from "../lib/storefront/access";
import { handleAccessGet, handleAccessPatch, type AccessHandlerDeps } from "../lib/storefront/accessHandler";
import { hashAndSealStorefrontPassword, unsealGeneratedPassword } from "../lib/storefront/passwordSecret";
import { getEffectiveState, isStorePubliclyAccessible, canStoreAcceptCheckout } from "../lib/stores/storeState";

test("owner reveal is private and publishing then re-locking keeps the same usable password", async () => {
  const key = "fixture-service-role-key-used-locally-only";
  const password = "Example#Dark2026";
  const id = "fixture-id";
  const hash = await hashStorefrontPassword(password);
  const store = {
    id, owner_id: "owner", subdomain: "fixture-store", access_mode: "password",
    storefront_password_hash: hash, storefront_password_version: 0, storefront_page: {},
  };
  let user = "owner";
  const deps: AccessHandlerDeps = {
    getAuthenticatedUserId: async () => user,
    findStoreById: async () => store,
    isAdminUser: async (userId) => userId === "admin",
    hashPassword: (value, storeId) => hashAndSealStorefrontPassword(value, storeId, key),
    updateStoreAccess: async (_id, patch) => {
      const { storefront_password_hash, ...fields } = patch;
      Object.assign(store, fields);
      if (storefront_password_hash !== undefined) store.storefront_password_hash = storefront_password_hash;
      return { error: null };
    },
    revealGeneratedPassword: (row) => unsealGeneratedPassword(row.storefront_password_hash!, row.id, key),
    clearHostCache: () => {},
    logAction: async () => {},
  };
  const request = (mode: string) => new Request("https://dashboard.pixeocommerce.com/access", {
    method: "PATCH", body: JSON.stringify({ mode }),
  });
  const reveal = new Request("https://dashboard.pixeocommerce.com/access?reveal=1");
  const legacy = await handleAccessGet(new Request("https://dashboard.pixeocommerce.com/access"), id, deps);
  assert.deepEqual(await legacy.json(), { hasPassword: true, canReveal: false });
  const typed = await handleAccessPatch(new Request("https://dashboard.pixeocommerce.com/access", {
    method: "PATCH", body: JSON.stringify({ mode: "password", password }),
  }), id, deps);
  assert.equal(typed.status, 200);
  const record = store.storefront_password_hash;
  assert.match(record, /~v1~/);
  const settings = await handleAccessGet(new Request("https://dashboard.pixeocommerce.com/access"), id, deps);
  assert.deepEqual(await settings.json(), { hasPassword: true, canReveal: true });

  user = "admin";
  assert.equal((await handleAccessGet(reveal, id, deps)).status, 403);
  user = "non-owner";
  assert.equal((await handleAccessGet(reveal, id, deps)).status, 403);
  user = "owner";
  const visible = await handleAccessGet(reveal, id, deps);
  assert.equal(visible.headers.get("cache-control"), "no-store, private");
  assert.deepEqual(await visible.json(), { password });

  assert.equal((await handleAccessPatch(request("public"), id, deps)).status, 200);
  assert.equal(store.access_mode, "public");
  assert.equal(store.storefront_password_version, 2);
  assert.equal(store.storefront_password_hash, record);
  assert.equal((await handleAccessPatch(request("password"), id, deps)).status, 200);
  assert.equal(store.access_mode, "password");
  assert.equal(store.storefront_password_version, 3);
  assert.equal(store.storefront_password_hash, record);
  assert.equal(await verifyStorefrontPassword(record, password), true);
  assert.equal(await verifyStorefrontPassword(record, "incorrect"), false);
  assert.equal(await verifyStorefrontPassword(hash, password), true);
  assert.equal(unsealGeneratedPassword(record, "other-store", key), null);
  assert.equal(unsealGeneratedPassword(hash, id, key), null);
});


for (const scenario of [
  { name: "an owner without a plan", fields: {}, effective: "active" },
  { name: "an unpublished Premium owner", fields: { current_plan_name: "premium-store", vision_published: false }, effective: "active" },
  { name: "a billing-suspended owner", fields: { billing_status: "suspended" }, effective: "suspended_unpaid" },
  { name: "an owner of a disabled store", fields: { is_disabled: true }, effective: "disabled" },
  { name: "an owner of a trashed store", fields: { public_status: "trashed" }, effective: "trashed" },
] as const) {
  test(`${scenario.name} can unlock while storefront lifecycle rules still apply`, async () => {
    const store = {
      id: "store", owner_id: "owner", subdomain: "fixture-store", access_mode: "password",
      storefront_password_hash: "retained-hash", storefront_password_version: 1,
      storefront_page: null, billing_status: null as string | null, ...scenario.fields,
    };
    const response = await handleAccessPatch(new Request("https://dashboard.pixeocommerce.com/access", {
      method: "PATCH", body: JSON.stringify({ mode: "public" }),
    }), store.id, {
      getAuthenticatedUserId: async () => "owner",
      findStoreById: async () => store,
      isAdminUser: async () => false,
      updateStoreAccess: async (_id, patch) => {
        assert.equal(patch.storefront_password_hash, undefined);
        Object.assign(store, patch);
        return { error: null };
      },
      clearHostCache: () => {},
      logAction: async () => {},
    });
    assert.equal(response.status, 200);
    assert.equal(store.access_mode, "public");
    assert.equal(store.storefront_password_hash, "retained-hash");
    assert.equal(store.storefront_password_version, 2);
    const state = getEffectiveState(store);
    assert.equal(state, scenario.effective);
    assert.equal(isStorePubliclyAccessible(state), scenario.effective === "active");
    assert.equal(canStoreAcceptCheckout(store).allowed, scenario.effective === "active");
  });
}
