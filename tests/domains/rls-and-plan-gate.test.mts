import test from "node:test";
import assert from "node:assert/strict";
import { PLANS, getPlan } from "../../lib/billing/plans.ts";

test("Section D plan gate: Launch disallows custom domains; Starter+ allows custom domains", () => {
  assert.equal(PLANS.launch.features.customDomain, false);
  assert.equal(getPlan("launch").features.customDomain, false);
  assert.equal(getPlan("launch-store").features.customDomain, false);

  assert.equal(PLANS.starter.features.customDomain, true);
  assert.equal(getPlan("starter").features.customDomain, true);
  assert.equal(getPlan("starter-store").features.customDomain, true);
  assert.equal(getPlan("premium").features.customDomain, true);
});

test("Section D live Supabase anon RLS checks (when NEXT_PUBLIC_SUPABASE_URL is configured)", async (t) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey || url.includes("dummy.supabase.co")) {
    t.skip("Live Supabase env vars not set in this shell");
    return;
  }

  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    "Content-Type": "application/json",
  };

  // 1. Anon CAN read categories, product_variants, shipping_methods, public_stores, and resolve_store_host
  for (const path of [
    "/rest/v1/categories?select=id,name&limit=1",
    "/rest/v1/product_variants?select=id,stock&limit=1",
    "/rest/v1/shipping_methods?select=id,name&limit=1",
    "/rest/v1/public_stores?select=id,subdomain&limit=1",
  ]) {
    const res = await fetch(`${url}${path}`, { headers });
    assert.equal(res.status, 200, `Expected 200 for anon ${path}, got ${res.status}`);
  }

  const rpcRes = await fetch(`${url}/rest/v1/rpc/resolve_store_host`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_host: "nyla-clothing.pixeocommerce.com" }),
  });
  assert.equal(rpcRes.status, 200);
  const rpcBody = await rpcRes.json();
  assert.equal(rpcBody[0]?.subdomain, "nyla-clothing");

  // 2. Anon CANNOT read private columns on stores
  const privRes = await fetch(
    `${url}/rest/v1/stores?select=pause_note_private,contact_email,stripe_account_id&limit=1`,
    { headers }
  );
  assert.ok(privRes.status === 401 || privRes.status === 403, `Expected 401/403 for private columns, got ${privRes.status}`);

  // 3. Anon CANNOT insert into store_domains
  const insertDomRes = await fetch(`${url}/rest/v1/store_domains`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      store_id: "871453d9-5df2-42a1-9805-0fd51a736e39",
      domain: "evil-anon-test.com",
    }),
  });
  assert.ok(insertDomRes.status === 401 || insertDomRes.status === 403, `Expected 401/403 for anon store_domains insert, got ${insertDomRes.status}`);
});
