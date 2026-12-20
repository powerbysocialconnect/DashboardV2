import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type Stripe from "stripe";
import {
  computeAccessUntil,
  daysLeftOnSetupRequest,
  decideStallAdminEditAccess,
  doesSetupRequestAllowStyling,
  formatStallHistoryLine,
  hasReachedSetupItemCap,
  isFounderForStallOverride,
  STALL_SETUP_METADATA_TYPE,
  STALL_SETUP_NOT_BOOKED_ERROR,
} from "../lib/stalls/setupService";
import {
  handleStallSetupServiceCheckout,
  hasActiveStallSetupAccess,
  revokeStallSetupServiceByPaymentIntent,
} from "../lib/stalls/setupServiceServer";
import { isAdminEditStallOwnerOnlyPath, isAdminEditViewOnlyPath } from "../lib/admin/editStore";

const NOW = new Date("2026-12-20T12:00:00.000Z");
const FUTURE = new Date("2027-01-03T12:00:00.000Z").toISOString();
const PAST = new Date("2026-12-19T12:00:00.000Z").toISOString();

describe("Paid Stall Setup Service — access decisions", () => {
  it("refuses admin when stall has no setup request", () => {
    const res = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "admin-1",
      requests: [],
      now: NOW,
    });
    assert.deepEqual(res, {
      allowed: false,
      status: 403,
      error: STALL_SETUP_NOT_BOOKED_ERROR,
      code: "STALL_SETUP_REQUIRED",
    });
  });

  it("refuses admin when setup request is expired", () => {
    const res = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "admin-1",
      requests: [{ id: "r1", status: "in_progress", access_until: PAST, is_founder_override: false }],
      now: NOW,
    });
    assert.equal(res.allowed, false);
    if (!res.allowed) {
      assert.equal(res.status, 403);
      assert.equal(res.error, STALL_SETUP_NOT_BOOKED_ERROR);
    }
  });

  it("refuses admin when setup request is closed by owner", () => {
    const res = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "admin-1",
      requests: [{ id: "r1", status: "closed", access_until: FUTURE, is_founder_override: false }],
      now: NOW,
    });
    assert.equal(res.allowed, false);
    if (!res.allowed) assert.equal(res.status, 403);
  });

  it("refuses admin when setup request is marked done", () => {
    const res = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "admin-1",
      requests: [{ id: "r1", status: "done", access_until: FUTURE, is_founder_override: false }],
      now: NOW,
    });
    assert.equal(res.allowed, false);
    if (!res.allowed) assert.equal(res.status, 403);
  });

  it("allows admin when paid or in_progress request has access_until in the future", () => {
    for (const status of ["paid", "in_progress"] as const) {
      const res = decideStallAdminEditAccess({
        isStall: true,
        isOwner: false,
        isAdmin: true,
        actorUserId: "admin-1",
        requests: [{ id: "r1", status, access_until: FUTURE, is_founder_override: false }],
        now: NOW,
      });
      assert.equal(res.allowed, true);
      if (res.allowed) {
        assert.equal(res.reason, "active_request");
        assert.equal(res.request?.id, "r1");
      }
    }
  });

  it("allows stall owner even without a setup request", () => {
    const res = decideStallAdminEditAccess({
      isStall: true,
      isOwner: true,
      isAdmin: false,
      requests: [],
      now: NOW,
    });
    assert.deepEqual(res, { allowed: true, reason: "owner" });
  });

  it("enforces founder override: rejects non-founder, requires reason, allows founder with reason", () => {
    const nonFounder = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "admin-1",
      isFounder: false,
      requests: [],
      now: NOW,
      founderOverride: { requested: true, isFounder: false, reason: "Urgent moderation fix" },
    });
    assert.equal(nonFounder.allowed, false);
    if (!nonFounder.allowed) assert.equal(nonFounder.status, 403);

    const noReason = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "founder-1",
      isFounder: true,
      requests: [],
      now: NOW,
      founderOverride: { requested: true, isFounder: true, reason: "  hi " },
    });
    assert.equal(noReason.allowed, false);
    if (!noReason.allowed) assert.equal(noReason.status, 400);

    const allowed = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "founder-1",
      isFounder: true,
      requests: [],
      now: NOW,
      founderOverride: { requested: true, isFounder: true, reason: "Support: fix broken photo" },
    });
    assert.deepEqual(allowed, { allowed: true, reason: "founder_override_start" });
  });

  it("restricts active founder-override rows to the exact founder who created them", async () => {
    const overrideRow = {
      id: "ov-1",
      status: "in_progress" as const,
      access_until: FUTURE,
      is_founder_override: true,
      override_by: "founder-1",
    };

    // Non-founder admin cannot ride on a founder's 24h override window.
    const otherAdmin = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "admin-2",
      isFounder: false,
      requests: [overrideRow],
      now: NOW,
    });
    assert.equal(otherAdmin.allowed, false);

    // Another founder also cannot ride on founder-1's override row.
    const otherFounder = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "founder-2",
      isFounder: true,
      requests: [overrideRow],
      now: NOW,
    });
    assert.equal(otherFounder.allowed, false);

    // The founder who created the override row IS allowed.
    const sameFounder = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: true,
      actorUserId: "founder-1",
      isFounder: true,
      requests: [overrideRow],
      now: NOW,
    });
    assert.equal(sameFounder.allowed, true);
    if (sameFounder.allowed) assert.equal(sameFounder.reason, "founder_override");

    // Server helper hasActiveStallSetupAccess also enforces override_by === actor.id && isFounder.
    const prevIds = process.env.STALL_FOUNDER_USER_IDS;
    process.env.STALL_FOUNDER_USER_IDS = "founder-1,founder-2";
    try {
      const mockAdmin = {
        from() {
          return {
            select() {
              return this;
            },
            eq() {
              return this;
            },
            in() {
              return this;
            },
            gt() {
              return this;
            },
            order() {
              return this;
            },
            async limit() {
              return { data: [overrideRow], error: null };
            },
          };
        },
      } as any;

      const deniedNoActor = await hasActiveStallSetupAccess(mockAdmin, "store-1", undefined, NOW);
      assert.equal(deniedNoActor.active, false);

      const deniedOtherAdmin = await hasActiveStallSetupAccess(
        mockAdmin,
        "store-1",
        { id: "admin-2", is_admin: true },
        NOW
      );
      assert.equal(deniedOtherAdmin.active, false);

      const deniedOtherFounder = await hasActiveStallSetupAccess(
        mockAdmin,
        "store-1",
        { id: "founder-2", is_admin: true },
        NOW
      );
      assert.equal(deniedOtherFounder.active, false);

      const allowedCreator = await hasActiveStallSetupAccess(
        mockAdmin,
        "store-1",
        { id: "founder-1", is_admin: true },
        NOW
      );
      assert.equal(allowedCreator.active, true);
    } finally {
      if (prevIds === undefined) delete process.env.STALL_FOUNDER_USER_IDS;
      else process.env.STALL_FOUNDER_USER_IDS = prevIds;
    }
  });

  it("isFounderForStallOverride fails closed when env is unset and matches configured founder", () => {
    assert.equal(isFounderForStallOverride({ id: "u1", email: "founder@pixeo.com", is_admin: true }, {}), false);
    assert.equal(
      isFounderForStallOverride(
        { id: "u1", email: "founder@pixeo.com", is_admin: false },
        { emails: "founder@pixeo.com" }
      ),
      false
    );
    assert.equal(
      isFounderForStallOverride(
        { id: "u1", email: "FOUNDER@pixeo.com", is_admin: true },
        { emails: "founder@pixeo.com" }
      ),
      true
    );
    assert.equal(
      isFounderForStallOverride(
        { id: "u1", email: "other@pixeo.com", is_admin: true },
        { userIds: "u1" }
      ),
      true
    );
  });

  it("computes 14-day access window and days left accurately", () => {
    const until = computeAccessUntil(NOW);
    assert.equal(until, "2027-01-03T12:00:00.000Z");
    assert.equal(daysLeftOnSetupRequest({ status: "paid", access_until: until }, NOW), 14);
    assert.equal(daysLeftOnSetupRequest({ status: "closed", access_until: until }, NOW), 0);
    assert.equal(daysLeftOnSetupRequest({ status: "paid", access_until: PAST }, NOW), 0);
  });
});

describe("Paid Stall Setup Service — webhook idempotency, deleted stalls, and refund/dispute revocation", () => {
  function makeMockAdmin(opts: { fkMissing?: boolean } = {}) {
    const seenSessions = new Set<string>();
    const insertedRows: Array<Record<string, unknown>> = [];
    const actions: Array<Record<string, unknown>> = [];

    const admin = {
      from(table: string) {
        if (table === "stall_setup_requests") {
          return {
            insert(row: Record<string, unknown>) {
              const sid = String(row.stripe_session_id ?? "");
              return {
                select() {
                  return {
                    async single() {
                      if (opts.fkMissing) {
                        return { data: null, error: { code: "23503", message: "foreign key violation" } };
                      }
                      if (seenSessions.has(sid)) {
                        return { data: null, error: { code: "23505", message: "duplicate key" } };
                      }
                      seenSessions.add(sid);
                      const created = { id: `req-${insertedRows.length + 1}`, ...row };
                      insertedRows.push(created);
                      return { data: { id: created.id }, error: null };
                    },
                  };
                },
              };
            },
            select() {
              let piFilter = "";
              let statusFilter: string[] = [];
              return {
                eq(_col: string, val: string) {
                  piFilter = val;
                  return this;
                },
                async in(_col: string, vals: string[]) {
                  statusFilter = vals;
                  const matching = insertedRows.filter(
                    (r) =>
                      r.stripe_payment_intent_id === piFilter &&
                      statusFilter.includes(String(r.status))
                  );
                  return { data: matching, error: null };
                },
              };
            },
            update(patch: Record<string, unknown>) {
              let idFilter: string[] = [];
              return {
                in(col: string, vals: string[]) {
                  if (col === "id") {
                    idFilter = vals;
                    return this;
                  }
                  for (const row of insertedRows) {
                    if (idFilter.includes(String(row.id)) && vals.includes(String(row.status))) {
                      Object.assign(row, patch);
                    }
                  }
                  return Promise.resolve({ error: null });
                },
              };
            },
          };
        }
        if (table === "store_admin_actions") {
          return {
            async insert(row: Record<string, unknown>) {
              actions.push(row);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };
    return { admin: admin as any, insertedRows, actions };
  }

  it("ignores non-setup checkout sessions", async () => {
    const { admin, insertedRows } = makeMockAdmin();
    const res = await handleStallSetupServiceCheckout(
      admin,
      { id: "cs_other", metadata: { type: "stall_plan" }, payment_status: "paid" } as unknown as Stripe.Checkout.Session,
      NOW
    );
    assert.deepEqual(res, { handled: false, created: false });
    assert.equal(insertedRows.length, 0);
  });

  it("creates stall_setup_requests row once on checkout.session.completed and deduplicates replays", async () => {
    const { admin, insertedRows, actions } = makeMockAdmin();
    const session = {
      id: "cs_test_setup_123",
      payment_status: "paid",
      payment_intent: "pi_test_456",
      amount_total: 4900,
      currency: "gbp",
      metadata: {
        type: STALL_SETUP_METADATA_TYPE,
        store_id: "11111111-1111-4111-8111-111111111111",
        owner_id: "22222222-2222-4222-8222-222222222222",
        notes: "Please add my 5 vintage jackets",
      },
    } as unknown as Stripe.Checkout.Session;

    const first = await handleStallSetupServiceCheckout(admin, session, NOW);
    assert.deepEqual(first, { handled: true, created: true, requestId: "req-1" });
    assert.equal(insertedRows.length, 1);
    assert.equal(insertedRows[0].status, "paid");
    assert.equal(insertedRows[0].package, "items");
    assert.equal(insertedRows[0].items_added_by_admin, 0);
    assert.equal(insertedRows[0].access_until, "2027-01-03T12:00:00.000Z");
    assert.equal(insertedRows[0].notes, "Please add my 5 vintage jackets");
    assert.equal(actions.length, 1);

    const replay = await handleStallSetupServiceCheckout(admin, session, NOW);
    assert.deepEqual(replay, { handled: true, created: false });
    assert.equal(insertedRows.length, 1);
  });

  it("stores the chosen package ('items' or 'styled') from checkout session metadata", async () => {
    const { admin, insertedRows } = makeMockAdmin();
    await handleStallSetupServiceCheckout(
      admin,
      {
        id: "cs_styled_pkg",
        payment_status: "paid",
        payment_intent: "pi_styled_pkg",
        amount_total: 7000,
        currency: "gbp",
        metadata: {
          type: STALL_SETUP_METADATA_TYPE,
          package: "styled",
          store_id: "11111111-1111-4111-8111-111111111111",
          owner_id: "22222222-2222-4222-8222-222222222222",
        },
      } as unknown as Stripe.Checkout.Session,
      NOW
    );
    assert.equal(insertedRows.length, 1);
    assert.equal(insertedRows[0].package, "styled");
    assert.equal(doesSetupRequestAllowStyling({ package: "items", is_founder_override: false }), false);
    assert.equal(doesSetupRequestAllowStyling({ package: "styled", is_founder_override: false }), true);
    assert.equal(doesSetupRequestAllowStyling({ package: "items", is_founder_override: true }), true);
    assert.equal(hasReachedSetupItemCap({ items_added_by_admin: 19, is_founder_override: false }), false);
    assert.equal(hasReachedSetupItemCap({ items_added_by_admin: 20, is_founder_override: false }), true);
    assert.equal(hasReachedSetupItemCap({ items_added_by_admin: 25, is_founder_override: true }), false);
  });

  it("handles deleted stall FK error (23503) cleanly without crashing or triggering retries", async () => {
    const { admin, insertedRows } = makeMockAdmin({ fkMissing: true });
    const session = {
      id: "cs_deleted_stall",
      payment_status: "paid",
      payment_intent: "pi_deleted",
      amount_total: 4900,
      currency: "gbp",
      metadata: {
        type: STALL_SETUP_METADATA_TYPE,
        store_id: "11111111-1111-4111-8111-111111111111",
        owner_id: "22222222-2222-4222-8222-222222222222",
      },
    } as unknown as Stripe.Checkout.Session;

    const res = await handleStallSetupServiceCheckout(admin, session, NOW);
    assert.deepEqual(res, { handled: true, created: false });
    assert.equal(insertedRows.length, 0);
  });

  it("closes active setup request on full refund or dispute matching payment_intent", async () => {
    for (const reason of ["refunded", "disputed"] as const) {
      const { admin, insertedRows, actions } = makeMockAdmin();
      await handleStallSetupServiceCheckout(
        admin,
        {
          id: `cs_${reason}`,
          payment_status: "paid",
          payment_intent: `pi_${reason}`,
          amount_total: 4900,
          currency: "gbp",
          metadata: {
            type: STALL_SETUP_METADATA_TYPE,
            store_id: "11111111-1111-4111-8111-111111111111",
            owner_id: "22222222-2222-4222-8222-222222222222",
          },
        } as unknown as Stripe.Checkout.Session,
        NOW
      );

      const revokedAt = new Date("2026-12-21T08:00:00.000Z");
      const closed = await revokeStallSetupServiceByPaymentIntent(admin, `pi_${reason}`, reason, revokedAt);
      assert.equal(closed, true);
      assert.equal(insertedRows[0].status, "closed");
      assert.equal(insertedRows[0].access_until, revokedAt.toISOString());
      assert.equal(actions.some((a) => a.action_type === "stall_setup_revoked"), true);

      // Re-running on an already closed request returns false.
      const again = await revokeStallSetupServiceByPaymentIntent(admin, `pi_${reason}`, reason, revokedAt);
      assert.equal(again, false);
    }
  });
});

describe("Paid Stall Setup Service — restricted paths and history formatting", () => {
  it("blocks admin from stall payouts, plan, domain, and messages paths while keeping items/theme/settings open", () => {
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/payouts"), true);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/plan"), true);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/domain"), true);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/messages"), true);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/items"), false);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/theme"), false);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/settings"), false);
    assert.equal(isAdminEditViewOnlyPath("/dashboard/stall/orders"), true);
  });

  it("formats owner-facing history lines with Changed by PixeoCommerce", () => {
    const line = formatStallHistoryLine({
      id: "a1",
      action_type: "admin_edit",
      action_details: { what: "Products: Added a stall item" },
      created_at: NOW.toISOString(),
    });
    assert.equal(line.summary, "Changed by PixeoCommerce: Products: Added a stall item");
  });
});
