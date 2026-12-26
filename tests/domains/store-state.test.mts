import test from "node:test";
import assert from "node:assert/strict";
import {
  canStoreAcceptCheckout,
  getEffectiveState,
  isStorePubliclyAccessible,
} from "../../lib/stores/storeState.ts";
import { buildOrdersCsv, buildProductsCsv } from "../../lib/stores/exportCsv.ts";
import { renderStoreGateHtml } from "../../lib/storefront/renderStoreGateHtml.ts";

test("store effective state precedence: trashed > suspended_unpaid > disabled > paused_full > paused_checkout > active", () => {
  assert.equal(
    getEffectiveState({
      public_status: "trashed",
      billing_status: "suspended",
      is_disabled: true,
    }),
    "trashed"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_full",
      billing_status: "suspended",
      is_disabled: true,
    }),
    "suspended_unpaid"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_full",
      billing_status: "active",
      is_disabled: true,
    }),
    "disabled"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_full",
      billing_status: "active",
      is_disabled: false,
    }),
    "paused_full"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_checkout",
      billing_status: "active",
      is_disabled: false,
    }),
    "paused_checkout"
  );

  assert.equal(
    getEffectiveState({
      public_status: "active",
      billing_status: "active",
      is_disabled: false,
    }),
    "active"
  );
});

test("isStorePubliclyAccessible only allows active and paused_checkout", () => {
  assert.equal(isStorePubliclyAccessible("active"), true);
  assert.equal(isStorePubliclyAccessible("paused_checkout"), true);
  assert.equal(isStorePubliclyAccessible("paused_full"), false);
  assert.equal(isStorePubliclyAccessible("disabled"), false);
  assert.equal(isStorePubliclyAccessible("suspended_unpaid"), false);
  assert.equal(isStorePubliclyAccessible("trashed"), false);
});

test("canStoreAcceptCheckout blocks paused_checkout, disabled, trashed, and expired past_due grace", () => {
  assert.equal(
    canStoreAcceptCheckout({ public_status: "active", billing_status: "active", is_disabled: false }).allowed,
    true
  );

  const inGrace = new Date(Date.now() + 86_400_000).toISOString();
  assert.equal(
    canStoreAcceptCheckout({
      public_status: "active",
      billing_status: "past_due",
      grace_ends_at: inGrace,
      is_disabled: false,
    }).allowed,
    true
  );

  const expiredGrace = new Date(Date.now() - 86_400_000).toISOString();
  const expiredRes = canStoreAcceptCheckout({
    public_status: "active",
    billing_status: "past_due",
    grace_ends_at: expiredGrace,
    is_disabled: false,
  });
  assert.equal(expiredRes.allowed, false);
  assert.equal(expiredRes.state, "suspended_unpaid");

  assert.equal(
    canStoreAcceptCheckout({ public_status: "paused_checkout", billing_status: "active", is_disabled: false }).allowed,
    false
  );
  assert.equal(
    canStoreAcceptCheckout({ public_status: "active", billing_status: "suspended", is_disabled: false }).allowed,
    false
  );
  assert.equal(
    canStoreAcceptCheckout({ public_status: "active", billing_status: "grace", is_disabled: false }).allowed,
    true
  );
});

test("B8 live Supabase anon RLS enforces store_effective_state on public storefront tables", async (t) => {
  const TEST_SUPABASE_HOST = "cxxejzrxeqydygwxpalz.supabase.co";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    t.skip("Skipped: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not set (test-DB anon RLS check).");
    return;
  }

  let parsedHost: string;
  try {
    parsedHost = new URL(supabaseUrl).hostname.toLowerCase();
  } catch {
    assert.fail(`Refusing to run B8 anon RLS check: invalid NEXT_PUBLIC_SUPABASE_URL`);
  }
  assert.equal(
    parsedHost,
    TEST_SUPABASE_HOST,
    `Refusing to run B8 anon RLS check against non-test Supabase project (${parsedHost}). Only ${TEST_SUPABASE_HOST} is allowed.`
  );

  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    "Content-Type": "application/json",
  };

  // Active store (nyla-clothing) is visible to anon with products
  const nylaRes = await fetch(
    `${supabaseUrl}/rest/v1/stores?subdomain=eq.nyla-clothing&select=id,subdomain`,
    { headers }
  );
  assert.equal(nylaRes.status, 200);
  const nylaRows = (await nylaRes.json()) as Array<{ id: string; subdomain: string }>;
  assert.equal(nylaRows.length, 1);

  const nylaProductsRes = await fetch(
    `${supabaseUrl}/rest/v1/products?store_id=eq.${nylaRows[0].id}&select=id&limit=1`,
    { headers }
  );
  assert.equal(nylaProductsRes.status, 200);
  const nylaProducts = (await nylaProductsRes.json()) as Array<{ id: string }>;
  assert.ok(nylaProducts.length >= 1, "active store should expose products to anon");

  // Switched-off fixture store on the test DB (never skip when DB settings are loaded).
  const DISABLED_SUBDOMAIN = "rls-switched-off-test";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.ok(
    serviceKey,
    `SUPABASE_SERVICE_ROLE_KEY must be set when running B8 anon RLS check to confirm "${DISABLED_SUBDOMAIN}" and its active product exist.`
  );
  const serviceHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
  const fixtureStoreRes = await fetch(
    `${supabaseUrl}/rest/v1/stores?subdomain=eq.${DISABLED_SUBDOMAIN}&select=id,subdomain,is_disabled,public_status`,
    { headers: serviceHeaders }
  );
  assert.equal(fixtureStoreRes.status, 200);
  const fixtureStores = (await fixtureStoreRes.json()) as Array<{
    id: string;
    subdomain: string;
    is_disabled: boolean;
    public_status: string;
  }>;
  assert.equal(
    fixtureStores.length,
    1,
    `Missing fixture store "${DISABLED_SUBDOMAIN}" on the test database (${TEST_SUPABASE_HOST}). Seed it (or re-run preview:copy-live) so B8 anon RLS protects switched-off stores.`
  );
  const fixtureStore = fixtureStores[0];
  assert.equal(
    fixtureStore.is_disabled,
    true,
    `Fixture store "${DISABLED_SUBDOMAIN}" must have is_disabled = true on the test database.`
  );

  const fixtureProductsRes = await fetch(
    `${supabaseUrl}/rest/v1/products?store_id=eq.${fixtureStore.id}&status=eq.active&active=eq.true&select=id&limit=1`,
    { headers: serviceHeaders }
  );
  assert.equal(fixtureProductsRes.status, 200);
  const fixtureProducts = (await fixtureProductsRes.json()) as Array<{ id: string }>;
  assert.ok(
    fixtureProducts.length >= 1,
    `Fixture store "${DISABLED_SUBDOMAIN}" must have at least one active, visible product on the test database so the anon product check is meaningful.`
  );

  // Disabled store and its product are hidden from anon, and resolve_store_gate reports disabled.
  const disabledRes = await fetch(
    `${supabaseUrl}/rest/v1/stores?subdomain=eq.${DISABLED_SUBDOMAIN}&select=id`,
    { headers }
  );
  assert.equal(disabledRes.status, 200);
  const disabledRows = (await disabledRes.json()) as Array<{ id: string }>;
  assert.equal(disabledRows.length, 0, `switched-off store "${DISABLED_SUBDOMAIN}" should be hidden from anon`);

  const disabledProductsRes = await fetch(
    `${supabaseUrl}/rest/v1/products?store_id=eq.${fixtureStore.id}&select=id`,
    { headers }
  );
  assert.equal(disabledProductsRes.status, 200);
  const disabledProducts = (await disabledProductsRes.json()) as Array<{ id: string }>;
  assert.equal(
    disabledProducts.length,
    0,
    `products belonging to switched-off store "${DISABLED_SUBDOMAIN}" should be hidden from anon`
  );

  const gateRes = await fetch(`${supabaseUrl}/rest/v1/rpc/resolve_store_gate`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_host: `${DISABLED_SUBDOMAIN}.pixeocommerce.com` }),
  });
  assert.equal(gateRes.status, 200);
  const gateRows = (await gateRes.json()) as Array<{ effective_state: string }>;
  assert.equal(
    gateRows[0]?.effective_state,
    "disabled",
    `expected gate effective_state "disabled" for "${DISABLED_SUBDOMAIN}", got ${gateRows[0]?.effective_state}`
  );
});

test("B7/B8 export CSV builders format live products & orders columns and escape formula cells", () => {
  const productsCsv = buildProductsCsv(
    [
      {
        id: "prod_1",
        name: "=SUM(A1:A2)",
        description: 'Line "one", two',
        price: 19.99,
        stock: 5,
        active: true,
        created_at: "2026-12-03T00:00:00Z",
      },
    ],
    "GBP"
  );
  assert.match(productsCsv, /^id,name,description,price,currency,stock,active,created_at\r\n/);
  assert.match(productsCsv, /prod_1,'=SUM\(A1:A2\),"Line ""one"", two",19\.99,GBP,5,true/);

  const ordersCsv = buildOrdersCsv(
    [
      {
        id: "ord_1",
        total: 42.5,
        currency: "GBP",
        status: "paid",
        fulfillment_status: "unfulfilled",
        created_at: "2026-12-03T00:00:00Z",
        customers: { name: "Ada Lovelace", email: "ada@example.com" },
      },
    ],
    "GBP"
  );
  assert.match(ordersCsv, /^id,customer_email,customer_name,total,currency,status,fulfillment_status,created_at\r\n/);
  assert.match(ordersCsv, /ord_1,ada@example\.com,Ada Lovelace,42\.5,GBP,paid,unfulfilled/);
});

test("B2/B8 renderStoreGateHtml renders Iris gate page with noindex and HTML escaping", () => {
  const disabledHtml = renderStoreGateHtml({ state: "disabled" });
  assert.match(disabledHtml, /STORE UNAVAILABLE/);
  assert.match(disabledHtml, /This store is currently unavailable/);
  assert.match(disabledHtml, /noindex, nofollow/);

  const trashedHtml = renderStoreGateHtml({ state: "trashed" });
  assert.match(trashedHtml, /STORE CLOSED/);

  const pausedHtml = renderStoreGateHtml({
    state: "paused_full",
    publicNoticeCopy: '<script>alert(1)</script> Back Monday',
  });
  assert.match(pausedHtml, /BACK SOON/);
  assert.doesNotMatch(pausedHtml, /<script>alert\(1\)<\/script>/);
  assert.match(pausedHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt; Back Monday/);
});
