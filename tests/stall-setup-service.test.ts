import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type Stripe from "stripe";
import {
  computeAccessUntil,
  daysLeftOnSetupRequest,
  decideStallAdminEditAccess,
  formatStallHistoryLine,
  isFounderForStallOverride,
  STALL_SETUP_METADATA_TYPE,
  STALL_SETUP_NOT_BOOKED_ERROR,
} from "../lib/stalls/setupService";
import { handleStallSetupServiceCheckout } from "../lib/stalls/setupServiceServer";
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
      requests: [],
      now: NOW,
      founderOverride: { requested: true, isFounder: true, reason: "Support: fix broken photo" },
    });
    assert.deepEqual(allowed, { allowed: true, reason: "founder_override_start" });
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

describe("Paid Stall Setup Service — webhook idempotency", () => {
  function makeMockAdmin() {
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
    assert.equal(insertedRows[0].access_until, "2027-01-03T12:00:00.000Z");
    assert.equal(insertedRows[0].notes, "Please add my 5 vintage jackets");
    assert.equal(actions.length, 1);

    const replay = await handleStallSetupServiceCheckout(admin, session, NOW);
    assert.deepEqual(replay, { handled: true, created: false });
    assert.equal(insertedRows.length, 1);
  });
});

describe("Paid Stall Setup Service — restricted routes and history formatting", () => {
  const root = process.cwd();
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

  it("blocks admin from stall payouts and plan paths while keeping items/theme/settings open", () => {
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/payouts"), true);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/plan"), true);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/items"), false);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/theme"), false);
    assert.equal(isAdminEditStallOwnerOnlyPath("/dashboard/stall/settings"), false);
    assert.equal(isAdminEditViewOnlyPath("/dashboard/stall/orders"), true);
  });

  it("enforces owner-only checks on payouts, billing, order mutations, and stall close/delete APIs", () => {
    assert.ok(
      read("app/api/dashboard/stores/[id]/stall-connect/route.ts").includes(
        "Only the stall owner can manage payouts and bank details."
      )
    );
    assert.ok(
      read("app/api/dashboard/stores/[id]/stall-billing/route.ts").includes(
        "Only the stall owner can manage stall billing."
      )
    );
    assert.ok(
      read("app/api/dashboard/stores/[id]/stall-billing/checkout/route.ts").includes(
        "Only the stall owner can change the plan."
      )
    );
    assert.ok(
      read("app/api/dashboard/stores/[id]/stall-billing/portal/route.ts").includes(
        "Only the stall owner"
      )
    );
    assert.ok(
      read("app/api/dashboard/stores/[id]/disable/route.ts").includes(
        "Only the stall owner can close or delete a stall."
      )
    );
    assert.ok(
      read("app/api/dashboard/stores/[id]/stall-orders/route.ts").includes(
        "Only the stall owner can ship, cancel, or refund orders."
      )
    );
  });

  it("enforces hasActiveStallSetupAccess on server-side save guards", () => {
    assert.ok(read("lib/themes/themeEditorAccess.ts").includes("hasActiveStallSetupAccess"));
    assert.ok(read("lib/stores/assertStoreOwnerOrAdmin.ts").includes("hasActiveStallSetupAccess"));
    assert.ok(read("app/api/upload/route.ts").includes("hasActiveStallSetupAccess"));
    assert.ok(read("app/api/dashboard/stores/[id]/theme-assets/route.ts").includes("hasActiveStallSetupAccess"));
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
