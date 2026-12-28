import fs from "node:fs";
import path from "node:path";
/**
 * On-demand expiry of overdue `pending_approval` requests (freeing slots straight away
 * on booking page load, availability check, and just before saving a booking).
 */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  freeExpiredSlotsForWebsite, settleExpiredApprovalsInBackground,
  sweepPendingBookingWork,
  type BookingStripeClient,
} from "@/lib/bookings/payments";
import type { BookingRecord, BookingRefundRecord } from "@/lib/bookings/types";
import { deriveManageToken, hashManageToken } from "@/lib/bookings/rules.server";

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  const id = overrides.id ?? crypto.randomUUID();
  const token = deriveManageToken(id, 1);
  return {
    id,
    store_id: "store-a",
    reference: `BK-${id.slice(0, 6).toUpperCase()}`,
    service_id: "svc-1",
    staff_id: "staff-1",
    client_id: "client-1",
    requested_any_staff: false,
    source: "online",
    starts_at: "2027-02-10T10:00:00.000Z",
    original_starts_at: "2027-02-10T10:00:00.000Z",
    ends_at: "2027-02-10T11:00:00.000Z",
    buffer_before_mins: 0,
    buffer_after_mins: 0,
    timezone_snapshot: "Europe/London",
    ics_sequence: 0,
    service_name_snapshot: "Cut & Finish",
    service_price_type_snapshot: "fixed",
    service_price_minor_snapshot: 6500,
    service_duration_mins_snapshot: 60,
    addons_snapshot: [],
    staff_name_snapshot: "Hannah",
    client_name_snapshot: "Alex",
    client_email_snapshot: "delivered@resend.dev",
    client_phone_snapshot: "07700900000",
    policy_snapshot: {
      cancel_cutoff_hours: 24,
      reschedule_cutoff_hours: 24,
      deposit_type: "fixed",
      deposit_value: 2000,
      policy_text: "",
    },
    currency: "GBP",
    total_price_minor: 6500,
    deposit_amount_minor: 2000,
    paid_amount_minor: 2000,
    refunded_amount_minor: 0,
    status: "pending_approval",
    payment_status: "paid",
    hold_expires_at: null,
    approval_expires_at: new Date(Date.now() - 60_000).toISOString(),
    stripe_checkout_session_id: "cs_test_1",
    stripe_payment_intent_id: "pi_test_1",
    paid_at: new Date(Date.now() - 3600_000).toISOString(),
    cancelled_at: null,
    cancelled_by: null,
    cancellation_reason: "",
    client_notes: "",
    private_notes: "",
    manage_token_version: 1,
    manage_token_hash: hashManageToken(token),
    manage_token_expires_at: "2027-03-10T11:00:00.000Z",
    created_at: new Date(Date.now() - 3600_000).toISOString(),
    updated_at: new Date(Date.now() - 3600_000).toISOString(),
    ...overrides,
  };
}

/**
 * In-memory simulator mirroring `expire_booking_approval_atomic`, `bookings_no_staff_overlap`,
 * `settle_booking_refund_atomic`, and `claim_booking_notification` with serialized row locks.
 */
function createSimDb(initialBookings: BookingRecord[], opts?: { failBookingsQuery?: boolean }) {
  const bookings = new Map<string, BookingRecord>(initialBookings.map((b) => [b.id, { ...b }]));
  const refunds = new Map<string, BookingRefundRecord>();
  const notifs = new Map<string, any>();
  const events: any[] = [];
  const activeStatuses = new Set(["held", "pending_approval", "confirmed"]);

  function hasOverlap(candidate: Pick<BookingRecord, "store_id" | "staff_id" | "starts_at" | "ends_at">): boolean {
    const s = Date.parse(candidate.starts_at);
    const e = Date.parse(candidate.ends_at);
    for (const b of bookings.values()) {
      if (b.store_id !== candidate.store_id || b.staff_id !== candidate.staff_id) continue;
      if (!activeStatuses.has(b.status)) continue;
      const bs = Date.parse(b.starts_at);
      const be = Date.parse(b.ends_at);
      if (s < be && e > bs) return true;
    }
    return false;
  }

  function tryBookSlot(input: {
    storeId: string;
    staffId: string;
    startsAt: string;
    endsAt: string;
    clientName: string;
  }): { ok: true; bookingId: string } | { ok: false; code: "23P01" } {
    if (hasOverlap({ store_id: input.storeId, staff_id: input.staffId, starts_at: input.startsAt, ends_at: input.endsAt })) {
      return { ok: false, code: "23P01" };
    }
    const nb = makeBooking({
      store_id: input.storeId,
      staff_id: input.staffId,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      client_name_snapshot: input.clientName,
      status: "confirmed",
      payment_status: "unpaid",
      paid_amount_minor: 0,
      approval_expires_at: null,
    });
    bookings.set(nb.id, nb);
    return { ok: true, bookingId: nb.id };
  }

  function ownerApprove(storeId: string, bookingId: string): { ok: boolean; error?: string } {
    const b = bookings.get(bookingId);
    if (!b || b.store_id !== storeId || b.status !== "pending_approval") {
      return { ok: false, error: "INVALID_STATUS_TRANSITION" };
    }
    b.status = "confirmed";
    b.updated_at = new Date().toISOString();
    return { ok: true };
  }

  const supabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "expire_booking_approval_atomic") {
        const b = bookings.get(params.p_booking_id);
        if (!b || b.store_id !== params.p_store_id) {
          return { data: [{ outcome: "not_found", refund_id: null }], error: null };
        }
        if (b.status !== "pending_approval") {
          return { data: [{ outcome: "already_handled", refund_id: null }], error: null };
        }
        if (!b.approval_expires_at || Date.parse(b.approval_expires_at) > Date.now()) {
          return { data: [{ outcome: "not_overdue", refund_id: null }], error: null };
        }
        b.status = "expired";
        b.updated_at = new Date().toISOString();
        const owed = Math.max(0, b.paid_amount_minor - b.refunded_amount_minor);
        if (owed > 0) {
          const refId = `ref-${b.id}`;
          if (!refunds.has(refId)) {
            refunds.set(refId, {
              id: refId,
              store_id: b.store_id,
              booking_id: b.id,
              amount_minor: owed,
              kind: "approval_expired",
              reason: "Approval request expired",
              status: "pending",
              retryable: true,
              attempts: 0,
              stripe_refund_id: null,
              last_error: null,
              created_by: null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
          }
          return { data: [{ outcome: "expired_with_refund", refund_id: refId }], error: null };
        }
        return { data: [{ outcome: "expired_no_refund", refund_id: null }], error: null };
      }

      if (fn === "settle_booking_refund_atomic") {
        const ref = refunds.get(params.p_refund_id);
        if (ref && ref.status !== "succeeded") {
          ref.status = "succeeded";
          ref.stripe_refund_id = params.p_stripe_refund_id;
          const b = bookings.get(ref.booking_id);
          if (b) {
            b.refunded_amount_minor = Math.min(b.paid_amount_minor, b.refunded_amount_minor + ref.amount_minor);
            b.payment_status = b.refunded_amount_minor >= b.paid_amount_minor ? "refunded" : "partially_refunded";
          }
        }
        return { data: null, error: null };
      }

      if (fn === "claim_booking_notification") {
        const key = `${params.p_booking_id}:${params.p_dedup_key}`;
        const existing = notifs.get(key);
        if (!existing) {
          const row = {
            id: `notif-${params.p_booking_id}`,
            booking_id: params.p_booking_id,
            channel: params.p_channel,
            notification_type: params.p_notification_type,
            dedup_key: params.p_dedup_key,
            status: "pending",
            retryable: true,
            attempts: 1,
            next_retry_at: null,
            lease_until: new Date(Date.now() + 120_000).toISOString(),
            created_at: new Date().toISOString(),
          };
          notifs.set(key, row);
          return { data: [{ claimed: true, notification_id: row.id, attempts: 1 }], error: null };
        }
        return { data: [{ claimed: false, notification_id: existing.id, attempts: existing.attempts }], error: null };
      }

      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            const filters: Record<string, any> = {};
            let lteVal: string | null = null;
            const chain: any = {
              eq(col: string, val: any) { filters[col] = val; return chain; },
              not() { return chain; },
              lte(_col: string, val: string) { lteVal = val; return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit(n: number) {
                if (opts?.failBookingsQuery) {
                  return Promise.resolve({ data: null, error: { message: "simulated DB error" } });
                }
                const list = Array.from(bookings.values()).filter((b) => {
                  if (filters.store_id && b.store_id !== filters.store_id) return false;
                  if (filters.status && b.status !== filters.status) return false;
                  if (lteVal && (!b.approval_expires_at || Date.parse(b.approval_expires_at) > Date.parse(lteVal))) {
                    return false;
                  }
                  return true;
                });
                return Promise.resolve({ data: list.slice(0, n), error: null });
              },
              range(from: number, to: number) {
                const list = Array.from(bookings.values()).filter((b) => {
                  if (filters.store_id && b.store_id !== filters.store_id) return false;
                  if (filters.status && b.status !== filters.status) return false;
                  if (lteVal && (!b.approval_expires_at || Date.parse(b.approval_expires_at) > Date.parse(lteVal))) {
                    return false;
                  }
                  return true;
                });
                return Promise.resolve({ data: list.slice(from, to + 1), error: null });
              },
              async maybeSingle() {
                const b = filters.id ? bookings.get(filters.id) ?? null : null;
                if (b && filters.store_id && b.store_id !== filters.store_id) return { data: null, error: null };
                return { data: b ? { ...b } : null, error: null };
              },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq(col: string, val: any) { filters[col] = val; return chain; },
              not() { return chain; },
              or() { return chain; },
              lt() { return chain; },
              order() { return chain; },
              limit(n: number) {
                const list = Array.from(refunds.values()).filter(
                  (r) => r.status === "pending" || (r.status === "failed" && r.retryable)
                );
                return Promise.resolve({ data: list.slice(0, n), error: null });
              },
              async maybeSingle() {
                const r = filters.id ? refunds.get(filters.id) ?? null : null;
                if (r && filters.store_id && r.store_id !== filters.store_id) return { data: null, error: null };
                return { data: r ? { ...r } : null, error: null };
              },
              then(resolve: any) {
                const list = Array.from(refunds.values()).filter(
                  (r) => !filters.booking_id || r.booking_id === filters.booking_id
                );
                return resolve({ data: list, error: null });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              eq(_c: string, id: string) {
                const ref = refunds.get(id);
                return {
                  neq() {
                    if (ref && ref.status !== "succeeded") Object.assign(ref, patch);
                    return {
                      select() {
                        return {
                          async maybeSingle() {
                            return { data: ref ? { id: ref.id } : null, error: null };
                          },
                          then(resolve: any) {
                            return resolve({ data: ref ? [{ id: ref.id }] : [], error: null });
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      }
      if (table === "booking_notifications") {
        return {
          select() {
            let filterIds: string[] = [];
            const chain: any = {
              in(_col: string, ids: string[]) { filterIds = ids; return chain; },
              eq() { return chain; },
              then(resolve: any) {
                return resolve({
                  data: Array.from(notifs.values()).filter((n) => filterIds.includes(n.booking_id)),
                  error: null,
                });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              async eq(_c: string, id: string) {
                for (const n of notifs.values()) if (n.id === id) Object.assign(n, patch);
                return { error: null };
              },
            };
          },
        };
      }
      if (table === "stores") {
        return {
          select() {
            return {
              eq(_c: string, storeId: string) {
                const res = {
                  data: {
                    id: storeId,
                    name: storeId === "store-a" ? "House of Alder" : "Other Salon",
                    subdomain: storeId,
                    owner_id: "owner-1",
                    contact_email: "owner@test.local",
                    stripe_account_id: "acct_test_1",
                  },
                  error: null,
                };
                return { async maybeSingle() { return res; }, async single() { return res; } };
              },
            };
          },
        };
      }
      if (table === "booking_events") {
        return { async insert(ev: any) { events.push(ev); return { error: null }; } };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  return { supabase, bookings, refunds, notifs, events, hasOverlap, tryBookSlot, ownerApprove };
}

function createIdempotentStripe(opts?: { delayMs?: number; fail?: boolean }) {
  const createdByKey = new Map<string, string>();
  const stripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async (_params: any, callOpts: any) => {
        if (opts?.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
        if (opts?.fail) {
          throw Object.assign(new Error("Stripe unavailable"), { type: "StripeConnectionError" });
        }
        const key = String(callOpts.idempotencyKey);
        if (!createdByKey.has(key)) createdByKey.set(key, `re_${createdByKey.size + 1}`);
        return { id: createdByKey.get(key)!, status: "succeeded" };
      }) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };
  return { stripe, createdByKey };
}

test("two visitors opening at the same time expire the request once, refund once, and email once", async () => {
  const b = makeBooking({ id: "bk-2vis" });
  const sim = createSimDb([b]);
  const { stripe, createdByKey } = createIdempotentStripe({ delayMs: 10 });
  const emails: string[] = [];
  const bgTasks: Promise<unknown>[] = [];
  const deps = {
    stripe,
    emailDeps: { sendEmail: async (m: any) => { emails.push(String(m.to)); return { ok: true, id: `e_${emails.length}` }; } },
  };

  const [r1, r2] = await Promise.all([
    freeExpiredSlotsForWebsite(sim.supabase, "store-a", { deps, schedule: (fn) => { bgTasks.push(fn()); } }),
    freeExpiredSlotsForWebsite(sim.supabase, "store-a", { deps, schedule: (fn) => { bgTasks.push(fn()); } }),
  ]);

  assert.equal(r1.expiredBookingIds.length + r2.expiredBookingIds.length, 1);
  assert.equal(sim.bookings.get("bk-2vis")!.status, "expired");
  await Promise.all(bgTasks);
  assert.equal(createdByKey.size, 1);
  assert.equal(sim.refunds.size, 1);
  assert.equal(sim.refunds.get("ref-bk-2vis")!.status, "succeeded");
  assert.equal(emails.length, 1);
});

test("visitor and daily job overlapping expire once and issue exactly one refund and one email", async () => {
  const b = makeBooking({ id: "bk-vis-cron" });
  const sim = createSimDb([b]);
  const { stripe, createdByKey } = createIdempotentStripe({ delayMs: 15 });
  const emails: string[] = [];
  const bgTasks: Promise<unknown>[] = [];
  const deps = {
    stripe,
    emailDeps: { sendEmail: async (m: any) => { emails.push(String(m.to)); return { ok: true, id: `e_${emails.length}` }; } },
  };

  const [visRes, cronRes] = await Promise.all([
    freeExpiredSlotsForWebsite(sim.supabase, "store-a", { deps, schedule: (fn) => { bgTasks.push(fn()); } }),
    sweepPendingBookingWork(sim.supabase, { ...deps, emailRetryDelaysMs: [] }),
  ]);
  await Promise.all(bgTasks);

  assert.equal(visRes.expiredBookingIds.length + cronRes.approvalsExpired, 1);
  assert.equal(createdByKey.size, 1);
  assert.equal(sim.refunds.size, 1);
  assert.equal(sim.refunds.get("ref-bk-vis-cron")!.status, "succeeded");
  assert.equal(emails.length, 1);
});

test("owner approving at the moment of expiry: whoever gets the lock first wins, never both", async () => {
  // Case A: owner approves just before expiry runs
  const bA = makeBooking({ id: "bk-race-owner-wins" });
  const simA = createSimDb([bA]);
  const approveResA = simA.ownerApprove("store-a", bA.id);
  assert.equal(approveResA.ok, true);
  const expResA = await freeExpiredSlotsForWebsite(simA.supabase, "store-a");
  assert.deepEqual(expResA.expiredBookingIds, []);
  assert.equal(simA.bookings.get(bA.id)!.status, "confirmed");
  assert.equal(simA.refunds.size, 0);

  // Case B: expiry runs just before owner clicks approve
  const bB = makeBooking({ id: "bk-race-expiry-wins" });
  const simB = createSimDb([bB]);
  const expResB = await freeExpiredSlotsForWebsite(simB.supabase, "store-a", { schedule: () => {} });
  assert.deepEqual(expResB.expiredBookingIds, [bB.id]);
  const approveResB = simB.ownerApprove("store-a", bB.id);
  assert.equal(approveResB.ok, false);
  assert.equal(approveResB.error, "INVALID_STATUS_TRANSITION");
  assert.equal(simB.bookings.get(bB.id)!.status, "expired");
  assert.equal(simB.refunds.size, 1);
});

test("Stripe slow and Stripe down: visitor response returns immediately, slot is free, and daily cron finishes refund", async () => {
  // Slow Stripe (2s): visitor does NOT await it
  const bSlow = makeBooking({ id: "bk-slow-stripe" });
  const simSlow = createSimDb([bSlow]);
  const { stripe: slowStripe } = createIdempotentStripe({ delayMs: 2_000 });
  let scheduledWork: (() => Promise<unknown>) | null = null;

  const t0 = Date.now();
  const resSlow = await freeExpiredSlotsForWebsite(simSlow.supabase, "store-a", {
    deps: { stripe: slowStripe, emailDeps: { sendEmail: async () => ({ ok: true, id: "e1" }) } },
    schedule: (fn) => { scheduledWork = fn; },
  });
  const elapsed = Date.now() - t0;
  assert.equal(resSlow.expiredBookingIds.length, 1);
  assert.ok(elapsed < 500, `visitor must not wait for Stripe, took ${elapsed}ms`);
  assert.equal(simSlow.bookings.get(bSlow.id)!.status, "expired");
  assert.ok(scheduledWork, "background settlement scheduled");

  // Stripe down: background fails retryably, then daily cron finishes when Stripe recovers
  const bDown = makeBooking({ id: "bk-down-stripe" });
  const simDown = createSimDb([bDown]);
  const { stripe: downStripe } = createIdempotentStripe({ fail: true });
  const bgDown: Promise<unknown>[] = [];
  await freeExpiredSlotsForWebsite(simDown.supabase, "store-a", {
    deps: { stripe: downStripe, emailDeps: { sendEmail: async () => ({ ok: true, id: "e2" }) } },
    schedule: (fn) => { bgDown.push(fn()); },
  });
  await Promise.all(bgDown);
  assert.equal(simDown.bookings.get(bDown.id)!.status, "expired");
  assert.equal(simDown.refunds.get("ref-bk-down-stripe")!.status, "failed");
  assert.equal(simDown.refunds.get("ref-bk-down-stripe")!.retryable, true);

  // Daily cron recovers once Stripe is back up
  const { stripe: okStripe, createdByKey } = createIdempotentStripe();
  const cronRes = await sweepPendingBookingWork(simDown.supabase, {
    stripe: okStripe,
    emailDeps: { sendEmail: async () => ({ ok: true, id: "e3" }) },
  });
  assert.equal(cronRes.refundsSucceeded, 1);
  assert.equal(createdByKey.size, 1);
  assert.equal(simDown.refunds.get("ref-bk-down-stripe")!.status, "succeeded");
});

test("unexpired request and another website's overdue requests stay untouched; clearing failure does not break page load", async () => {
  const unexpired = makeBooking({
    id: "bk-unexpired",
    store_id: "store-a",
    approval_expires_at: new Date(Date.now() + 3600_000).toISOString(),
  });
  const otherSite = makeBooking({
    id: "bk-other-site",
    store_id: "store-b",
    approval_expires_at: new Date(Date.now() - 3600_000).toISOString(),
  });
  const sim = createSimDb([unexpired, otherSite]);
  const res = await freeExpiredSlotsForWebsite(sim.supabase, "store-a", { schedule: () => {} });
  assert.deepEqual(res.expiredBookingIds, []);
  assert.equal(sim.bookings.get("bk-unexpired")!.status, "pending_approval");
  assert.equal(sim.bookings.get("bk-other-site")!.status, "pending_approval");

  // Clearing failure must not throw
  const brokenSim = createSimDb([makeBooking({ id: "bk-err" })], { failBookingsQuery: true });
  const errRes = await freeExpiredSlotsForWebsite(brokenSim.supabase, "store-a", { schedule: () => {} });
  assert.deepEqual(errRes, { expiredBookingIds: [], refundIds: [] });
});

test("no-deposit overdue request expires without creating any refund row and sends unpaid expiry email", async () => {
  const unpaid = makeBooking({
    id: "bk-no-dep",
    deposit_amount_minor: 0,
    paid_amount_minor: 0,
    payment_status: "unpaid",
    stripe_payment_intent_id: null,
  });
  const sim = createSimDb([unpaid]);
  const sentTexts: string[] = [];
  const bg: Promise<unknown>[] = [];
  const res = await freeExpiredSlotsForWebsite(sim.supabase, "store-a", {
    deps: {
      emailDeps: {
        sendEmail: async (m: any) => {
          sentTexts.push(String(m.text));
          return { ok: true, id: "e-unpaid" };
        },
      },
    },
    schedule: (fn) => { bg.push(fn()); },
  });
  await Promise.all(bg);

  assert.deepEqual(res.expiredBookingIds, ["bk-no-dep"]);
  assert.deepEqual(res.refundIds, []);
  assert.equal(sim.refunds.size, 0);
  assert.equal(sentTexts.length, 1);
  assert.doesNotMatch(sentTexts[0], /refund/i);
});

test("more expired requests than the per-request limit expires up to the limit and leaves the rest for next visit or cron", async () => {
  const many = Array.from({ length: 15 }, (_, i) =>
    makeBooking({
      id: `bk-many-${String(i).padStart(2, "0")}`,
      paid_amount_minor: 0,
      payment_status: "unpaid",
      approval_expires_at: new Date(Date.now() - (20 - i) * 60_000).toISOString(),
    })
  );
  const sim = createSimDb(many);

  const first = await freeExpiredSlotsForWebsite(sim.supabase, "store-a", { limit: 10, schedule: () => {} });
  assert.equal(first.expiredBookingIds.length, 10);

  const second = await freeExpiredSlotsForWebsite(sim.supabase, "store-a", { limit: 10, schedule: () => {} });
  assert.equal(second.expiredBookingIds.length, 5);
});

test("freed slot can be booked by the next person, and only one of two visitors racing for it wins", async () => {
  const overdue = makeBooking({
    id: "bk-slot-owner",
    store_id: "store-a",
    staff_id: "staff-1",
    starts_at: "2027-02-10T10:00:00.000Z",
    ends_at: "2027-02-10T11:00:00.000Z",
  });
  const sim = createSimDb([overdue]);
  assert.equal(sim.hasOverlap(overdue), true, "slot starts blocked by overdue request");

  await freeExpiredSlotsForWebsite(sim.supabase, "store-a", { schedule: () => {} });
  assert.equal(sim.hasOverlap(overdue), false, "slot is immediately free");

  const [v1, v2] = await Promise.all([
    Promise.resolve(
      sim.tryBookSlot({
        storeId: "store-a",
        staffId: "staff-1",
        startsAt: "2027-02-10T10:00:00.000Z",
        endsAt: "2027-02-10T11:00:00.000Z",
        clientName: "Visitor One",
      })
    ),
    Promise.resolve(
      sim.tryBookSlot({
        storeId: "store-a",
        staffId: "staff-1",
        startsAt: "2027-02-10T10:00:00.000Z",
        endsAt: "2027-02-10T11:00:00.000Z",
        clientName: "Visitor Two",
      })
    ),
  ]);

  const wins = [v1, v2].filter((r) => r.ok);
  const conflicts = [v1, v2].filter((r) => !r.ok && r.code === "23P01");
  assert.equal(wins.length, 1, "exactly one visitor wins the freed slot");
  assert.equal(conflicts.length, 1, "the second visitor gets 23P01 slot conflict");
});


test("Sage #2: settleExpiredApprovalsInBackground retries transient Resend 503 in-run with same idempotencyKey", async () => {
  const booking = makeBooking({ id: "bk-bg-retry", status: "expired", client_email_snapshot: "bgretry@example.com" });
  const keys: string[] = [];
  const sleeps: number[] = [];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string) {
      if (fn === "claim_booking_notification") {
        return { data: [{ claimed: true, notification_id: "notif-bg-retry-1", attempts: 1 }], error: null };
      }
      return { data: null, error: null };
    },
    from(table: string) {
      if (table === "stores") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: booking.store_id,
                      name: "BG Studio",
                      subdomain: "bg-studio",
                      owner_id: "owner-1",
                      contact_email: "owner@test.local",
                      stripe_account_id: null,
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }
      if (table === "bookings") {
        return {
          select() {
            return {
              eq() {
                return {
                  eq() {
                    return { maybeSingle: async () => ({ data: booking, error: null }) };
                  },
                };
              },
            };
          },
        };
      }
      if (table === "booking_notifications") {
        return { update() { return { eq: async () => ({ data: null, error: null }) }; } };
      }
      return { select() { return { eq: async () => ({ data: [], error: null }) }; } };
    },
  };

  const res = await settleExpiredApprovalsInBackground(
    mockSupabase,
    booking.store_id,
    { expiredBookingIds: [booking.id], refundIds: [] },
    {
      emailRetryDelaysMs: [100, 200],
      sleep: async (ms) => { sleeps.push(ms); },
      emailDeps: {
        sendEmail: async (mail) => {
          keys.push(String(mail.idempotencyKey));
          if (keys.length === 1) {
            return { ok: false, retryable: true, status: 503, error: "Resend 503" };
          }
          return { ok: true, id: "em_bg_ok" };
        },
      },
    }
  );

  assert.equal(res.expiryEmailsSent, 1);
  assert.deepEqual(sleeps, [100]);
  assert.equal(keys.length, 2);
  assert.equal(new Set(keys).size, 1, "in-run retry must reuse the same idempotencyKey");
});

test("Sage #1: reschedule route frees expired slots before loading booking and maps raw RPC codes to plain messages", () => {
  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/public/bookings/[subdomain]/manage/[token]/reschedule/route.ts"),
    "utf8"
  );
  const freeIdx = routeSrc.indexOf("await freeExpiredSlotsForWebsite(");
  const loadIdx = routeSrc.indexOf("await loadBookingByManageToken(");
  assert.ok(freeIdx > 0 && loadIdx > 0 && freeIdx < loadIdx, "freeExpiredSlotsForWebsite must run before loadBookingByManageToken");
  assert.ok(
    routeSrc.includes('error.message.includes("BOOKING_NOT_RESCHEDULABLE")'),
    "reschedule route must map BOOKING_NOT_RESCHEDULABLE to plain words"
  );
  assert.ok(
    !routeSrc.includes("throw new BookingApiError(error.message, 409)"),
    "reschedule route must not pass raw DB error.message to visitors"
  );
});
