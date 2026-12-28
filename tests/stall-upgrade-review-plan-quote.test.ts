/** The plan check before an upgrade, and the cart quote matching checkout when an accepted offer is in the bag. */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

let db: FakeDb = {};

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => fakeSupabase(db),
    createServerSupabaseClient: async () => fakeSupabase(db),
  },
});
mock.module("@/lib/headless/storeGate", {
  namedExports: {
    assertStorePublic: async () => ({ ok: true, store: { id: "s1" }, state: "active", corsHeaders: {} }),
    assertStoreCanSell: async () => ({ ok: true, store: { id: "s1" }, state: "active", corsHeaders: {} }),
  },
});
mock.module("@/lib/stalls/offers", {
  namedExports: {
    getAcceptedOfferByToken: async (_admin: unknown, input: { token: unknown }) =>
      input.token === "good"
        ? { offerId: "o1", pricePence: 3000, variantId: null, buyerEmail: null, expiresAt: "2999-01-01T00:00:00Z" }
        : null,
    resolveOfferLinePricing: (_unit: number, offer: number) => ({ unitMinor: offer, quantity: 1 }),
  },
});

const quote = await import("../app/api/headless/stores/[id]/shipping-quote/route");
const { isStorePlan, isReallyPaid, loadUpgradeEligibility } = await import("../lib/stalls/upgrade");
const { toCheckoutItem } = await import("../lib/commerce/cartLine");

const PRODUCT = "11111111-1111-4111-8111-111111111111";

test("only a plan with a store in it counts, spelled however Stripe or the website spells it", () => {
  for (const plan of ["starter-store", "Growth Store", "premuim-store", "website-store-blog", "Custom Site"]) {
    assert.equal(isStorePlan(plan), true, plan);
  }
  for (const plan of ["starter-site", "portfolio-website", "blog", "stall-plus", "", null]) {
    assert.equal(isStorePlan(plan), false, String(plan));
  }
});

test("an active subscription with an unpaid latest invoice is not paid", () => {
  assert.equal(isReallyPaid("active", { status: "paid" }), true);
  assert.equal(isReallyPaid("trialing", { status: "open", amount_remaining: 0 }), true);
  assert.equal(isReallyPaid("active", { status: "open", amount_remaining: 2900 }), false);
  assert.equal(isReallyPaid("active", "in_123"), false);
  assert.equal(isReallyPaid("past_due", { status: "paid" }), false);
});

test("the upgrade asks Stripe about the invoice, and refuses a website-only plan", async () => {
  const billing = (plan: string) => ({
    store_billing_settings: [{ store_id: "s1", stripe_subscription_id: "sub_1", subscription_plan: plan, subscription_status: "active" }],
    profiles: [],
    stores: [{ id: "s1", owner_id: "u1", trashed_at: null }],
  });
  const stripe = (invoice: object) => ({
    subscriptions: { retrieve: async () => ({ status: "active", latest_invoice: invoice }) },
  });
  const check = (plan: string, invoice: object) =>
    loadUpgradeEligibility(
      fakeSupabase(billing(plan)) as never,
      { id: "s1", owner_id: "u1", current_plan_name: "stall-plus" },
      stripe(invoice)
    );
  assert.deepEqual(await check("starter-store", { status: "paid" }), { eligible: true, planName: "starter-store" });
  const unpaid = await check("starter-store", { status: "open", amount_remaining: 2900 });
  assert.equal(unpaid.eligible === false && unpaid.reason, "PAYMENT_PROBLEM");
  const website = await check("starter-site", { status: "paid" });
  assert.equal(website.eligible === false && website.reason, "NO_STORE_PLAN");
});

test("the cart sends the offer token with its line", () => {
  assert.equal(toCheckoutItem({ product_id: PRODUCT, quantity: 1, offerToken: "good" }).offerToken, "good");
  assert.equal("offerToken" in toCheckoutItem({ product_id: PRODUCT, quantity: 1 }), false);
});

beforeEach(() => {
  db = {
    stores: [{ id: "s1", lane: null, branding: { kind: "store" }, current_plan_name: "starter-store", stall_upgrade: { plan: "stall-pro" }, country: "GB" }],
    products: [
      { id: PRODUCT, store_id: "s1", name: "Coat", price: 60, status: "active", visibility: "visible", active: true, stock: 5, track_inventory: true, requires_shipping: true, product_type: "physical", weight: 1, image_urls: [], product_variants: [] },
    ],
    stall_sales: [],
    shipping_methods: [],
    shipping_profiles: [
      {
        id: "p1",
        store_id: "s1",
        is_default: true,
        shipping_zones: [
          {
            id: "z1", name: "UK", countries: ["GB"], postcode_patterns: [], position: 0,
            shipping_rates: [
              { id: "flat", name: "Standard", kind: "flat", amount: 4, active: true, position: 0 },
              { id: "free", name: "Free over £50", kind: "free_over", amount: 0, free_over_amount: 50, active: true, position: 1 },
            ],
          },
        ],
      },
    ],
  };
});

async function ask(offerToken?: string) {
  const res = await quote.POST(
    new NextRequest("http://localhost/api", {
      method: "POST",
      body: JSON.stringify({ items: [{ productId: PRODUCT, quantity: 1, offerToken }], dest: { country: "GB" } }),
    }),
    { params: Promise.resolve({ id: "s1" }) }
  );
  return { status: res.status, body: await res.json() };
}

test("free postage is worked out on the offer price, as checkout does", async () => {
  const full = await ask();
  assert.equal(full.body.subtotal, 60);
  assert.ok(full.body.options.some((o: any) => o.amount === 0));
  const offered = await ask("good");
  assert.equal(offered.body.subtotal, 30);
  assert.ok(offered.body.options.every((o: any) => o.amount > 0), JSON.stringify(offered.body.options));
  const gone = await ask("used");
  assert.equal(gone.status, 409);
  assert.equal(gone.body.error.code, "OFFER_UNAVAILABLE");
});

