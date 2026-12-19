/**
 * Launching a vision form, through the real routes: only the form's own site goes live, for an
 * owner with a website and a store. Runs against an in-memory fake of the three tables.
 */
import { mock, test } from "node:test";
import assert from "node:assert/strict";

type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let userId: string | null = null;

function reset(form: Row, sites: Row[] = []) {
  userId = "admin";
  db = {
    profiles: [{ id: "admin", is_admin: true }, { id: "owner", is_admin: false }],
    vision_forms: [{ id: "form", user_id: "owner", store_id: null, subdomain: null, plan_name: null, status: "ready_for_review", ...form }],
    stores: [
      { id: "web", owner_id: "owner", subdomain: "lena-studio", current_plan_name: "Pro Site", public_status: "active", status: "draft" },
      { id: "shop", owner_id: "owner", subdomain: "lena-goods", current_plan_name: "Premium Store", public_status: "active", status: "draft" },
      { id: "foreign", owner_id: "someone", subdomain: "max-studio", current_plan_name: "Pro Site", public_status: "active", status: "draft" },
      ...sites,
    ],
  };
}

function fakeClient() {
  return {
    from(table: string) {
      const tests: ((r: Row) => boolean)[] = [];
      let patch: Row | null = null;
      const run = () => {
        const rows = db[table].filter((r) => tests.every((t) => t(r)));
        if (patch) rows.forEach((r) => Object.assign(r, patch));
        return rows.map((r) => ({ ...r }));
      };
      const q = {
        select: () => q,
        update: (values: Row) => { patch = values; return q; },
        eq: (c: string, v: unknown) => { tests.push((r) => r[c] === v); return q; },
        in: (c: string, v: unknown[]) => { tests.push((r) => v.includes(r[c])); return q; },
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: run(), error: null }).then(resolve),
      };
      return q;
    },
  };
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
    }),
    createAdminClient: fakeClient,
  },
});

const { POST: launchRoute } = await import("../app/api/admin/vision-forms/[id]/launch/route");
const { POST: repairRoute } = await import("../app/api/admin/sync-stores/route");

const launch = async (body: object = {}) => {
  const res = await launchRoute(
    new Request("http://localhost/test", { method: "POST", body: JSON.stringify(body) }) as never,
    { params: Promise.resolve({ id: "form" }) }
  );
  return { status: res.status, body: await res.json() };
};
const live = () => db.stores.filter((s) => s.status === "live").map((s) => s.id);
const formStatus = () => db.vision_forms[0].status;

async function refused(status: number, body: object = {}, message?: string) {
  const before = JSON.stringify(db);
  const res = await launch(body);
  assert.equal(res.status, status);
  if (message) assert.equal(res.body.error, message);
  assert.equal(JSON.stringify(db), before, "nothing is written");
}

test("two sites: only the form's own site goes live", async () => {
  for (const [plan_name, id] of [["Pro Site", "web"], ["Premium Store", "shop"]]) {
    reset({ plan_name });
    const res = await launch({ storeId: id });
    assert.equal(res.status, 200);
    assert.equal(res.body.store.id, id);
    assert.deepEqual(live(), [id]);
    assert.equal(formStatus(), "launched");
    assert.equal(db.vision_forms[0].store_id, id);
  }
});

test("two sites and a form that points to neither: the admin has to choose", async () => {
  reset({ plan_name: "Pro Site" });
  await refused(409);
});

test("two sites: a website form never puts the store live, however the request is made", async () => {
  const message = "This is a website plan, choose a website.";
  reset({ plan_name: "Pro Site" });
  await refused(409, { storeId: "shop" }, message);
  reset({ plan_name: "Pro Site", store_id: "shop" });
  await refused(409, {}, message);
  reset({ plan_name: "Pro Site", subdomain: "lena-goods" });
  await refused(409, {}, message);
  reset({ plan_name: "Premium Store", store_id: "web" });
  await refused(409, {}, "This is a store plan, choose a store.");
});

test("another owner's site and a site in the trash stay offline", async () => {
  reset({ plan_name: "Pro Site" });
  await refused(403, { storeId: "foreign" });
  reset({ plan_name: "Pro Site", store_id: "web" });
  db.stores[0].public_status = "trashed";
  await refused(409);
});

test("only an admin can launch", async () => {
  reset({ plan_name: "Pro Site", store_id: "web" });
  userId = "owner";
  await refused(403);
  userId = null;
  await refused(401);
});

test("an owner without a site: only the form is marked launched", async () => {
  reset({ user_id: "nobody" });
  const res = await launch();
  assert.deepEqual([res.status, res.body.store, formStatus(), live()], [200, null, "launched", []]);
});

test("the repair button puts each launched form's own site live and leaves the rest", async () => {
  reset({ plan_name: "Pro Site", store_id: "web", status: "launched" });
  assert.deepEqual(await (await repairRoute()).json(), { count: 1, unclear: 0 });
  assert.deepEqual(live(), ["web"]);

  reset({ plan_name: "Pro Site", store_id: "shop", status: "launched" });
  assert.deepEqual(await (await repairRoute()).json(), { count: 0, unclear: 1 });
  assert.deepEqual(live(), []);

  // An old form without an owner is found by its address, also when the dashes differ.
  reset({ user_id: null, subdomain: "lenastudio", status: "launched" });
  assert.deepEqual(await (await repairRoute()).json(), { count: 1, unclear: 0 });
  assert.deepEqual(live(), ["web"]);
});
