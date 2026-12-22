/**
 * A stall that took over a subdomain from another owner. The vision form still carries the old name and
 * belongs to the old owner, so it must never join the new owner's chat.
 * The session and Supabase are fakes; the routes are the real ones.
 */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

const NEW_OWNER = "bbbbbbbb-0000-4000-8000-000000000002";
const OLD_OWNER = "cccccccc-0000-4000-8000-000000000003";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
const NEW_STALL = "11111111-1111-4111-8111-111111111111";
const OLD_STORE = "22222222-2222-4222-8222-222222222222";
const OLD_FORM = "44444444-4444-4444-8444-444444444444";

type Row = Record<string, any>;
let userId = NEW_OWNER;
let db: Record<string, Row[]> = {};
const emails: Row[] = [];

/** Enough of the Supabase query builder for these routes. */
function query(table: string) {
  let rows = [...(db[table] ?? [])];
  let patch: Row | null = null;
  const run = () => {
    if (patch) for (const row of rows) Object.assign(row, patch);
    return { data: rows, error: null };
  };
  const q: any = {
    select: () => q,
    update: (values: Row) => ((patch = values), q),
    insert: (values: Row) => {
      const row = { id: `new-${db[table].length}`, created_at: new Date().toISOString(), ...values };
      db[table].push(row);
      rows = [row];
      return q;
    },
    eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
    is: (c: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), q),
    neq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] !== v)), q),
    gte: (c: string, v: string) => ((rows = rows.filter((r) => r[c] >= v)), q),
    or: (filter: string) => {
      const m = /^store_id\.eq\.([^,]+),and\(store_id\.is\.null,vision_form_id\.eq\.([^)]+)\)$/.exec(filter);
      assert.ok(m, `unexpected filter ${filter}`);
      rows = rows.filter((r) => r.store_id === m![1] || (!r.store_id && r.vision_form_id === m![2]));
      return q;
    },
    order: () => q,
    limit: (n: number) => ((rows = rows.slice(0, n)), q),
    maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
    single: async () => ({ data: run().data[0] ?? null, error: null }),
    then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
  };
  return q;
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: userId, email: "x@example.test" } }, error: null }) },
    }),
    createAdminClient: () => ({ from: query, rpc: async () => ({ data: null, error: { message: "not here" } }) }),
  },
});
mock.module("@/lib/dashboard/ownerSitesServer", {
  namedExports: {
    resolveOwnerSite: async (id: string) => {
      const sites = db.stores.filter((s) => s.owner_id === id);
      return { site: sites[0] ?? null, sites };
    },
  },
});
mock.module("@/lib/messages/notify", {
  namedExports: {
    sendMessageNotificationEmail: async () => {},
    sendReplyNotificationEmail: async (input: Row) => void emails.push(input),
  },
});

const merchant = await import("../app/api/dashboard/messages/route");
const admin = await import("../app/api/admin/messages/route");
const { NextRequest } = await import("next/server");

beforeEach(() => {
  userId = NEW_OWNER;
  emails.length = 0;
  db = {
    profiles: [
      { id: ADMIN, is_admin: true, email: "team@example.test", full_name: "Team" },
      { id: NEW_OWNER, is_admin: false, email: "new@example.test" },
      { id: OLD_OWNER, is_admin: false, email: "old@example.test" },
    ],
    stores: [
      { id: NEW_STALL, owner_id: NEW_OWNER, name: "New stall", subdomain: "famous", current_plan_name: "stall", public_status: "active" },
      { id: OLD_STORE, owner_id: OLD_OWNER, name: "Old store", subdomain: "famous-old", current_plan_name: "starter", public_status: "active" },
    ],
    vision_forms: [{ id: OLD_FORM, user_id: OLD_OWNER, subdomain: "famous", brand_name: "Old brand", created_at: "2025-01-01" }],
    project_notes: ["customer", "admin", "customer"].map((sender_role, i) => ({
      id: `old-${i}`, store_id: null, vision_form_id: OLD_FORM, sender_role, message: `old ${i}`, is_read: false, created_at: `2025-01-0${i + 1}`,
    })),
  };
});

const request = (path: string, method = "GET", body?: Row) =>
  new NextRequest(`http://localhost${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
const oldNotes = () => db.project_notes.filter((n) => n.id.startsWith("old-"));

test("the new owner reads and writes a chat of their own, without the old owner's messages", async () => {
  const empty = await merchant.GET(request(`/api/dashboard/messages?storeId=${NEW_STALL}`));
  assert.equal(empty.status, 200, "no 403");
  const body = await empty.json();
  assert.deepEqual([body.storeId, body.visionFormId, body.notes], [NEW_STALL, null, []]);
  assert.equal(body.usage.used, 0);

  const sent = await merchant.POST(request("/api/dashboard/messages", "POST", { storeId: NEW_STALL, message: "Hello" }));
  assert.equal(sent.status, 200);
  const { note } = await sent.json();
  assert.equal(note.store_id, NEW_STALL);
  assert.equal(note.vision_form_id, undefined, "not filed under the old owner's form");

  const after = await (await merchant.GET(request(`/api/dashboard/messages?storeId=${NEW_STALL}`))).json();
  assert.deepEqual(after.notes.map((n: Row) => n.message), ["Hello"]);
});

test("the new owner cannot mark the old owner's messages as read", async () => {
  assert.equal((await merchant.PATCH(request("/api/dashboard/messages", "PATCH", { storeId: NEW_STALL }))).status, 200);
  assert.ok(oldNotes().every((n) => !n.is_read));
  assert.equal((await merchant.PATCH(request("/api/dashboard/messages", "PATCH", { noteId: "old-1" }))).status, 403);
});

test("the old owner keeps their messages", async () => {
  userId = OLD_OWNER;
  const body = await (await merchant.GET(request(`/api/dashboard/messages?storeId=${OLD_STORE}`))).json();
  assert.deepEqual(body.notes.map((n: Row) => n.message), ["old 0", "old 1", "old 2"]);
});

test("a form of the same owner still belongs to the store", async () => {
  db.vision_forms[0].user_id = NEW_OWNER;
  const body = await (await merchant.GET(request(`/api/dashboard/messages?storeId=${NEW_STALL}`))).json();
  assert.equal(body.visionFormId, OLD_FORM);
  assert.equal(body.notes.length, 3);
});

test("the team inbox keeps the two owners apart and each reply reaches its writer", async () => {
  db.project_notes.push({ id: "n1", store_id: NEW_STALL, vision_form_id: null, sender_role: "customer", message: "Hi", is_read: false, created_at: "2026-12-01" });
  userId = ADMIN;
  const { threads } = await (await admin.GET(request("/api/admin/messages")))!.json();
  const byKey = Object.fromEntries(threads.map((t: Row) => [t.key, t]));
  assert.deepEqual(Object.keys(byKey).sort(), [`store:${NEW_STALL}`, `vf:${OLD_FORM}`]);
  assert.deepEqual([byKey[`store:${NEW_STALL}`].visionFormId, byKey[`store:${NEW_STALL}`].ownerEmail], [null, "new@example.test"]);
  assert.deepEqual([byKey[`vf:${OLD_FORM}`].storeId, byKey[`vf:${OLD_FORM}`].ownerEmail], [null, "old@example.test"]);

  const open = await (await admin.GET(request(`/api/admin/messages?storeId=${NEW_STALL}`)))!.json();
  assert.deepEqual(open.notes.map((n: Row) => n.id), ["n1"]);

  await admin.POST(request("/api/admin/messages", "POST", { storeId: NEW_STALL, message: "Hi new" }));
  await admin.POST(request("/api/admin/messages", "POST", { visionFormId: OLD_FORM, message: "Hi old" }));
  assert.deepEqual(emails.map((e) => e.to), ["new@example.test", "old@example.test"]);

  userId = NEW_OWNER;
  const mine = await (await merchant.GET(request(`/api/dashboard/messages?storeId=${NEW_STALL}`))).json();
  assert.deepEqual(mine.notes.map((n: Row) => n.message), ["Hi", "Hi new"]);
  userId = OLD_OWNER;
  const theirs = await (await merchant.GET(request(`/api/dashboard/messages?storeId=${OLD_STORE}`))).json();
  assert.equal(theirs.notes.at(-1).message, "Hi old");
});

test("a stale page that still sends the old form with the new stall is corrected", async () => {
  userId = ADMIN;
  const both = { storeId: NEW_STALL, visionFormId: OLD_FORM };
  const open = await (await admin.GET(request(`/api/admin/messages?storeId=${NEW_STALL}&visionFormId=${OLD_FORM}`)))!.json();
  assert.deepEqual([open.visionFormId, open.notes], [null, []]);
  await admin.PATCH(request("/api/admin/messages", "PATCH", both));
  assert.ok(oldNotes().every((n) => !n.is_read));
  const { note } = await (await admin.POST(request("/api/admin/messages", "POST", { ...both, message: "Hi" })))!.json();
  assert.equal(note.vision_form_id, undefined);
});
