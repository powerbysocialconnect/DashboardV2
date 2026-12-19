import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateStoreConfigFromVision } from "../lib/stores/generateStoreConfigFromVision";
import { unsealGeneratedPassword } from "../lib/storefront/passwordSecret";
import { verifyStorefrontPassword } from "../lib/storefront/access";

type FixtureRow = Record<string, unknown>;

test("vision generation locks a newly created store and repairs a failed secret write on retry", async () => {
  const key = "fixture-service-role-key-with-no-live-access";
  process.env.SUPABASE_SERVICE_ROLE_KEY = key;
  let store: FixtureRow | null = null;
  let record: string | null = null;
  let failSecret = true;
  const createCalls: FixtureRow[] = [];
  const supabase = {
    from(table: string) {
      let method = "select";
      let payload: FixtureRow = {};
      const query = {
        select: () => query,
        eq: () => query,
        limit: () => query,
        order: () => query,
        update: (fields: FixtureRow) => { method = "update"; payload = fields; return query; },
        insert: (fields: FixtureRow) => { method = "insert"; payload = fields; return query; },
        upsert: (fields: FixtureRow) => { method = "upsert"; payload = fields; return query; },
        maybeSingle: () => query,
        single: () => query,
        then: (resolve: (result: { data: FixtureRow | FixtureRow[] | null; error: { message: string } | null }) => void) => {
          let data: FixtureRow | FixtureRow[] | null = null;
          let error: { message: string } | null = null;
          if (table === "vision_forms") data = { id: "vision", user_id: "owner", brand_name: "Fixture", subdomain: "fixture-shop" };
          if (table === "stores") {
            if (method === "insert") {
              createCalls.push(payload);
              store = { id: "store-id", ...payload };
            } else if (method === "update") {
              store = { ...store, ...payload };
            }
            // The lookup returns the owner's sites as a list, the insert returns one row.
            data = method === "select" ? (store ? [store] : []) : store;
          }
          if (table === "store_access_secrets") {
            if (method === "upsert") {
              if (failSecret) error = { message: "fixture failure" };
              else record = String(payload.password_hash);
            } else if (record) {
              data = { store_id: "store-id" };
            }
          }
          if (table === "store_theme_configs" && method === "insert") data = { id: "config" };
          resolve({ data, error });
        },
      };
      return query;
    },
  } as unknown as SupabaseClient;

  await assert.rejects(generateStoreConfigFromVision(supabase, "vision", "admin"), /store is locked/);
  assert.equal(createCalls.length, 1);
  assert.equal(createCalls[0].access_mode, "password");
  assert.equal(createCalls[0].storefront_password_version, 1);
  assert.equal(record, null);

  failSecret = false;
  const result = await generateStoreConfigFromVision(supabase, "vision", "admin");
  assert.equal(result.storeId, "store-id");
  assert.equal(createCalls.length, 1);
  assert.ok(record);
  const password = unsealGeneratedPassword(record, result.storeId, key);
  assert.ok(password);
  assert.equal(await verifyStorefrontPassword(record, password), true);
  assert.equal(JSON.stringify(result).includes(password), false);

  const savedRecord = record;
  await generateStoreConfigFromVision(supabase, "vision", "admin");
  assert.equal(record, savedRecord);
});
