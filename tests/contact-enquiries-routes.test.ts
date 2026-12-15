/**
 * Unread website contact enquiries: the count route and the mark-as-read route.
 * Owner, another signed-in user, a platform admin and a signed-out visitor are checked against an
 * in-memory fake of the three tables the routes read (stores, profiles, contact_messages).
 */
import { mock, test } from "node:test";
import assert from "node:assert/strict";

type Row = Record<string, unknown>;
type Db = { stores: Row[]; profiles: Row[]; contact_messages: Row[] };

let db: Db;
let currentUserId: string | null = null;

function freshDb(): Db {
  return {
    stores: [
      { id: "s1", owner_id: "owner" },
      { id: "s2", owner_id: "owner-2" },
    ],
    profiles: [
      { id: "owner", is_admin: false },
      { id: "other", is_admin: false },
      { id: "admin", is_admin: true },
    ],
    contact_messages: [
      { id: "m1", store_id: "s1", viewed: false },
      { id: "m2", store_id: "s1", viewed: false },
      { id: "m3", store_id: "s1", viewed: true },
      { id: "m4", store_id: "s2", viewed: false },
    ],
  };
}

/** Just enough of the Supabase query builder for the calls these routes make. */
function fakeAdminClient() {
  return {
    from(table: keyof Db) {
      const filters: [string, unknown][] = [];
      let patch: Row | null = null;
      const matching = () => db[table].filter((r) => filters.every(([c, v]) => r[c] === v));
      const run = () => {
        const rows = matching();
        if (patch) rows.forEach((r) => Object.assign(r, patch));
        return rows;
      };
      const q: any = {
        select: () => q,
        eq(column: string, value: unknown) {
          filters.push([column, value]);
          return q;
        },
        update(values: Row) {
          patch = values;
          return q;
        },
        maybeSingle: async () => ({ data: matching()[0] ?? null, error: null }),
        then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
          const rows = run();
          return Promise.resolve({ data: rows, error: null, count: rows.length }).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: {
        getUser: async () => ({
          data: { user: currentUserId ? { id: currentUserId } : null },
          error: currentUserId ? null : new Error("no session"),
        }),
      },
    }),
    createAdminClient: () => fakeAdminClient(),
  },
});

const countRoute = await import("../app/api/dashboard/stores/[id]/contact-messages/unread-count/route");
const readRoute = await import("../app/api/dashboard/stores/[id]/contact-messages/mark-read/route");

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const request = () => new Request("http://localhost/test");

function unreadIn(storeId: string) {
  return db.contact_messages.filter((m) => m.store_id === storeId && m.viewed === false).length;
}

test("the store owner sees the unread count for their store", async () => {
  db = freshDb();
  currentUserId = "owner";
  const res = await countRoute.GET(request(), params("s1"));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { count: 2 });
});

test("a platform admin who does not own the store sees the count too", async () => {
  db = freshDb();
  currentUserId = "admin";
  const res = await countRoute.GET(request(), params("s1"));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { count: 2 });
});

test("another signed-in user is refused the count", async () => {
  db = freshDb();
  currentUserId = "other";
  const res = await countRoute.GET(request(), params("s1"));
  assert.equal(res.status, 403);
  assert.equal((await res.json()).count, undefined);
});

test("a signed-out visitor gets 401 from the count route", async () => {
  db = freshDb();
  currentUserId = null;
  const res = await countRoute.GET(request(), params("s1"));
  assert.equal(res.status, 401);
});

test("an unknown store gets 404 from the count route", async () => {
  db = freshDb();
  currentUserId = "owner";
  const res = await countRoute.GET(request(), params("missing"));
  assert.equal(res.status, 404);
});

test("the owner marks unread enquiries read; only their store changes", async () => {
  db = freshDb();
  currentUserId = "owner";
  const res = await readRoute.POST(request(), params("s1"));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { updated: 2 });
  assert.equal(unreadIn("s1"), 0);
  assert.equal(unreadIn("s2"), 1, "another store's enquiries stay unread");

  const after = await countRoute.GET(request(), params("s1"));
  assert.deepEqual(await after.json(), { count: 0 });
});

test("marking read a second time changes nothing", async () => {
  db = freshDb();
  currentUserId = "owner";
  await readRoute.POST(request(), params("s1"));
  const again = await readRoute.POST(request(), params("s1"));
  assert.deepEqual(await again.json(), { updated: 0 });
});

test("another signed-in user cannot mark someone else's enquiries read", async () => {
  db = freshDb();
  currentUserId = "other";
  const res = await readRoute.POST(request(), params("s1"));
  assert.equal(res.status, 403);
  assert.equal(unreadIn("s1"), 2);
});

test("a platform admin can mark a store's enquiries read", async () => {
  db = freshDb();
  currentUserId = "admin";
  const res = await readRoute.POST(request(), params("s1"));
  assert.deepEqual(await res.json(), { updated: 2 });
  assert.equal(unreadIn("s1"), 0);
});
