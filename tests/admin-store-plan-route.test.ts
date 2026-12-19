import test from "node:test";
import assert from "node:assert/strict";
import { handleAdminStorePlanPut } from "@/lib/billing/adminStorePlan";
import { isSiteModeStore } from "@/lib/themes/siteMode";

interface MockStoreState {
  id: string;
  owner_id: string;
  current_plan_name: string;
  branding: Record<string, unknown>;
}

function makeAdminDeps(initialStore: MockStoreState, subscriptionId: string | null = null) {
  const storeState: MockStoreState = {
    ...initialStore,
    branding: { ...initialStore.branding },
  };
  let billingUpsert: Record<string, unknown> | null = null;
  let profileUpdate: Record<string, unknown> | null = null;

  const adminClient = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { is_admin: true }, error: null }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            profileUpdate = payload;
            return {
              eq: async () => ({ error: null }),
            };
          },
        };
      }
      if (table === "stores") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: {
                  id: storeState.id,
                  owner_id: storeState.owner_id,
                  branding: storeState.branding,
                },
                error: null,
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => ({
            eq: async () => {
              if (typeof payload.current_plan_name === "string") {
                storeState.current_plan_name = payload.current_plan_name;
              }
              if (payload.branding && typeof payload.branding === "object") {
                storeState.branding = payload.branding as Record<string, unknown>;
              }
              return { error: null };
            },
          }),
        };
      }
      if (table === "store_billing_settings") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { stripe_subscription_id: subscriptionId }, error: null }),
            }),
          }),
          upsert: async (payload: Record<string, unknown>) => {
            billingUpsert = payload;
            return { error: null };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as any;

  return {
    getStoreState: () => storeState,
    getBillingUpsert: () => billingUpsert,
    getProfileUpdate: () => profileUpdate,
    deps: {
      createSupabase: async () =>
        ({
          auth: {
            getUser: async () => ({
              data: { user: { id: "admin-1", email: "admin@pixeocommerce.com" } },
              error: null,
            }),
          },
        }) as any,
      createAdmin: () => adminClient,
      logAction: async () => {},
      checkDowngradeDomain: async () => ({ downgraded: false }),
    },
  };
}

test("PUT /api/admin/stores/[id]/plan moves basic-site store to custom store mode and merges branding", async () => {
  const mock = makeAdminDeps({
    id: "store-basic",
    owner_id: "owner-1",
    current_plan_name: "basic-site",
    branding: { kind: "site", accent: "#111111" },
  });

  assert.equal(isSiteModeStore(mock.getStoreState()), true);

  const req = new Request("http://localhost/api/admin/stores/store-basic/plan", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planName: "custom" }),
  }) as any;

  const res = await handleAdminStorePlanPut(req, "store-basic", mock.deps);
  assert.equal(res.status, 200);

  const updated = mock.getStoreState();
  assert.equal(updated.current_plan_name, "custom-store");
  assert.deepEqual(updated.branding, { kind: "store", accent: "#111111" });
  assert.equal(isSiteModeStore(updated), false);
  assert.equal(mock.getBillingUpsert()?.plan_name, "custom-store");
  assert.equal(mock.getBillingUpsert()?.subscription_plan, "custom-store");
  assert.equal(mock.getProfileUpdate(), null, "the owner's account is not changed");
});

test("PUT /api/admin/stores/[id]/plan moves growth-store to basic-site website mode and merges branding", async () => {
  const mock = makeAdminDeps({
    id: "store-2",
    owner_id: "owner-2",
    current_plan_name: "growth-store",
    branding: { kind: "store", logo: "https://example.com/logo.png" },
  });

  assert.equal(isSiteModeStore(mock.getStoreState()), false);

  const req = new Request("http://localhost/api/admin/stores/store-2/plan", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planName: "basic-site" }),
  }) as any;

  const res = await handleAdminStorePlanPut(req, "store-2", mock.deps);
  assert.equal(res.status, 200);

  const updated = mock.getStoreState();
  assert.equal(updated.current_plan_name, "basic-site");
  assert.deepEqual(updated.branding, { kind: "site", logo: "https://example.com/logo.png" });
  assert.equal(isSiteModeStore(updated), true);
  assert.equal(mock.getBillingUpsert()?.plan_name, "basic-site");
  assert.equal(mock.getProfileUpdate(), null, "the owner's account is not changed");
});

test("PUT /api/admin/stores/[id]/plan keeps what Stripe bills when the site has a subscription", async () => {
  const mock = makeAdminDeps(
    { id: "store-3", owner_id: "owner-3", current_plan_name: "growth-store", branding: {} },
    "sub_3"
  );
  const req = new Request("http://localhost/api/admin/stores/store-3/plan", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planName: "custom" }),
  }) as any;

  const res = await handleAdminStorePlanPut(req, "store-3", mock.deps);
  assert.equal(res.status, 200);
  assert.equal(mock.getStoreState().current_plan_name, "custom-store");
  assert.deepEqual(mock.getBillingUpsert(), {
    store_id: "store-3",
    plan_name: "custom-store",
    billing_status: "active",
  });
  assert.equal(mock.getProfileUpdate(), null);
});
