import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  isAdminEditViewOnlyPath,
  decideActiveStore,
  decideAdminEditStart,
  describeAdminEdit,
  isAdminActingOnClientStore,
  isAdminEditOwnerOnlyPath,
  isStoreOnScreen,
  parseAdminEditCookie,
} from "@/lib/admin/editStore";
import { activeStoreFilter, getActiveStoreTarget, resetActiveStoreTarget } from "@/lib/dashboard/activeStore";
import { savedResponseLogger } from "@/lib/admin/editStoreServer";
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
  assert.equal(isAdminEditViewOnlyPath("/dashboard/orders/abc"), true);
  assert.equal(isAdminEditViewOnlyPath("/dashboard/products/new"), false);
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

function makeHistoryClient() {
  const inserts: Record<string, unknown>[] = [];
  const recent: any = {};
  for (const m of ["select", "eq", "gte"]) recent[m] = () => recent;
  recent.limit = async () => ({ data: [], error: null });
  recent.insert = async (row: Record<string, unknown>) => {
    inserts.push(row);
    return { error: null };
  };
  return { inserts, client: { from: () => recent } as any };
}

test("logSaved: only a successful admin save on someone else's store writes a History line", async () => {
  const logAs = { area: "Menus", detail: "Added a menu link" };
  const run = async (userId: string, status: number, withLog = true) => {
    const { client, inserts } = makeHistoryClient();
    const logSaved = savedResponseLogger({ userId, store: clientStore, logAs: withLog ? logAs : undefined, admin: client });
    const response = new Response("{}", { status });
    assert.equal(await logSaved(response), response, "the response is passed through unchanged");
    return inserts;
  };
  for (const status of [400, 403, 404, 409, 500]) {
    assert.equal((await run(ADMIN_ID, status)).length, 0, `status ${status} must not be logged`);
  }
  const saved = await run(ADMIN_ID, 201);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].store_id, STORE_ID);
  assert.deepEqual(saved[0].action_details, { what: "Menus: Added a menu link", area: "Menus" });
  assert.equal((await run(OWNER_ID, 200)).length, 0, "owners are never logged");
  assert.equal((await run(ADMIN_ID, 200, false)).length, 0, "reads are never logged");
});

test("every route handler that names a History line also returns through logSaved", () => {
  const files = (readdirSync("app/api", { recursive: true }) as string[]).filter((f) => f.endsWith("route.ts"));
  let checked = 0;
  for (const f of files) {
    const source = readFileSync(join("app/api", f), "utf8");
    const chunks = source.split(/(?=export async function )/);
    // A shared helper above the handlers (such as openStall) can make the logging access check;
    // then every write handler in that file must return through logSaved.
    const helperLogs = chunks.some(
      (c) => !c.startsWith("export async function ") && /assertStoreOwnerOrAdmin\(\s*\w+,(?!\s*undefined\b)/.test(c)
    );
    for (const handler of chunks) {
      if (!handler.startsWith("export async function ")) continue;
      const writes = /^export async function (POST|PUT|PATCH|DELETE)\b/.test(handler);
      // A read that only passes options (`storeId, undefined, { allowCoOwner: true }`) names no History line.
      if (!/assertStoreOwnerOrAdmin\(\s*\w+,(?!\s*undefined\b)/.test(handler) && !(helperLogs && writes)) continue;
      checked += 1;
      assert.ok(handler.includes("return access.logSaved("), `${f} logs a save but never calls logSaved`);
    }
  }
  assert.ok(checked >= 12, `expected the known save handlers, found ${checked}`);
});

test("isStoreOnScreen: only the same store id passes; a missing or different id is refused", () => {
  assert.equal(isStoreOnScreen(STORE_ID, STORE_ID), true);
  assert.equal(isStoreOnScreen(STORE_ID.toUpperCase(), STORE_ID), true);
  for (const wrong of [undefined, null, "", "junk", 5, ADMIN_ID]) assert.equal(isStoreOnScreen(wrong, STORE_ID), false);
});

test("the theme and address APIs check the store on screen before they write, and the screens send it", () => {
  for (const name of ["theme", "subdomain"]) {
    const source = readFileSync(`app/api/dashboard/store/${name}/route.ts`, "utf8");
    const put = source.slice(source.indexOf("export async function PUT"));
    const check = put.indexOf("isStoreOnScreen(");
    const write = put.search(/\.(upsert|update)\(/);
    assert.ok(check > 0 && write > check, `${name}: the check must come before the write`);
    assert.match(put, /STORE_CHANGED_ERROR \}, \{ status: 409 \}/);
  }
  assert.match(readFileSync("app/dashboard/theme/page.tsx", "utf8"), /JSON\.stringify\(\{ themeCode, storeId: store\.id \}\)/);
  assert.match(readFileSync("app/dashboard/domain/page.tsx", "utf8"), /subdomain: subdomainValue, storeId: store\.id/);
});

test("getActiveStoreTarget: only a signed-out answer means owner; failures throw and are asked again", async (t) => {
  const admin = { mode: "admin", storeId: STORE_ID, storeName: "Axel", subdomain: "axel" };
  let next: () => Promise<Response> = async () => new Response("{}", { status: 500 });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    return next();
  });
  resetActiveStoreTarget();

  await assert.rejects(getActiveStoreTarget());
  await assert.rejects(activeStoreFilter(ADMIN_ID), "a failed check must never fall back to the admin's own store");
  next = async () => {
    throw new TypeError("offline");
  };
  await assert.rejects(getActiveStoreTarget());
  next = async () => Response.json({});
  await assert.rejects(getActiveStoreTarget(), "an answer without a mode is not trusted");

  next = async () => Response.json({ mode: "owner" }, { status: 401 });
  assert.deepEqual(await getActiveStoreTarget(), { mode: "owner" });

  next = async () => Response.json(admin);
  assert.deepEqual(await activeStoreFilter(ADMIN_ID), ["id", STORE_ID]);
  const before = calls;
  assert.deepEqual(await getActiveStoreTarget(), admin);
  assert.equal(calls, before, "a good answer is kept");

  resetActiveStoreTarget();
  next = async () => Response.json({ mode: "owner" });
  assert.deepEqual(await activeStoreFilter(OWNER_ID), ["owner_id", OWNER_ID]);
  resetActiveStoreTarget();
});
