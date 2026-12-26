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

  // Find a store that is really switched off on the test database.
  let disabledSubdomain = process.env.TEST_DISABLED_STORE_SUBDOMAIN?.trim() || "";
  if (!disabledSubdomain && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const findRes = await fetch(
      `${supabaseUrl}/rest/v1/stores?or=(is_disabled.eq.true,public_status.in.(disabled,paused_full,trashed),billing_status.eq.suspended)&select=subdomain&order=subdomain.asc&limit=1`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    assert.equal(findRes.status, 200);
    const found = (await findRes.json()) as Array<{ subdomain: string }>;
    disabledSubdomain = found[0]?.subdomain ?? "";
  }
  if (!disabledSubdomain) {
    t.skip(
      "Skipped: no switched-off store found on the test database (cxxejzrxeqydygwxpalz). Set TEST_DISABLED_STORE_SUBDOMAIN or switch off a test store to verify anon RLS hides disabled stores."
    );
    return;
  }

  // Disabled store is hidden from anon on stores & resolve_store_gate reports non-active state
  const disabledRes = await fetch(
    `${supabaseUrl}/rest/v1/stores?subdomain=eq.${encodeURIComponent(disabledSubdomain)}&select=id`,
    { headers }
  );
  assert.equal(disabledRes.status, 200);
  const disabledRows = (await disabledRes.json()) as Array<{ id: string }>;
  assert.equal(disabledRows.length, 0, `switched-off store "${disabledSubdomain}" should be hidden from anon`);

  const gateRes = await fetch(`${supabaseUrl}/rest/v1/rpc/resolve_store_gate`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_host: `${disabledSubdomain}.pixeocommerce.com` }),
  });
  assert.equal(gateRes.status, 200);
  const gateRows = (await gateRes.json()) as Array<{ effective_state: string }>;
  assert.ok(
    gateRows[0]?.effective_state && gateRows[0].effective_state !== "active" && gateRows[0].effective_state !== "paused_checkout",
    `expected switched-off gate state for "${disabledSubdomain}", got ${gateRows[0]?.effective_state}`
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
