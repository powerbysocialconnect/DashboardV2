/**
 * An owner with more than one site: the server picks and checks the active one.
 * The cookie jar, the session and Supabase are fakes; the routes are the real ones.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const OWNER = "bbbbbbbb-0000-4000-8000-000000000002";
const OTHER_OWNER = "cccccccc-0000-4000-8000-000000000003";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
const STORE = "11111111-1111-4111-8111-111111111111";
const WEBSITE = "22222222-2222-4222-8222-222222222222";
const FOREIGN = "33333333-3333-4333-8333-333333333333";

type Row = Record<string, any>;
let userId: string | null = OWNER;
let stores: Row[] = [];
let forms: Row[] = [];
let notes: Row[] = [];
let metadata: Record<string, Row> = {};
let failStores = false;
let metadataReads = 0;
const jar = new Map<string, string>();
const setOptions: Row[] = [];

/** Enough of the Supabase query builder for these routes. */
function query(table: string) {
  const source: Row[] =
    table === "stores" ? stores
    : table === "vision_forms" ? forms
    : table === "project_notes" ? notes
    : table === "profiles" ? [{ id: OWNER, is_admin: false }, { id: ADMIN, is_admin: true }]
    : [];
  let rows = [...source];
  const error = table === "stores" && failStores ? { message: "down" } : null;
  const q: any = {
    select: () => q,
    eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
    is: (c: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), q),
    neq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] !== v)), q),
    gte: () => q,
    or: (filter: string) => {
      const m = /^store_id\.eq\.([^,]+),and\(store_id\.is\.null,vision_form_id\.eq\.([^)]+)\)$/.exec(filter);
      assert.ok(m, `unexpected filter ${filter}`);
      rows = rows.filter((r) => r.store_id === m![1] || (r.store_id === null && r.vision_form_id === m![2]));
      return q;
    },
    order: (c: string, o?: { ascending?: boolean }) => {
      rows.sort((a, b) => String(a[c]).localeCompare(String(b[c])) * (o?.ascending === false ? -1 : 1));
      return q;
    },
    limit: (n: number) => ((rows = rows.slice(0, n)), q),
    maybeSingle: async () => ({ data: error ? null : rows[0] ?? null, error }),
    then: (ok: any, bad: any) => Promise.resolve({ data: error ? null : rows, error }).then(ok, bad),
  };
  return q;
}

const adminClient = {
  from: query,
  rpc: async () => ({ data: null, error: { message: "not here" } }),
  auth: {
    admin: {
      getUserById: async (id: string) => {
        metadataReads += 1;
        return { data: { user: { id, app_metadata: metadata[id] ?? {} } }, error: null };
      },
      updateUserById: async (id: string, patch: Row) => {
        metadata[id] = { ...metadata[id], ...patch.app_metadata };
        return { data: {}, error: null };
      },
    },
  },
};

mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
      set: (name: string, value: string, options: Row) => {
        jar.set(name, value);
        setOptions.push({ name, ...options });
      },
      delete: (name: string) => jar.delete(name),
    }),
  },
});
mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null }, error: null }) },
    }),
    createAdminClient: () => adminClient,
  },
});

const { GET, POST } = await import("../app/api/dashboard/active-store/route");
const messages = await import("../app/api/dashboard/messages/route");
const { resolveDashboardStoreId } = await import("@/lib/admin/editStoreServer");
const { requireMerchantStore } = await import("@/lib/domains/auth");
const { listDashboardSites, pickOwnerSite } = await import("@/lib/dashboard/ownerSites");
const { activeStoreFilter, getActiveStoreTarget, resetActiveStoreTarget } = await import("@/lib/dashboard/activeStore");
const { NextRequest } = await import("next/server");

const storeRow = {
  id: STORE, owner_id: OWNER, name: "Clay Shop", subdomain: "clay-shop", branding: {},
  current_plan_name: "starter-store", public_status: "active", created_at: "2026-01-01",
};
const websiteRow = {
  id: WEBSITE, owner_id: OWNER, name: "Ana Studio", subdomain: "ana-studio", branding: { kind: "site" },
  current_plan_name: "basic-site", public_status: "active", created_at: "2026-06-01",
};
const foreignRow = { ...storeRow, id: FOREIGN, owner_id: OTHER_OWNER, name: "Not Yours", subdomain: "not-yours" };

beforeEach(() => {
  userId = OWNER;
  stores = [storeRow, websiteRow, foreignRow];
  forms = [];
  notes = [];
  metadata = {};
  failStores = false;
  metadataReads = 0;
  jar.clear();
  setOptions.length = 0;
});

const active = async () => (await GET()).json();
const post = (storeId: unknown) =>
  POST(new NextRequest("http://localhost/api/dashboard/active-store", { method: "POST", body: JSON.stringify({ storeId }) }));

test("an owner with a store and a website sees both, and opens the newest until they choose", async () => {
  assert.deepEqual(await active(), {
    mode: "owner",
    role: "owner",
    storeId: WEBSITE,
    sites: [
      { id: WEBSITE, name: "Ana Studio", type: "Website", closed: false },
      { id: STORE, name: "Clay Shop", type: "Store", closed: false },
    ],
  });
});

test("switching moves the dashboard, the store-less APIs and the domain APIs to the chosen site", async () => {
  const res = await post(STORE);
  assert.equal(res.status, 200);
  assert.equal((await active()).storeId, STORE);
  assert.deepEqual(await resolveDashboardStoreId(OWNER, adminClient as any), { storeId: STORE, adminEdit: null });
  assert.equal((await requireMerchantStore()).store.id, STORE);

  const cookie = setOptions.find((c) => c.name === "pc_active_site")!;
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.sameSite, "lax");

  await post(WEBSITE);
  assert.equal((await active()).storeId, WEBSITE);
});

test("a new browser without the cookie opens the site used last", async () => {
  await post(STORE);
  jar.clear();
  assert.equal((await active()).storeId, STORE);
});

test("switching to another owner's site, or one that does not exist, is 403 and changes nothing", async () => {
  await post(STORE);
  for (const id of [FOREIGN, "44444444-4444-4444-8444-444444444444"]) {
    const res = await post(id);
    assert.equal(res.status, 403);
    assert.ok(!JSON.stringify(await res.json()).includes("Not Yours"));
  }
  assert.equal(jar.get("pc_active_site"), STORE);
  assert.equal((await active()).storeId, STORE);
});

test("a forged cookie falls back to the owner's own site everywhere", async () => {
  for (const forged of [FOREIGN, "junk", "x' or 1=1"]) {
    jar.set("pc_active_site", forged);
    const body = await active();
    assert.equal(body.storeId, WEBSITE);
    assert.ok(!JSON.stringify(body).includes(FOREIGN));
    assert.equal((await resolveDashboardStoreId(OWNER, adminClient as any)).storeId, WEBSITE);
  }
});

test("a last-used site that is no longer theirs is ignored", async () => {
  metadata[OWNER] = { pc_last_site_id: FOREIGN };
  assert.equal((await active()).storeId, WEBSITE);
});

test("signed out is 401, a bad id is 400, and a failed lookup is 503 instead of a guess", async () => {
  assert.equal((await post("nope")).status, 400);
  failStores = true;
  assert.equal((await GET()).status, 503);
  assert.equal((await post(STORE)).status, 503);
  assert.equal(jar.size, 0);
  await assert.rejects(resolveDashboardStoreId(OWNER, adminClient as any));
  failStores = false;
  userId = null;
  assert.equal((await GET()).status, 401);
  assert.equal((await post(STORE)).status, 401);
});

test("an owner with one site gets that site whatever the cookie says, with no extra lookup", async () => {
  stores = [storeRow, foreignRow];
  jar.set("pc_active_site", FOREIGN);
  const body = await active();
  assert.equal(body.storeId, STORE);
  assert.equal(body.sites.length, 1, "one site: the switcher stays hidden");
  assert.equal(metadataReads, 0);
  stores = [];
  assert.deepEqual(await active(), { mode: "owner" });
});

test("admin editing is unaffected: the client's store wins, has no site list, and cannot be switched", async () => {
  userId = ADMIN;
  stores = [storeRow, websiteRow, { ...foreignRow, owner_id: ADMIN }];
  jar.set("pc_admin_edit_store", STORE);
  jar.set("pc_active_site", FOREIGN);
  assert.deepEqual(await active(), { mode: "admin", storeId: STORE, storeName: "Clay Shop", subdomain: "clay-shop" });
  assert.equal((await post(FOREIGN)).status, 409);
  assert.equal(jar.get("pc_admin_edit_store"), STORE);
  jar.delete("pc_admin_edit_store");
  assert.equal((await active()).storeId, FOREIGN, "back on the admin's own site");
});

test("an owner cannot use the admin cookie to reach a site", async () => {
  jar.set("pc_admin_edit_store", FOREIGN);
  const body = await active();
  assert.equal(body.mode, "owner");
  assert.equal(body.storeId, WEBSITE);
});

test("Messages follow the active site and never show the other site's notes", async () => {
  forms = [{ id: "form-store", user_id: OWNER, subdomain: "clay-shop", created_at: "2026-01-01" }];
  notes = [
    { id: "n1", store_id: STORE, vision_form_id: "form-store", message: "store note", created_at: "1" },
    { id: "n2", store_id: WEBSITE, vision_form_id: null, message: "website note", created_at: "2" },
    { id: "n3", store_id: null, vision_form_id: "form-store", message: "before the store existed", created_at: "3" },
  ];
  const read = async (qs = "") => {
    const res = await messages.GET(new NextRequest(`http://localhost/api/dashboard/messages${qs}`));
    const body = await res.json();
    return { storeId: body.storeId, ids: body.notes.map((n: Row) => n.id) };
  };
  await post(WEBSITE);
  assert.deepEqual(await read(), { storeId: WEBSITE, ids: ["n2"] });
  await post(STORE);
  assert.deepEqual(await read(), { storeId: STORE, ids: ["n1", "n3"] });
  assert.deepEqual(await read(`?storeId=${WEBSITE}`), { storeId: WEBSITE, ids: ["n2"] });
  assert.deepEqual(await read(`?storeId=${FOREIGN}`), { storeId: null, ids: [] }, "another owner's id shows nothing");
});

test("a shared vision form does not mix two sites' notes", async () => {
  forms = [{ id: "form", user_id: OWNER, subdomain: null, created_at: "2026-01-01" }];
  notes = [{ id: "n1", store_id: STORE, vision_form_id: "form", message: "store note", created_at: "1" }];
  await post(WEBSITE);
  const body = await (await messages.GET(new NextRequest("http://localhost/api/dashboard/messages"))).json();
  assert.deepEqual(body.notes, []);
});

test("a closed site stays reachable to restore it, but is never opened by default", () => {
  const closed = { ...websiteRow, public_status: "trashed" };
  assert.equal(pickOwnerSite({ sites: [storeRow, closed] })?.id, STORE);
  assert.equal(pickOwnerSite({ sites: [storeRow, closed], lastUsedId: WEBSITE })?.id, STORE);
  assert.equal(pickOwnerSite({ sites: [storeRow, closed], cookieValue: WEBSITE })?.id, WEBSITE);
  assert.equal(pickOwnerSite({ sites: [closed] })?.id, WEBSITE);
  assert.deepEqual(listDashboardSites([closed, storeRow]).map((s) => [s.type, s.closed]), [["Store", false], ["Website", true]]);
});

test("the browser filters by the site the server answered with", async (t) => {
  t.mock.method(globalThis, "fetch", async () => GET());
  jar.set("pc_active_site", STORE);
  resetActiveStoreTarget();
  assert.deepEqual(await activeStoreFilter(OWNER), ["id", STORE]);
  const target = await getActiveStoreTarget();
  assert.equal(target.mode === "owner" && target.sites?.length, 2);
  resetActiveStoreTarget();
});

test("no dashboard screen picks a store by owner on its own", () => {
  for (const dir of ["app/dashboard", "components/dashboard", "components/theme-editor"]) {
    for (const f of readdirSync(dir, { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(f)) continue;
      assert.doesNotMatch(readFileSync(join(dir, f), "utf8"), /\.eq\(\s*["']owner_id["']/, `${dir}/${f}: use activeStoreFilter`);
    }
  }
});
