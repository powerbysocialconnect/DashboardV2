import test from "node:test";
import assert from "node:assert/strict";
import {
  canStoreAcceptCheckout,
  getEffectiveState,
  isStorePubliclyAccessible,
} from "../../lib/stores/storeState.ts";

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
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    t.skip("Live Supabase env vars not set in this shell");
    return;
  }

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

  // Disabled store (lafamousboutique) is hidden from anon on stores & resolve_store_gate reports disabled
  const disabledRes = await fetch(
    `${supabaseUrl}/rest/v1/stores?subdomain=eq.lafamousboutique&select=id`,
    { headers }
  );
  assert.equal(disabledRes.status, 200);
  const disabledRows = (await disabledRes.json()) as Array<{ id: string }>;
  assert.equal(disabledRows.length, 0, "disabled store should be hidden from anon");

  const gateRes = await fetch(`${supabaseUrl}/rest/v1/rpc/resolve_store_gate`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_host: "lafamousboutique.pixeocommerce.com" }),
  });
  assert.equal(gateRes.status, 200);
  const gateRows = (await gateRes.json()) as Array<{ effective_state: string }>;
  assert.equal(gateRows[0]?.effective_state, "disabled");
});
