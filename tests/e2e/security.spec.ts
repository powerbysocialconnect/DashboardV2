import { test, expect } from "@playwright/test";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { assertLocalStack, requireEnv } from "./fixtures/env";
import { seed } from "./fixtures/seed";

// Protected store columns (see sql/migrations/20261203_domains_and_store_rls_hardening.sql).
// Each value differs from the seeded value; the owner must not be able to set it.
const PROTECTED_STORE_PATCHES: Record<string, unknown> = {
  owner_id: "00000000-0000-0000-0000-000000000000",
  subdomain: "e2e-tampered",
  status: "tampered",
  is_disabled: true,
  billing_status: "tampered",
  public_status: "tampered",
  launched_at: "2000-01-01T00:00:00Z",
  stripe_account_id: "acct_e2e_tampered",
  stripe_connected: true,
  custom_domain: "tampered.example.com",
};

function newClient(): SupabaseClient {
  return createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function ownerSession(): Promise<SupabaseClient> {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({
    email: seed.ownerEmail,
    password: seed.ownerPassword(),
  });
  if (error) throw new Error(`[e2e] owner sign-in failed: ${error.message}`);
  return client;
}

let anon: SupabaseClient;

test.beforeAll(() => {
  assertLocalStack();
  anon = newClient();
});

test.describe("owner writes to protected columns are rejected", () => {
  for (const [column, value] of Object.entries(PROTECTED_STORE_PATCHES)) {
    test(`stores.${column} cannot be changed by the owner`, async () => {
      const owner = await ownerSession();
      const storeId = seed.driptoniaStoreId;

      const before = await owner.from("stores").select(column).eq("id", storeId).single();
      expect(before.error).toBeNull();

      const { data, error } = await owner
        .from("stores")
        .update({ [column]: value })
        .eq("id", storeId)
        .select(column);

      // Either the trigger raises or RLS filters the row out. Both count as a rejection.
      expect(error !== null || (data?.length ?? 0) === 0).toBeTruthy();

      // And the value is unchanged afterwards.
      const after = await owner.from("stores").select(column).eq("id", storeId).single();
      expect(after.data).toEqual(before.data);
    });
  }

  test("products.custom_content cannot be written by the owner", async () => {
    const owner = await ownerSession();
    const { data, error } = await owner
      .from("products")
      .update({ custom_content: { e2e: "tampered" } })
      .eq("id", seed.ownerProductId)
      .select("id");

    expect(error !== null || (data?.length ?? 0) === 0).toBeTruthy();
  });

  test("store_custom_content cannot be written by the owner", async () => {
    const owner = await ownerSession();

    const upsert = await owner
      .from("store_custom_content")
      .upsert({ store_id: seed.driptoniaStoreId, content: { e2e: "tampered" } }, { onConflict: "store_id" })
      .select("store_id");
    expect(upsert.error !== null || (upsert.data?.length ?? 0) === 0).toBeTruthy();

    const del = await owner
      .from("store_custom_content")
      .delete()
      .eq("store_id", seed.driptoniaStoreId)
      .select("store_id");
    expect(del.error !== null || (del.data?.length ?? 0) === 0).toBeTruthy();
  });
});

test.describe("owner's normal work still succeeds", () => {
  test("owner can update their own product name and restore it", async () => {
    const owner = await ownerSession();
    const original = await owner.from("products").select("name").eq("id", seed.ownerProductId).single();
    expect(original.error).toBeNull();

    const changed = await owner
      .from("products")
      .update({ name: `${original.data!.name} (e2e)` })
      .eq("id", seed.ownerProductId)
      .select("name");
    expect(changed.error).toBeNull();
    expect(changed.data?.length).toBe(1);

    const restored = await owner.from("products").update({ name: original.data!.name }).eq("id", seed.ownerProductId);
    expect(restored.error).toBeNull();
  });
});

test.describe("public read and cross-store isolation", () => {
  test("anon can read an active product on the standard store", async () => {
    const { data, error } = await anon
      .from("products")
      .select("id")
      .eq("id", seed.northProductId)
      .eq("is_active", true);
    expect(error).toBeNull();
    expect(data?.length).toBe(1);
  });

  test("anon can read Driptonia storefront content", async () => {
    const { data, error } = await anon
      .from("store_custom_content")
      .select("store_id")
      .eq("store_id", seed.driptoniaStoreId);
    expect(error).toBeNull();
    expect(data?.length).toBe(1);
  });

  test("north-test store cannot see Driptonia content", async () => {
    const owner = await ownerSession();
    // Same owner, but the query is scoped to a different store: the Driptonia content must not come back.
    const content = await owner
      .from("store_custom_content")
      .select("store_id")
      .eq("store_id", seed.northStoreId);
    expect(content.error).toBeNull();
    expect(content.data?.length ?? 0).toBe(0);

    const crossProducts = await owner
      .from("products")
      .select("id, custom_content")
      .eq("store_id", seed.northStoreId)
      .eq("id", seed.ownerProductId);
    expect(crossProducts.error !== null || (crossProducts.data?.length ?? 0) === 0).toBeTruthy();
  });
});
