import test from "node:test";
import assert from "node:assert/strict";
import { hashStorefrontPassword, verifyStorefrontPassword } from "../lib/storefront/access";
import { handleAccessGet, handleAccessPatch, type AccessHandlerDeps } from "../lib/storefront/accessHandler";
import { sealGeneratedPassword, unsealGeneratedPassword } from "../lib/storefront/passwordSecret";
import { choosePlan, getActivePublishPlan, publicationPending, requiresPublishedVision } from "../lib/storefront/publishEligibility";

test("publishing requires an active plan, and team-built plans require the published vision", () => {
  const future = "2026-12-08T00:00:00Z";
  const expired = "2026-12-05T00:00:00Z";
  const now = Date.parse("2026-12-06T00:00:00Z");
  const billing = {
    stripe_subscription_id: "fixture-sub",
    subscription_status: "active",
    subscription_plan: "Basic Site",
    subscription_current_period_end: future,
  };

  assert.equal(getActivePublishPlan({}, billing, null, now), "basic-site");
  assert.equal(getActivePublishPlan({}, { ...billing, subscription_current_period_end: expired }, null, now), null);
  assert.equal(getActivePublishPlan({}, { ...billing, stripe_subscription_id: null }, null, now), null);
  assert.equal(getActivePublishPlan({ billing_status: "suspended" }, billing, null, now), null);
  assert.equal(getActivePublishPlan({ billing_status: "past_due", current_plan_name: "Premuim Store", grace_ends_at: future }, null, null, now), "premium-store");
  assert.equal(getActivePublishPlan({ billing_status: "grace", current_plan_name: "starter-site", grace_ends_at: expired }, null, null, now), null);
  assert.equal(getActivePublishPlan({}, null, { plan_slug: "starter-site", expires_at: future }, now), "starter-site");
  assert.equal(getActivePublishPlan({}, { has_used_launch_store: true, launch_store_payment_date: expired }, null, now), "launch-store");
  assert.equal(requiresPublishedVision("basic-site"), false);
  for (const plan of ["premium-store", "maintain-site", "starter-complete", "pro-complete", "elite-complete"]) {
    assert.equal(requiresPublishedVision(plan), true);
  }
});

test("owner reveal is private and publishing then re-locking keeps the same usable password", async () => {
  const key = "fixture-service-role-key-used-locally-only";
  const password = "Example#Dark2026";
  const id = "fixture-id";
  const hash = await hashStorefrontPassword(password);
  const record = sealGeneratedPassword(hash, password, id, key);
  const store = {
    id, owner_id: "owner", subdomain: "fixture-store", access_mode: "password",
    storefront_password_hash: record, storefront_password_version: 1, storefront_page: {},
  };
  let user = "owner";
  let block: string | null = publicationPending;
  const deps: AccessHandlerDeps = {
    getAuthenticatedUserId: async () => user,
    findStoreById: async () => store,
    isAdminUser: async (userId) => userId === "admin",
    getPublishingBlock: async () => block,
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
  const settings = await handleAccessGet(new Request("https://dashboard.pixeocommerce.com/access"), id, deps);
  assert.deepEqual(await settings.json(), { publishBlock: publicationPending, hasPassword: true, canReveal: true });

  const premium = await handleAccessPatch(request("public"), id, deps);
  assert.equal(premium.status, 403);
  assert.equal((await premium.json()).error, publicationPending);
  block = choosePlan;
  const lapsed = await handleAccessPatch(request("public"), id, deps);
  assert.equal(lapsed.status, 403);
  assert.equal((await lapsed.json()).error, choosePlan);
  assert.equal(store.access_mode, "password");
  assert.equal(store.storefront_password_version, 1);

  user = "admin";
  assert.equal((await handleAccessGet(reveal, id, deps)).status, 403);
  user = "non-owner";
  assert.equal((await handleAccessGet(reveal, id, deps)).status, 403);
  user = "owner";
  const visible = await handleAccessGet(reveal, id, deps);
  assert.equal(visible.headers.get("cache-control"), "no-store, private");
  assert.deepEqual(await visible.json(), { password });

  block = null;
  assert.equal((await handleAccessPatch(request("public"), id, deps)).status, 200);
  assert.equal(store.access_mode, "public");
  assert.equal(store.storefront_password_version, 2);
  assert.equal(store.storefront_password_hash, record);
  block = choosePlan;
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
