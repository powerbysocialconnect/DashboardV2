import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateStoreConfigFromVision } from "../lib/stores/generateStoreConfigFromVision";
import { VisionTargetError, requireBuildSite, resolveVisionTarget, visionPlanMismatch } from "../lib/stores/visionTarget";

// The website is older, the store is the newest site: the old rule always took the store.
const web = { id: "web", subdomain: "lena-studio", public_status: "active" };
const shop = { id: "shop", subdomain: "lena-goods", public_status: "active" };
const both = [shop, web];
const refuses = (status: number) => (e: unknown) => e instanceof VisionTargetError && e.status === status;

test("the site saved on the form wins, then the form's address", () => {
  assert.deepEqual(resolveVisionTarget({ store_id: "web", subdomain: "lena-goods" }, both), { kind: "site", site: web });
  assert.deepEqual(resolveVisionTarget({ store_id: null, subdomain: " Lena-Studio " }, both), { kind: "site", site: web });
});

test("two sites and no clue means an admin has to choose, never the newest", () => {
  for (const subdomain of [null, "", "something-else"]) {
    assert.deepEqual(resolveVisionTarget({ subdomain }, both), { kind: "choose" });
  }
  assert.throws(() => requireBuildSite({ subdomain: null }, both), refuses(409));
});

test("a one-site owner and an owner without a site work as before", () => {
  assert.deepEqual(resolveVisionTarget({ subdomain: "old-name" }, [shop]), { kind: "site", site: shop });
  assert.deepEqual(resolveVisionTarget({ subdomain: "new-name" }, []), { kind: "new" });
  assert.equal(requireBuildSite({ subdomain: "new-name" }, []), null);
});

test("a site that moved to another owner no longer counts", () => {
  assert.deepEqual(resolveVisionTarget({ store_id: "gone", subdomain: null }, [shop]), { kind: "site", site: shop });
  assert.deepEqual(resolveVisionTarget({ store_id: "gone", subdomain: null }, both), { kind: "choose" });
});

test("a site in the trash is never built on and never replaced by a new one", () => {
  const trashed = { ...web, public_status: "trashed" };
  assert.deepEqual(resolveVisionTarget({ subdomain: null }, [trashed, shop]), { kind: "site", site: shop });
  assert.deepEqual(resolveVisionTarget({ store_id: "web", subdomain: null }, [trashed, shop]), { kind: "trashed", site: trashed });
  assert.throws(() => requireBuildSite({ subdomain: null }, [trashed]), refuses(409));
  assert.throws(() => requireBuildSite({ subdomain: null }, [trashed, shop], "web"), refuses(409));
});

test("the admin's choice must be one of the owner's sites", () => {
  assert.equal(requireBuildSite({ store_id: "shop", subdomain: null }, both, "web"), web);
  assert.throws(() => requireBuildSite({ subdomain: null }, both, "someone-elses"), refuses(403));
  assert.throws(() => requireBuildSite({ subdomain: null }, [], "someone-elses"), refuses(403));
});

type Write = { table: string; method: string; fields: Record<string, unknown>; where: Record<string, unknown> };

function fakeDb(form: Record<string, unknown>, sites: object[] = both) {
  const writes: Write[] = [];
  const db = {
    from(table: string) {
      const call: Write = { table, method: "select", fields: {}, where: {} };
      const write = (method: string) => (fields: Record<string, unknown>) => {
        Object.assign(call, { method, fields });
        writes.push(call);
        return query;
      };
      const query: Record<string, unknown> = {
        select: () => query,
        single: () => query,
        maybeSingle: () => query,
        eq: (column: string, value: unknown) => { call.where[column] = value; return query; },
        update: write("update"),
        insert: write("insert"),
        then: (resolve: (r: { data: unknown; error: null }) => void) => {
          let data: unknown = null;
          if (table === "vision_forms" && call.method === "select") data = form;
          if (table === "stores" && call.method === "select") {
            assert.equal(call.where.owner_id, "owner", "only the form owner's sites are read");
            data = sites.map((s) => ({ ...s, access_mode: "public" }));
          }
          if (table === "store_theme_configs") data = { id: "config" };
          resolve({ data, error: null });
        },
      };
      return query;
    },
  };
  return { db: db as unknown as SupabaseClient, writes };
}

test("the build writes only to the chosen website and remembers it on the form", async () => {
  const { db, writes } = fakeDb({ id: "vision", user_id: "owner", brand_name: "Lena", subdomain: null });
  const result = await generateStoreConfigFromVision(db, "vision", "admin", "web");
  assert.equal(result.storeId, "web");
  const stores = writes.filter((w) => w.table === "stores");
  assert.deepEqual(stores.map((w) => [w.method, w.where]), [["update", { id: "web", owner_id: "owner" }]]);
  assert.equal(writes.find((w) => w.table === "vision_forms")?.fields.store_id, "web");
  assert.equal(JSON.stringify(writes).includes('"shop"'), false);
});

test("an unclear or foreign site stops the build before anything is written", async () => {
  for (const [choice, status] of [[null, 409], ["someone-elses", 403]] as const) {
    const { db, writes } = fakeDb({ id: "vision", user_id: "owner", brand_name: "Lena", subdomain: null });
    await assert.rejects(generateStoreConfigFromVision(db, "vision", "admin", choice), refuses(status));
    assert.deepEqual(writes, []);
  }
});

const website = { ...web, current_plan_name: "Pro Site" };
const store = { ...shop, current_plan_name: "Premium Store" };

test("a website plan is never built on a store, and a store plan never on a website", async () => {
  for (const [plan_name, storeId, message] of [
    ["Pro Site", "shop", "This is a website plan, choose a website."],
    ["Premium Store", "web", "This is a store plan, choose a store."],
  ]) {
    const { db, writes } = fakeDb({ id: "vision", user_id: "owner", brand_name: "Lena", subdomain: null, plan_name }, [store, website]);
    await assert.rejects(
      generateStoreConfigFromVision(db, "vision", "admin", storeId),
      (e: unknown) => refuses(409)(e) && (e as Error).message === message
    );
    assert.deepEqual(writes, []);
  }
});

test("a plan that matches the site builds, and a form without a known plan is not stopped", () => {
  const sites = [store, website];
  assert.equal(requireBuildSite({ subdomain: null, plan_name: "Pro Site" }, sites, "web"), website);
  assert.equal(requireBuildSite({ subdomain: null, plan_name: "Premium Store" }, sites, "shop"), store);
  assert.equal(requireBuildSite({ subdomain: null, plan_name: null }, sites, "web"), website);
  assert.equal(requireBuildSite({ subdomain: null, plan_name: "Pro Site" }, []), null);
});

test("an owner without a matching site is not told to choose one", () => {
  const trashed = { ...website, public_status: "trashed" };
  for (const sites of [[store], [store, trashed]]) {
    assert.equal(visionPlanMismatch({ plan_name: "Pro Site" }, store, sites), "This is a website plan, but this owner has no website.");
  }
});
