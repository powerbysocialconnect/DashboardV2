/**
 * Route-level regression tests for POST /api/headless/stores/:id/checkout.
 *
 * Proves the shopper is charged what the quote showed:
 *  - every amount comes from the database row + the shared pricing/shipping engine;
 *  - a client-sent rate id is only a choice, never an amount;
 *  - archived products, foreign rate ids and unserved countries stop before Stripe.
 *
 * Stripe, the Supabase admin client and the store gate are replaced with in-memory
 * fakes through node:test module mocking (no product code seam needed).
 */
import { mock, test, beforeEach } from "node:test";
import assert from "node:assert/strict";

/* ------------------------------------------------------------------ fixtures */

const STORE_ID = "9cf9fd44-1550-4ef7-a93c-56eaf89ea01d";
const OTHER_STORE_RATE = "aaaaaaaa-0000-4000-8000-000000000099";

const P_TEE = "11111111-1111-4111-8111-111111111111";
const P_SALE = "22222222-2222-4222-8222-222222222222";
const P_ARCHIVED = "33333333-3333-4333-8333-333333333333";
const P_EXPENSIVE = "44444444-4444-4444-8444-444444444444";
const P_DIGITAL = "55555555-5555-4555-8555-555555555555";

const R_FLAT = "rate-flat-395";
const R_FREE = "rate-free-over-100";
const R_IE = "rate-ie-750";
const R_LOCAL = "rate-local-sw1-200";

const D_25 = "66666666-6666-4666-8666-666666666666";

function storeRow() {
  return {
    id: STORE_ID,
    stripe_account_id: "acct_test_123",
    name: "Nyla Clothing",
    currency: "GBP",
    stripe_connected: true,
    is_disabled: false,
    public_status: "active",
    public_notice_copy: null,
    subdomain: "nyla-clothing",
    custom_storefront_url: null,
  };
}

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: P_TEE,
    store_id: STORE_ID,
    name: "E2E Tee",
    price: 40,
    compare_at_price: null,
    sale_price: null,
    sale_starts_at: null,
    sale_ends_at: null,
    image_urls: [],
    stock: 10,
    status: "active",
    visibility: "visible",
    active: true,
    track_inventory: true,
    inventory_policy: "deny",
    requires_shipping: true,
    product_type: "physical",
    weight: 0.5,
    shipping_profile_id: null,
    product_variants: [],
    ...overrides,
  };
}

function rate(overrides: Record<string, unknown>) {
  return {
    id: R_FLAT,
    name: "Standard",
    kind: "flat",
    amount: 3.95,
    min_value: null,
    max_value: null,
    free_over_amount: null,
    estimated_days: "3-5 days",
    pickup_location_id: null,
    active: true,
    position: 0,
    ...overrides,
  };
}

function shippingProfiles() {
  return [
    {
      id: "profile-general",
      store_id: STORE_ID,
      is_default: true,
      shipping_zones: [
        {
          id: "zone-gb",
          name: "United Kingdom",
          countries: ["GB"],
          postcode_patterns: [],
          position: 1,
          shipping_rates: [
            rate({ id: R_FREE, name: "Free over £100", kind: "free_over", amount: 0, free_over_amount: 100 }),
            rate({ id: R_FLAT }),
          ],
        },
        {
          id: "zone-local",
          name: "London",
          countries: ["GB"],
          postcode_patterns: ["SW1", "EC1"],
          position: 0,
          shipping_rates: [
            rate({ id: R_LOCAL, name: "London delivery", kind: "local_delivery", amount: 2 }),
            rate({ id: R_FLAT }),
          ],
        },
        {
          id: "zone-ie",
          name: "Ireland",
          countries: ["IE"],
          postcode_patterns: [],
          position: 2,
          shipping_rates: [rate({ id: R_IE, name: "Ireland", amount: 7.5 })],
        },
      ],
    },
  ];
}

function discountRow25(overrides: Record<string, unknown> = {}) {
  return {
    id: D_25,
    store_id: STORE_ID,
    code: "SAVE25",
    type: "percentage",
    value: 25,
    percentage: 25,
    amount: null,
    free_shipping: false,
    currency: "GBP",
    min_order_amount: null,
    max_uses: null,
    uses_count: 0,
    usage_limit: null,
    starts_at: null,
    expires_at: null,
    is_active: true,
    stripe_coupon_id: "coupon_save25",
    ...overrides,
  };
}

/* ------------------------------------------------------- in-memory fake DB */

type Db = Record<string, any[]>;

function makeClient(db: Db) {
  return {
    from(table: string) {
      const filters: ((row: any) => boolean)[] = [];
      let mode: "many" | "single" | "maybeSingle" = "many";
      const rows = () => db[table] || [];

      const result = () => {
        const found = rows().filter((row) => filters.every((fn) => fn(row)));
        if (mode === "single") return { data: found[0] ?? null, error: found[0] ? null : { message: `${table} not found` } };
        if (mode === "maybeSingle") return { data: found[0] ?? null, error: null };
        return { data: found, error: null };
      };

      const builder: any = {
        select: () => builder,
        eq: (col: string, value: unknown) => {
          filters.push((row) => row[col] === value);
          return builder;
        },
        in: (col: string, values: unknown[]) => {
          filters.push((row) => values.includes(row[col]));
          return builder;
        },
        single: () => {
          mode = "single";
          return builder;
        },
        maybeSingle: () => {
          mode = "maybeSingle";
          return builder;
        },
        insert: (row: unknown) => {
          (db.store_events ||= []).push(row as any);
          return builder;
        },
        then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject),
      };
      return builder;
    },
  };
}

/* ------------------------------------------------------------- module fakes */

const stripeCalls: { params: any; options: any }[] = [];
let stripeFailure: unknown = null;
let db: Db = {};

mock.module("../../lib/stripe.ts", {
  namedExports: {
    stripe: {
      checkout: {
        sessions: {
          create: async (params: any, options: any) => {
            if (stripeFailure) throw stripeFailure;
            stripeCalls.push({ params, options });
            return { url: "https://checkout.stripe.test/c/fake" };
          },
        },
      },
    },
  },
});

mock.module("../../lib/supabase/server.ts", {
  namedExports: {
    createAdminClient: () => makeClient(db),
    createServerSupabaseClient: async () => makeClient(db),
  },
});

mock.module("../../lib/headless/storeGate.ts", {
  namedExports: {
    assertStoreCanSell: async () => ({
      ok: true,
      store: { ...storeRow(), id: STORE_ID },
      state: "active",
      corsHeaders: { Vary: "Origin" },
    }),
    assertStorePublic: async () => ({ ok: true, store: { id: STORE_ID }, state: "active", corsHeaders: { Vary: "Origin" } }),
  },
});

const checkout = await import("../../app/api/headless/stores/[id]/checkout/route.ts");

/* ------------------------------------------------------------------ helpers */

function resetDb(overrides: Partial<Db> = {}) {
  db = {
    stores: [storeRow()],
    store_domains: [],
    products: [product()],
    discounts: [],
    shipping_profiles: shippingProfiles(),
    shipping_methods: [],
    store_events: [],
    ...overrides,
  };
}

async function post(body: unknown) {
  const request = new Request(`http://nyla-clothing.localhost/api/headless/stores/${STORE_ID}/checkout`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://nyla-clothing.localhost" },
    body: JSON.stringify(body),
  });
  const response = await checkout.POST(request as any, { params: Promise.resolve({ id: STORE_ID }) });
  return { status: response.status, body: await response.json() };
}

function item(productId: string, quantity = 1) {
  return { productId, quantity };
}

function selectedShipping(): number | undefined {
  const params = stripeCalls.at(-1)!.params;
  return params.shipping_options?.[0]?.shipping_rate_data?.fixed_amount?.amount;
}

beforeEach(() => {
  stripeCalls.length = 0;
  stripeFailure = null;
  resetDb();
});

/* -------------------------------------------------------------------- tests */

test("(a) a scheduled sale price is charged, not the base price", async () => {
  const now = Date.now();
  resetDb({
    products: [
      product({
        id: P_SALE,
        price: 40,
        sale_price: 25,
        sale_starts_at: new Date(now - 3600_000).toISOString(),
        sale_ends_at: new Date(now + 3600_000).toISOString(),
      }),
    ],
  });

  const res = await post({
    items: [item(P_SALE)],
    shipping_address: { country: "GB", postcode: "M1 1AA" },
    // Client-sent amounts must be ignored entirely.
    price: 0,
    shipping: 0,
    shipping_amount: 0,
  } as any);

  assert.equal(res.status, 200);
  assert.equal(stripeCalls.length, 1);
  const params = stripeCalls[0].params;
  assert.equal(params.line_items[0].price_data.unit_amount, 2500);
  assert.equal(selectedShipping(), 395);
  assert.equal(params.metadata.store_id, STORE_ID);
});

test("(b) an archived product gives 409 and no Stripe call", async () => {
  resetDb({ products: [product({ id: P_ARCHIVED, status: "archived", active: false })] });

  const res = await post({ items: [item(P_ARCHIVED)], shipping_address: { country: "GB" } });

  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "PRODUCT_UNAVAILABLE");
  assert.equal(stripeCalls.length, 0);
});

test("(c) a shipping_rate_id from another store gives 400 and no Stripe call", async () => {
  const res = await post({
    items: [item(P_TEE)],
    shipping_address: { country: "GB", postcode: "M1 1AA" },
    shipping_rate_id: OTHER_STORE_RATE,
  });

  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "SHIPPING_RATE_INVALID");
  assert.equal(stripeCalls.length, 0);
});

test("(d) a US address gives 409 NO_SHIPPING_ZONE", async () => {
  const res = await post({ items: [item(P_TEE)], shipping_address: { country: "US", postcode: "10001" } });

  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, "NO_SHIPPING_ZONE");
  assert.equal(stripeCalls.length, 0);
});

test("(e) a cart over the £100 free_over threshold with no rate chosen ships free", async () => {
  resetDb({ products: [product({ id: P_EXPENSIVE, price: 120 })] });

  const res = await post({ items: [item(P_EXPENSIVE)], shipping_address: { country: "GB", postcode: "M1 1AA" } });

  assert.equal(res.status, 200);
  assert.equal(selectedShipping(), 0);
  assert.equal(stripeCalls[0].params.metadata.shipping_rate_id, R_FREE);
});

test("(f) £120 less 25% = £90 gets no free rate; choosing it gives 400", async () => {
  resetDb({
    products: [product({ id: P_EXPENSIVE, price: 120 })],
    discounts: [discountRow25()],
  });

  const chosenFree = await post({
    items: [item(P_EXPENSIVE)],
    shipping_address: { country: "GB", postcode: "M1 1AA" },
    discount_code: "SAVE25",
    shipping_rate_id: R_FREE,
  });
  assert.equal(chosenFree.status, 400);
  assert.equal(chosenFree.body.error.code, "SHIPPING_RATE_INVALID");
  assert.equal(stripeCalls.length, 0);

  const auto = await post({
    items: [item(P_EXPENSIVE)],
    shipping_address: { country: "GB", postcode: "M1 1AA" },
    discount_code: "SAVE25",
  });
  assert.equal(auto.status, 200);
  assert.equal(selectedShipping(), 395);
  assert.deepEqual(stripeCalls[0].params.discounts, [{ coupon: "coupon_save25" }]);
});

test("(g) a store with only legacy shipping_methods still checks out at the same amount", async () => {
  resetDb({
    shipping_profiles: [],
    shipping_methods: [
      { id: "legacy-standard", store_id: STORE_ID, name: "Standard", rate: 3.95, estimated_days: "3-5 days", active: true, sort_order: 0 },
    ],
  });

  const res = await post({
    items: [item(P_TEE)],
    shipping_address: { country: "GB", postcode: "M1 1AA" },
    shipping_rate_id: "legacy-standard",
  });

  assert.equal(res.status, 200);
  assert.equal(selectedShipping(), 395);
  assert.deepEqual(stripeCalls[0].params.shipping_address_collection.allowed_countries, ["GB"]);
});

test("(h) allowed_countries equals the quoted country, and the IE rate is used", async () => {
  const gb = await post({ items: [item(P_TEE)], shipping_address: { country: "GB", postcode: "M1 1AA" } });
  assert.equal(gb.status, 200);
  assert.deepEqual(stripeCalls[0].params.shipping_address_collection.allowed_countries, ["GB"]);
  assert.equal(selectedShipping(), 395);

  stripeCalls.length = 0;
  const ie = await post({ items: [item(P_TEE)], shipping_address: { country: "IE", postcode: "D02 X285" } });
  assert.equal(ie.status, 200);
  assert.deepEqual(stripeCalls[0].params.shipping_address_collection.allowed_countries, ["IE"]);
  assert.equal(selectedShipping(), 750);
});

test("(i) a digital-only cart has no shipping_options and requires a billing address", async () => {
  resetDb({
    products: [product({ id: P_DIGITAL, product_type: "digital", requires_shipping: false })],
  });

  const res = await post({ items: [item(P_DIGITAL)] });

  assert.equal(res.status, 200);
  const params = stripeCalls[0].params;
  assert.equal(params.shipping_options, undefined);
  assert.equal(params.shipping_address_collection, undefined);
  assert.equal(params.billing_address_collection, "required");
});

test("(i2) a download in a mixed bag from a store that was a stall can only be bought for the UK", async () => {
  const upgraded = { ...storeRow(), lane: null, branding: { kind: "store" }, current_plan_name: "starter-store", stall_upgrade: { plan: "stall-pro" } };
  const bag = () => ({
    stores: [upgraded],
    stall_sales: [],
    products: [product(), product({ id: P_DIGITAL, item_type: "digital", digital_file_path: "s/p.pdf", requires_shipping: false })],
  });
  resetDb(bag());

  const res = await post({ items: [item(P_TEE), item(P_DIGITAL)], digital_waiver_accepted: true });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(stripeCalls[0].params.shipping_address_collection.allowed_countries, ["GB"]);

  stripeCalls.length = 0;
  resetDb(bag());
  const abroad = await post({ items: [item(P_TEE), item(P_DIGITAL)], digital_waiver_accepted: true, shipping_address: { country: "IE" } });
  assert.notEqual(abroad.status, 200);
  assert.equal(stripeCalls.length, 0);
});

/* ------------------------------------------------- payment-provider failures */

test("(j) a Stripe live-charge rejection returns a safe shopper message", async () => {
  stripeFailure = Object.assign(
    new Error(
      "Your account cannot currently make live charges. Check your account status at https://dashboard.stripe.com/account/onboarding"
    ),
    { type: "StripeInvalidRequestError", rawType: "invalid_request_error", statusCode: 400 }
  );

  const res = await post({ items: [item(P_TEE)], shipping_address: { country: "GB", postcode: "M1 1AA" } });

  assert.equal(res.status, 500);
  assert.deepEqual(res.body.error, {
    code: "PAYMENTS_UNAVAILABLE",
    message: "This store can't take payments right now.",
  });
  assert.doesNotMatch(JSON.stringify(res.body), /dashboard\.stripe\.com|cannot currently make live charges/);
});

test("(j2) a too-small total returns a clear shopper line, not Stripe's text", async () => {
  stripeFailure = Object.assign(
    new Error("The total amount due must add up to at least £0.30 GBP."),
    { type: "StripeInvalidRequestError", rawType: "invalid_request_error", code: "amount_too_small", statusCode: 400 }
  );

  const res = await post({ items: [item(P_TEE)], shipping_address: { country: "GB", postcode: "M1 1AA" } });

  assert.equal(res.status, 500);
  assert.deepEqual(res.body.error, { code: "TOTAL_TOO_LOW", message: "Order total must be at least £0.30." });
  assert.doesNotMatch(JSON.stringify(res.body), /add up to|dashboard\.stripe\.com/);
});

test("(k) an unexpected internal failure never leaks its message to the shopper", async () => {
  stripeFailure = new Error("connect ECONNREFUSED 10.0.0.5:5432 password=secret");

  const res = await post({ items: [item(P_TEE)], shipping_address: { country: "GB", postcode: "M1 1AA" } });

  assert.equal(res.status, 500);
  assert.deepEqual(res.body.error, {
    code: "CHECKOUT_FAILED",
    message: "We couldn't start checkout. Please try again.",
  });
  assert.doesNotMatch(JSON.stringify(res.body), /ECONNREFUSED|password|5432/);
});
