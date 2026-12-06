import test from "node:test";
import assert from "node:assert/strict";
import { handleTrafficPackPost } from "@/app/api/dashboard/stores/[id]/traffic-pack/route";

function makeDeps(storePlanName: string, profilePlanName: string = storePlanName) {
  let stripeCalled = false;
  const admin = {
    from(table: string) {
      if (table === "stores") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "store-1", owner_id: "user-1", current_plan_name: storePlanName },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { stripe_customer_id: "cus_123", subscription_plan: profilePlanName },
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as any;

  return {
    getStripeCalled: () => stripeCalled,
    deps: {
      createSupabase: async () =>
        ({
          auth: {
            getUser: async () => ({
              data: { user: { id: "user-1", email: "owner@example.com" } },
              error: null,
            }),
          },
        }) as any,
      createAdmin: () => admin,
      createCheckoutSession: async () => {
        stripeCalled = true;
        return { id: "cs_test_123", url: "https://checkout.stripe.com/test" };
      },
    },
  };
}

test("POST traffic-pack on Custom Store or Custom Site returns 400 unlimited_plan without calling Stripe", async () => {
  process.env.STRIPE_ADDON_TRAFFIC_25GB = "price_test_25gb";
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";

  for (const planName of ["custom", "custom-site"]) {
    const { deps, getStripeCalled } = makeDeps(planName);
    const req = new Request("https://dashboard.pixeocommerce.com/api/dashboard/stores/store-1/traffic-pack", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pack: "traffic-25gb" }),
    }) as any;
    req.nextUrl = new URL("https://dashboard.pixeocommerce.com/api/dashboard/stores/store-1/traffic-pack");

    const res = await handleTrafficPackPost(req, "store-1", deps);
    const body = await res.json();
    assert.equal(res.status, 400, planName);
    assert.equal(body.code, "unlimited_plan", planName);
    assert.equal(getStripeCalled(), false, planName);
  }
});

test("POST traffic-pack on Pro Store creates a Stripe checkout session", async () => {
  process.env.STRIPE_ADDON_TRAFFIC_25GB = "price_test_25gb";
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";

  const { deps, getStripeCalled } = makeDeps("pro");
  const req = new Request("https://dashboard.pixeocommerce.com/api/dashboard/stores/store-1/traffic-pack", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pack: "traffic-25gb" }),
  }) as any;
  req.nextUrl = new URL("https://dashboard.pixeocommerce.com/api/dashboard/stores/store-1/traffic-pack");

  const res = await handleTrafficPackPost(req, "store-1", deps);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.sessionId, "cs_test_123");
  assert.equal(getStripeCalled(), true);
});

test("POST traffic-pack uses stores.current_plan_name as single source of truth over profiles.subscription_plan", async () => {
  process.env.STRIPE_ADDON_TRAFFIC_25GB = "price_test_25gb";
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";

  const { deps, getStripeCalled } = makeDeps("custom-store", "pro-store");
  const req = new Request("https://dashboard.pixeocommerce.com/api/dashboard/stores/store-1/traffic-pack", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pack: "traffic-25gb" }),
  }) as any;
  req.nextUrl = new URL("https://dashboard.pixeocommerce.com/api/dashboard/stores/store-1/traffic-pack");

  const res = await handleTrafficPackPost(req, "store-1", deps);
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.code, "unlimited_plan");
  assert.equal(getStripeCalled(), false);
});
