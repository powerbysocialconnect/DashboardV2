import test from "node:test";
import assert from "node:assert/strict";
import {
  adminEditNeedsDbUpdate,
  decideActiveStore,
  decideAdminEditStart,
  describeAdminEdit,
  isAdminActingOnClientStore,
  isAdminEditOwnerOnlyPath,
  parseAdminEditCookie,
} from "@/lib/admin/editStore";
import { exitAdminEdit, startAdminEdit } from "@/lib/admin/editStoreRoutes";
import {
  customHostedRows,
  filterStoresByType,
  parseSiteTypeFilter,
  siteTypeForStore,
} from "@/lib/admin/sitesList";

const STORE_ID = "11111111-2222-4333-8444-555555555555";
const ADMIN_ID = "aaaaaaaa-0000-4000-8000-000000000001";
const OWNER_ID = "bbbbbbbb-0000-4000-8000-000000000002";

function makeAdmin(opts: { isAdmin: boolean | null; store?: { id: string; name: string; owner_id: string } | null }) {
  const calls = { storeLookups: 0, inserts: [] as Record<string, unknown>[] };
  const client = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: (_c: string, id: string) => ({
              maybeSingle: async () => ({
                data: opts.isAdmin === null ? null : { id, is_admin: opts.isAdmin },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "stores") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                calls.storeLookups += 1;
                return { data: opts.store ?? null, error: null };
              },
            }),
          }),
        };
      }
      if (table === "store_admin_actions") {
        return {
          insert: async (row: Record<string, unknown>) => {
            calls.inserts.push(row);
            return { error: null };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  return { client: client as any, calls };
}

const clientStore = { id: STORE_ID, name: "Axel Search", owner_id: OWNER_ID };

test("decideAdminEditStart: refuses signed-out, non-admin, bad id and missing store", () => {
  assert.deepEqual(decideAdminEditStart({ profile: null, storeId: STORE_ID, store: clientStore }), {
    ok: false,
    status: 401,
    error: "Please sign in again.",
  });
  const nonAdmin = decideAdminEditStart({ profile: { id: OWNER_ID, is_admin: false }, storeId: STORE_ID, store: clientStore });
  assert.equal(nonAdmin.ok, false);
  assert.equal(!nonAdmin.ok && nonAdmin.status, 403);
  const badId = decideAdminEditStart({ profile: { id: ADMIN_ID, is_admin: true }, storeId: "x' or 1=1", store: null });
  assert.equal(!badId.ok && badId.status, 400);
  const missing = decideAdminEditStart({ profile: { id: ADMIN_ID, is_admin: true }, storeId: STORE_ID, store: null });
  assert.equal(!missing.ok && missing.status, 404);
  assert.deepEqual(
    decideAdminEditStart({ profile: { id: ADMIN_ID, is_admin: true }, storeId: STORE_ID, store: clientStore }),
    { ok: true, storeId: STORE_ID }
  );
});

test("startAdminEdit: a non-admin is refused, gets no cookie, and the store is never looked up", async () => {
  const { client, calls } = makeAdmin({ isAdmin: false, store: clientStore });
  const out = await startAdminEdit({ userId: OWNER_ID, storeId: STORE_ID, admin: client });
  assert.equal(out.status, 403);
  assert.equal(out.setCookie, undefined);
  assert.equal(calls.storeLookups, 0);
  assert.equal(calls.inserts.length, 0);
});

test("startAdminEdit: signed out is 401 with no cookie", async () => {
  const { client } = makeAdmin({ isAdmin: null, store: clientStore });
  const out = await startAdminEdit({ userId: null, storeId: STORE_ID, admin: client });
  assert.equal(out.status, 401);
  assert.equal(out.setCookie, undefined);
});

test("startAdminEdit: an admin is allowed, gets the cookie, and History records it", async () => {
  const { client, calls } = makeAdmin({ isAdmin: true, store: clientStore });
  const out = await startAdminEdit({ userId: ADMIN_ID, storeId: STORE_ID, admin: client });
  assert.equal(out.status, 200);
  assert.equal(out.setCookie, STORE_ID);
  assert.equal(out.body.redirect, "/dashboard");
  assert.equal(calls.inserts.length, 1);
  assert.equal(calls.inserts[0].store_id, STORE_ID);
  assert.equal(calls.inserts[0].admin_user_id, ADMIN_ID);
  assert.equal(calls.inserts[0].action_type, "admin_edit_started");
});

test("startAdminEdit: invalid id is 400 and a missing store is 404", async () => {
  const bad = makeAdmin({ isAdmin: true, store: clientStore });
  const badOut = await startAdminEdit({ userId: ADMIN_ID, storeId: "not-a-uuid", admin: bad.client });
  assert.equal(badOut.status, 400);
  assert.equal(bad.calls.storeLookups, 0);

  const missing = makeAdmin({ isAdmin: true, store: null });
  const missingOut = await startAdminEdit({ userId: ADMIN_ID, storeId: STORE_ID, admin: missing.client });
  assert.equal(missingOut.status, 404);
  assert.equal(missingOut.setCookie, undefined);
});

test("exitAdminEdit: clears the cookie, logs for an admin, and returns to the store's admin page", async () => {
  const { client, calls } = makeAdmin({ isAdmin: true });
  const out = await exitAdminEdit({ userId: ADMIN_ID, cookieValue: STORE_ID, admin: client });
  assert.equal(out.status, 200);
  assert.equal(out.clearCookie, true);
  assert.equal(out.body.redirect, `/admin/stores/${STORE_ID}`);
  assert.equal(calls.inserts.length, 1);
  assert.equal(calls.inserts[0].action_type, "admin_edit_ended");
});

test("exitAdminEdit: with no or a broken cookie it still clears and goes to the list, without logging", async () => {
  const { client, calls } = makeAdmin({ isAdmin: true });
  const out = await exitAdminEdit({ userId: ADMIN_ID, cookieValue: "garbage", admin: client });
  assert.equal(out.clearCookie, true);
  assert.equal(out.body.redirect, "/admin/stores");
  assert.equal(calls.inserts.length, 0);
});

test("decideActiveStore: admin mode only for a current admin with a matching store", () => {
  const store = { id: STORE_ID };
  assert.deepEqual(decideActiveStore({ profile: null, cookieValue: undefined, store: null }), {
    mode: "owner",
    clearCookie: false,
  });
  assert.deepEqual(decideActiveStore({ profile: { id: OWNER_ID, is_admin: false }, cookieValue: STORE_ID, store }), {
    mode: "owner",
    clearCookie: true,
  });
  assert.deepEqual(decideActiveStore({ profile: { id: ADMIN_ID, is_admin: true }, cookieValue: "junk", store }), {
    mode: "owner",
    clearCookie: true,
  });
  assert.deepEqual(decideActiveStore({ profile: { id: ADMIN_ID, is_admin: true }, cookieValue: STORE_ID, store: null }), {
    mode: "owner",
    clearCookie: true,
  });
  assert.deepEqual(decideActiveStore({ profile: { id: ADMIN_ID, is_admin: true }, cookieValue: STORE_ID.toUpperCase(), store }), {
    mode: "admin",
    store,
  });
});

test("path helpers, cookie parsing and History labels", () => {
  assert.equal(parseAdminEditCookie(` ${STORE_ID} `), STORE_ID);
  assert.equal(parseAdminEditCookie(""), null);
  assert.equal(isAdminEditOwnerOnlyPath("/dashboard/billing"), true);
  assert.equal(isAdminEditOwnerOnlyPath("/dashboard/billing/plans"), true);
  assert.equal(isAdminEditOwnerOnlyPath("/dashboard/billingx"), false);
  assert.equal(adminEditNeedsDbUpdate("/dashboard/products/new"), true);
  assert.equal(adminEditNeedsDbUpdate("/dashboard/pages"), false);
  assert.equal(isAdminActingOnClientStore({ id: ADMIN_ID, is_admin: true }, { owner_id: OWNER_ID }), true);
  assert.equal(isAdminActingOnClientStore({ id: ADMIN_ID, is_admin: true }, { owner_id: ADMIN_ID }), false);
  assert.equal(describeAdminEdit("Pages", "Edited /about"), "Pages: Edited /about");
  assert.equal(describeAdminEdit("  ", null), "Store");
  assert.equal(describeAdminEdit("Pages", "<script>x"), "Pages: scriptx");
  assert.ok(describeAdminEdit("A", "x".repeat(500)).length <= 123);
});

test("sites list: type from plan, filter, and custom hosted rows", () => {
  assert.equal(parseSiteTypeFilter("custom"), "custom");
  assert.equal(parseSiteTypeFilter("nope"), "all");
  assert.equal(siteTypeForStore({ current_plan_name: null, branding_kind: "site" }), "website");
  assert.equal(siteTypeForStore({ current_plan_name: null, branding_kind: null }), "store");

  const rows = [
    { id: "a", current_plan_name: null, branding_kind: "site" },
    { id: "b", current_plan_name: null, branding_kind: null },
  ];
  assert.deepEqual(filterStoresByType(rows, "website").map((r) => r.id), ["a"]);
  assert.deepEqual(filterStoresByType(rows, "store").map((r) => r.id), ["b"]);
  assert.equal(filterStoresByType(rows, "all").length, 2);
  assert.equal(filterStoresByType(rows, "custom").length, 0);

  const hosted = customHostedRows([
    { projectId: "p2", projectName: "zeta", customDomains: [], vercelSubdomain: "zeta.vercel.app", updatedAt: 0, linkedStore: null },
    { projectId: "p1", projectName: "alpha", customDomains: [{ name: "alpha.com" }], isPaused: true, linkedStore: null },
    { projectId: "p3", projectName: "linked", linkedStore: { id: STORE_ID } },
  ]);
  assert.deepEqual(hosted.map((h) => h.projectId), ["p1", "p2"]);
  assert.equal(hosted[0].url, "https://alpha.com");
  assert.equal(hosted[0].isPaused, true);
  assert.equal(hosted[1].host, "zeta.vercel.app");
  assert.equal(hosted[1].updatedAt, new Date(0).toISOString());
  assert.deepEqual(customHostedRows(null), []);
});
