import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

const STALL_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "33333333-3333-4333-8333-333333333333";
const REQ_ID = "44444444-4444-4444-8444-444444444444";

const state = {
  actorId: OWNER_ID,
  actorEmail: "owner@example.com",
  isAdmin: false,
  rateLimitAllowed: true,
  sentEmails: [] as Array<{ to: string; subject: string }>,
};

function makeAdminMock() {
  return {
    async rpc(fn: string) {
      if (fn === "check_stall_rate_limit") return { data: state.rateLimitAllowed, error: null };
      return { data: true, error: null };
    },
    from(table: string) {
      const q: any = {
        select() {
          return q;
        },
        eq() {
          return q;
        },
        order() {
          return q;
        },
        limit() {
          if (table === "stall_custom_requests") {
            return Promise.resolve({
              data: [{ id: REQ_ID, store_id: STALL_ID, status: "new", summary: "Custom layout" }],
              error: null,
            });
          }
          return Promise.resolve({ data: [], error: null });
        },
        insert(row: Record<string, unknown>) {
          return {
            select() {
              return {
                async single() {
                  return { data: { id: REQ_ID, ...row }, error: null };
                },
              };
            },
          };
        },
        update(patch: Record<string, unknown>) {
          return {
            eq() {
              return {
                select() {
                  return {
                    async maybeSingle() {
                      return { data: { id: REQ_ID, ...patch }, error: null };
                    },
                  };
                },
              };
            },
          };
        },
        async maybeSingle() {
          if (table === "stores") {
            return {
              data: {
                id: STALL_ID,
                owner_id: OWNER_ID,
                name: "Botanical Stall",
                subdomain: "botanical",
                lane: "stall",
                branding: { kind: "stall" },
                current_plan_name: "stall-pro",
                public_status: "published",
              },
              error: null,
            };
          }
          if (table === "profiles") {
            return { data: { is_admin: state.isAdmin, email: state.actorEmail }, error: null };
          }
          return { data: null, error: null };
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
          data: { user: { id: state.actorId, email: state.actorEmail } },
          error: null,
        }),
      },
    }),
    createAdminClient: () => makeAdminMock(),
  },
});

mock.module("@/lib/email/resend", {
  namedExports: {
    sendResendEmail: async (p: { to: string; subject: string }) => {
      state.sentEmails.push({ to: p.to, subject: p.subject });
      return { id: "email-1" };
    },
  },
});

const { parseCustomStallRequestInput } = await import("../lib/stalls/customRequest");
const dashRoute = await import("../app/api/dashboard/stores/[id]/custom-stall-request/route");
const adminListRoute = await import("../app/api/admin/stalls/custom-requests/route");
const adminItemRoute = await import("../app/api/admin/stalls/custom-requests/[requestId]/route");

describe("Custom stall request endpoint & admin inbox", () => {
  it("validates payload fields and rejects non-https reference links", () => {
    const badUrl = parseCustomStallRequestInput(
      {
        summary: "I want a custom editorial layout for my ceramics stall.",
        budget_range: "£250-£500",
        reference_urls: ["javascript:alert(1)"],
      },
      "owner@example.com"
    );
    assert.equal(badUrl.ok, false);

    const ok = parseCustomStallRequestInput(
      {
        summary: "I want a custom editorial layout for my ceramics stall.",
        budget_range: "£250-£500",
        deadline: "End of January",
        reference_urls: ["https://example.com/lookbook"],
      },
      "owner@example.com"
    );
    assert.equal(ok.ok, true);
  });

  it("enforces rate limit (429), saves valid owner request (201), and emails the founder", async () => {
    state.actorId = OWNER_ID;
    state.actorEmail = "owner@example.com";
    state.isAdmin = false;
    state.sentEmails = [];

    state.rateLimitAllowed = false;
    const limited = await dashRoute.POST(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/custom-stall-request", {
        method: "POST",
        body: JSON.stringify({
          summary: "Custom stall layout with bespoke typography.",
          budget_range: "£500+",
        }),
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(limited.status, 429);
    assert.equal(state.sentEmails.length, 0);

    state.rateLimitAllowed = true;
    const created = await dashRoute.POST(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/custom-stall-request", {
        method: "POST",
        body: JSON.stringify({
          summary: "Custom stall layout with bespoke typography.",
          budget_range: "£500+",
          deadline: "Mid February",
          reference_urls: ["https://example.com/ref"],
        }),
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(created.status, 201);
    assert.equal(state.sentEmails.length, 1);
  });

  it("gates admin inbox GET and PATCH to admins only", async () => {
    state.actorId = OWNER_ID;
    state.isAdmin = false;
    const forbidden = await adminListRoute.GET(
      new NextRequest("http://localhost:3000/api/admin/stalls/custom-requests")
    );
    assert.equal(forbidden?.status, 403);

    state.actorId = ADMIN_ID;
    state.isAdmin = true;
    const okList = await adminListRoute.GET(
      new NextRequest("http://localhost:3000/api/admin/stalls/custom-requests")
    );
    assert.equal(okList?.status, 200);

    const okPatch = await adminItemRoute.PATCH(
      new NextRequest("http://localhost:3000/api/admin/stalls/custom-requests/x", {
        method: "PATCH",
        body: JSON.stringify({ status: "reviewing", admin_notes: "Reached out" }),
      }),
      { params: Promise.resolve({ requestId: REQ_ID }) }
    );
    assert.equal(okPatch.status, 200);
  });
});
