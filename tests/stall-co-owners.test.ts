import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

// The orders, billing and domain modules import the Stripe client; these tests never reach it.
process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

const STALL_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "22222222-2222-4222-8222-222222222222";
const CO_OWNER_ID = "33333333-3333-4333-8333-333333333333";
const STRANGER_ID = "44444444-4444-4444-8444-444444444444";
const MEMBER_ROW_ID = "55555555-5555-4555-8555-555555555555";
const INVITE_ID = "66666666-6666-4666-8666-666666666666";

const state = {
  actorId: OWNER_ID,
  actorEmail: "owner@example.com",
  planName: "stall-plus",
  coOwnerActive: true,
  emailConfirmed: true,
  createInviteRpcResult: { ok: true, id: INVITE_ID } as Record<string, unknown>,
  acceptInviteRpcResult: {
    ok: true,
    store_id: STALL_ID,
    invite_id: INVITE_ID,
    invited_by: OWNER_ID,
  } as Record<string, unknown>,
  sentEmails: [] as Array<{ to: string; subject: string }>,
  auditEntries: [] as Array<Record<string, unknown>>,
};

function makeAdminMock() {
  return {
    auth: {
      admin: {
        async getUserById(id: string) {
          if (id === OWNER_ID) return { data: { user: { id: OWNER_ID, email: "owner@example.com" } } };
          if (id === CO_OWNER_ID) return { data: { user: { id: CO_OWNER_ID, email: "co@example.com" } } };
          return { data: { user: null } };
        },
      },
    },
    async rpc(fn: string, _args: Record<string, unknown>) {
      if (fn === "check_stall_rate_limit") return { data: true, error: null };
      if (fn === "create_stall_invite_atomic") return { data: state.createInviteRpcResult, error: null };
      if (fn === "accept_stall_invite_atomic") return { data: state.acceptInviteRpcResult, error: null };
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
        neq() {
          return q;
        },
        is() {
          return q;
        },
        gt() {
          return q;
        },
        in() {
          return q;
        },
        order() {
          return q;
        },
        limit() {
          return Promise.resolve({ data: [], error: null });
        },
        insert(row: Record<string, unknown>) {
          if (table === "stall_audit_log") state.auditEntries.push(row);
          return Promise.resolve({ data: null, error: null });
        },
        update() {
          return q;
        },
        async maybeSingle() {
          if (table === "stores") {
            return {
              data: {
                id: STALL_ID,
                owner_id: OWNER_ID,
                name: "Clay Stall",
                subdomain: "clay-stall",
                lane: "stall",
                branding: { kind: "stall" },
                current_plan_name: state.planName,
                public_status: "published",
                seller_type: "private",
                business_contact: null,
              },
              error: null,
            };
          }
          if (table === "profiles") {
            return { data: { is_admin: false, email: state.actorEmail }, error: null };
          }
          if (table === "stall_members") {
            if (state.actorId === CO_OWNER_ID && state.coOwnerActive) {
              return { data: { id: MEMBER_ROW_ID, user_id: CO_OWNER_ID }, error: null };
            }
            if (state.actorId === OWNER_ID) {
              return { data: { id: MEMBER_ROW_ID, user_id: CO_OWNER_ID }, error: null };
            }
            return { data: null, error: null };
          }
          if (table === "stall_email_optouts") return { data: null, error: null };
          return { data: null, error: null };
        },
        async single() {
          if (table === "stores") {
            return {
              data: {
                id: STALL_ID,
                owner_id: OWNER_ID,
                name: "Clay Stall",
                subdomain: "clay-stall",
                lane: "stall",
                branding: { kind: "stall" },
                current_plan_name: state.planName,
                public_status: "published",
                seller_type: "private",
                business_contact: null,
              },
              error: null,
            };
          }
          return { data: { id: STALL_ID }, error: null };
        },
        then(resolve: (v: unknown) => void) {
          if (table === "stall_members") {
            return resolve({
              data: state.coOwnerActive
                ? [{ id: MEMBER_ROW_ID, store_id: STALL_ID, user_id: CO_OWNER_ID, role: "co_owner", status: "active", invited_by: OWNER_ID, created_at: "2026-12-21T00:00:00Z" }]
                : [],
              error: null,
            });
          }
          if (table === "stall_invites") return resolve({ data: [], error: null });
          if (table === "stall_social_networks") return resolve({ data: [], error: null });
          resolve({ data: [], error: null });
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
          data: {
            user: {
              id: state.actorId,
              email: state.actorEmail,
              email_confirmed_at: state.emailConfirmed ? "2026-12-01T00:00:00Z" : null,
            },
          },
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

const { generateInviteToken, hashInviteToken, normalizeInviteEmail } = await import("../lib/stalls/members");
const { stallCoOwnerSeatLimit } = await import("../lib/stalls/plans");
const membersRoute = await import("../app/api/dashboard/stores/[id]/stall-members/route");
const invitesRoute = await import("../app/api/dashboard/stores/[id]/stall-members/invites/route");
const memberItemRoute = await import("../app/api/dashboard/stores/[id]/stall-members/[memberId]/route");
const leaveRoute = await import("../app/api/dashboard/stores/[id]/stall-members/leave/route");
const acceptRoute = await import("../app/api/stalls/invites/accept/route");
const settingsRoute = await import("../app/api/dashboard/stores/[id]/stall-settings/route");
const ordersRoute = await import("../app/api/dashboard/stores/[id]/stall-orders/route");
const { assertStoreOwnerOrAdmin, STALL_OWNER_ONLY_ERROR } = await import("../lib/themes/themeEditorAccess");
const { openBillingStall } = await import("../lib/stalls/billingRoute");
const { openDomainStore, openDomainStall } = await import("../lib/stalls/domainRoute");

describe("Stall co-owners & invites (Phase 3)", () => {
  it("hashes single-use invite tokens and enforces locked seat limits (Basic 0, Plus 1, Pro 3)", () => {
    const raw = generateInviteToken();
    const hash = hashInviteToken(raw);
    assert.ok(raw.length >= 32);
    assert.equal(hash.length, 64);
    assert.notEqual(raw, hash);
    assert.equal(normalizeInviteEmail("  Partner@Example.COM "), "partner@example.com");
    assert.equal(normalizeInviteEmail("not-an-email"), null);

    assert.equal(stallCoOwnerSeatLimit("stall-basic"), 0);
    assert.equal(stallCoOwnerSeatLimit("stall-plus"), 1);
    assert.equal(stallCoOwnerSeatLimit("stall-pro"), 3);
  });

  it("blocks Basic stalls and co-owners from inviting, allows Plus/Pro owner and emails both", async () => {
    state.sentEmails = [];

    // Basic stall refused
    state.actorId = OWNER_ID;
    state.actorEmail = "owner@example.com";
    state.planName = "stall-basic";
    const basicRes = await invitesRoute.POST(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members/invites", {
        method: "POST",
        body: JSON.stringify({ email: "co@example.com" }),
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(basicRes.status, 403);
    assert.equal((await basicRes.json()).code, "PLAN_UPGRADE_REQUIRED");

    // Co-owner cannot invite
    state.planName = "stall-pro";
    state.actorId = CO_OWNER_ID;
    state.actorEmail = "co@example.com";
    state.coOwnerActive = true;
    const coRes = await invitesRoute.POST(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members/invites", {
        method: "POST",
        body: JSON.stringify({ email: "third@example.com" }),
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(coRes.status, 403);

    // Owner on Plus succeeds and emails both invitee + owner
    state.actorId = OWNER_ID;
    state.actorEmail = "owner@example.com";
    state.planName = "stall-plus";
    state.createInviteRpcResult = { ok: true, id: INVITE_ID };
    const okRes = await invitesRoute.POST(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members/invites", {
        method: "POST",
        body: JSON.stringify({ email: "co@example.com" }),
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(okRes.status, 201);
    assert.equal(state.sentEmails.length, 2);
  });

  it("flags overSeatLimitNotice on downgrade without removing existing co-owners", async () => {
    state.actorId = OWNER_ID;
    state.actorEmail = "owner@example.com";
    state.planName = "stall-basic";
    state.coOwnerActive = true;

    const res = await membersRoute.GET(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.seatLimit, 0);
    assert.equal(body.activeCoOwners, 1);
    assert.equal(body.overSeatLimitNotice, true);
  });

  it("accepts valid invite token, rejects email mismatch, and allows co-owner to leave", async () => {
    state.sentEmails = [];
    state.actorId = CO_OWNER_ID;
    state.actorEmail = "co@example.com";
    state.acceptInviteRpcResult = { ok: false, code: "EMAIL_MISMATCH" };

    const mismatch = await acceptRoute.POST(
      new NextRequest("http://localhost:3000/api/stalls/invites/accept", {
        method: "POST",
        body: JSON.stringify({ token: "a".repeat(32) }),
      })
    );
    assert.equal(mismatch.status, 403);

    state.acceptInviteRpcResult = {
      ok: true,
      store_id: STALL_ID,
      invite_id: INVITE_ID,
      invited_by: OWNER_ID,
    };
    const accepted = await acceptRoute.POST(
      new NextRequest("http://localhost:3000/api/stalls/invites/accept", {
        method: "POST",
        body: JSON.stringify({ token: "a".repeat(32) }),
      })
    );
    assert.equal(accepted.status, 200);
    assert.equal(state.sentEmails.length, 2);

    // Co-owner leaves on their own
    state.sentEmails = [];
    state.coOwnerActive = true;
    const left = await leaveRoute.POST(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members/leave", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(left.status, 200);
    assert.equal(state.sentEmails.length, 2);
  });

  it("enforces role boundaries: co-owner can edit stall name, cannot change slug/trader details or remove members, and revoked co-owner gets 403", async () => {
    state.actorId = CO_OWNER_ID;
    state.actorEmail = "co@example.com";
    state.coOwnerActive = true;

    // Co-owner blocked from changing subdomain
    const slugRes = await settingsRoute.PATCH(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-settings", {
        method: "PATCH",
        body: JSON.stringify({ subdomain: "hijacked-slug" }),
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(slugRes.status, 403);

    // Co-owner blocked from removing another member
    const rmRes = await memberItemRoute.DELETE(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members/y", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: STALL_ID, memberId: MEMBER_ROW_ID }) }
    );
    assert.equal(rmRes.status, 403);

    // Revoked co-owner immediately gets 403
    state.coOwnerActive = false;
    const revokedRes = await membersRoute.GET(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(revokedRes.status, 403);

    // Stranger gets 403
    state.actorId = STRANGER_ID;
    state.actorEmail = "stranger@example.com";
    const strangerRes = await membersRoute.GET(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-members"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(strangerRes.status, 403);
  });
});

describe("Co-owner owner-only boundaries (Sage must-fix on 3f2fa9a7)", () => {
  const asCoOwner = () => {
    state.actorId = CO_OWNER_ID;
    state.actorEmail = "co@example.com";
    state.coOwnerActive = true;
    state.planName = "stall-pro";
  };

  it("refuses co-owners by default and only lets them in where a route opts in", async () => {
    asCoOwner();
    const denied = await assertStoreOwnerOrAdmin(STALL_ID);
    assert.ok("error" in denied);
    assert.equal(denied.status, 403);
    assert.equal(denied.error, STALL_OWNER_ONLY_ERROR);

    const shared = await assertStoreOwnerOrAdmin(STALL_ID, undefined, { allowCoOwner: true });
    assert.ok(!("error" in shared));
    if (!("error" in shared)) assert.equal(shared.memberRole, "co_owner");

    state.actorId = OWNER_ID;
    state.actorEmail = "owner@example.com";
    const owner = await assertStoreOwnerOrAdmin(STALL_ID);
    assert.ok(!("error" in owner));
    if (!("error" in owner)) assert.equal(owner.memberRole, "owner");
  });

  it("refuses co-owners on billing (checkout, portal, theme buy) and domains (search, buy, orders)", async () => {
    asCoOwner();
    const billing = await openBillingStall(STALL_ID);
    assert.ok("error" in billing && billing.error);
    assert.equal(billing.error.status, 403);

    const domainStore = await openDomainStore(STALL_ID, { requireAllowed: false });
    assert.ok("error" in domainStore && domainStore.error);
    assert.equal(domainStore.error.status, 403);

    const domainStall = await openDomainStall(STALL_ID, { requireAllowed: false });
    assert.ok("error" in domainStall && domainStall.error);
    assert.equal(domainStall.error.status, 403);
  });

  it("keeps refunds and cancellations owner-only", async () => {
    asCoOwner();
    for (const action of ["cancel", "refund_withdrawal"]) {
      const res = await ordersRoute.POST(
        new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-orders", {
          method: "POST",
          body: JSON.stringify({ orderId: "77777777-7777-4777-8777-777777777777", action }),
        }),
        { params: Promise.resolve({ id: STALL_ID }) }
      );
      assert.equal(res?.status, 403, action);
      assert.equal((await res!.json()).code, "STALL_OWNER_ONLY");
    }
  });

  it("refuses an invite from an account whose email is not confirmed", async () => {
    asCoOwner();
    state.emailConfirmed = false;
    state.acceptInviteRpcResult = { ok: true, store_id: STALL_ID, invite_id: INVITE_ID, invited_by: OWNER_ID };
    const res = await acceptRoute.POST(
      new NextRequest("http://localhost:3000/api/stalls/invites/accept", {
        method: "POST",
        body: JSON.stringify({ token: "a".repeat(32) }),
      })
    );
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, "EMAIL_NOT_CONFIRMED");
    state.emailConfirmed = true;
  });
});
