/**
 * GET /api/admin/websites must explain a Vercel failure, not answer a bare 500.
 * The admin session, Supabase and the Vercel listing are replaced with fakes through
 * node:test module mocking.
 */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { VercelDomainError } from "../lib/vercel/domains";

const admin = { id: "admin-1" };

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: admin }, error: null }) },
    }),
    createAdminClient: () => ({
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: { is_admin: true }, error: null }) }),
        }),
      }),
    }),
  },
});

let listError: unknown = null;
mock.module("@/lib/vercel/hostedWebsites", {
  namedExports: {
    listTeamWebsites: async () => {
      if (listError) throw listError;
      return [];
    },
    bringHostedWebsiteOnline: async () => ({}),
    takeHostedWebsiteOffline: async () => ({}),
  },
});

const { GET } = await import("../app/api/admin/websites/route");

test("a Vercel refusal is answered with 502 and Vercel's own message", async () => {
  listError = new VercelDomainError("You do not have access to the specified team", 403, "forbidden");
  const res = await GET();
  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error, "You do not have access to the specified team");
  assert.equal(body.code, "forbidden");
});

test("the website list still returns 200 when Vercel answers", async () => {
  listError = null;
  const res = await GET();
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { websites: [] });
});
