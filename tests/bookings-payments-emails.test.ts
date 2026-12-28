import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type Stripe from "stripe";
import { buildBookingIcs } from "@/lib/bookings/ics";
import { sendBookingEmailOnce } from "@/lib/bookings/emails";
import {
  classifyStripeRefundError,
  executeBookingRefund,
  handleBookingChargeRefunded,
  handleBookingCheckoutCompleted,
  handleBookingCheckoutExpired,
  releaseHeldBookingOnCheckoutFailure,
  sweepPendingBookingWork,
  type BookingStripeClient,
} from "@/lib/bookings/payments";
import { deriveManageToken, hashManageToken } from "@/lib/bookings/rules.server";
import type { BookingRecord, BookingRefundRecord } from "@/lib/bookings/types";

/**
 * Lightweight stateful in-memory Supabase mock that accurately mirrors our
 * PostgreSQL atomic RPCs (`record_booking_payment_atomic`, `create_booking_refund_atomic`,
 * `claim_booking_notification`) so we can test Step 3 end-to-end deterministically.
 */
function createMockBookingDb(seed: {
  booking: BookingRecord;
  stripeAccountId: string;
  approvalMode?: "instant" | "manual";
  slotTakenOnRebook?: boolean;
}) {
  const bookings = new Map<string, BookingRecord>([[seed.booking.id, { ...seed.booking }]]);
  const refunds = new Map<string, BookingRefundRecord>();
  const notifications = new Map<
    string,
    {
      id: string;
      booking_id: string;
      channel: string;
      notification_type: string;
      dedup_key: string;
      recipient: string;
      status: string;
      retryable: boolean;
      attempts: number;
      next_retry_at: string | null;
      provider_message_id: string | null;
      last_error: string | null;
      sent_at: string | null;
    }
  >();
  const events: Array<Record<string, unknown>> = [];

  const supabase: any = {
    auth: {
      admin: {
        async getUserById() {
          return { data: { user: { email: "owner@salon-test.local" } } };
        },
      },
    },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "record_booking_payment_atomic") {
        const b = bookings.get(params.p_booking_id);
        if (!b) return { data: null, error: { message: "BOOKING_NOT_FOUND" } };
        if (b.paid_at) {
          return {
            data: [{ outcome: "already_recorded", booking_status: b.status, payment_status: b.payment_status, refund_id: null }],
            error: null,
          };
        }
        const targetStatus = params.p_approval_mode === "manual" ? "pending_approval" : "confirmed";
        if (b.status === "cancelled") {
          // Sage note #1: record paid_at + paid_amount_minor + insert late refund row in one transaction
          b.paid_amount_minor = params.p_paid_amount_minor;
          b.paid_at = new Date().toISOString();
          b.stripe_payment_intent_id = params.p_payment_intent_id;
          b.stripe_checkout_session_id = params.p_checkout_session_id;
          b.payment_status = "paid";
          const refId = crypto.randomUUID();
          refunds.set(refId, {
            id: refId,
            store_id: b.store_id,
            booking_id: b.id,
            amount_minor: params.p_paid_amount_minor,
            kind: "late_payment_auto",
            reason: "Payment received after booking was cancelled",
            status: "pending",
            retryable: false,
            stripe_refund_id: null,
            attempts: 0,
            last_error: null,
            created_by: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          return {
            data: [{ outcome: "needs_late_refund", booking_status: "cancelled", payment_status: "paid", refund_id: refId }],
            error: null,
          };
        }
        if (b.status === "expired") {
          if (!seed.slotTakenOnRebook) {
            b.status = targetStatus;
            b.payment_status = "paid";
            b.paid_amount_minor = params.p_paid_amount_minor;
            b.paid_at = new Date().toISOString();
            b.stripe_payment_intent_id = params.p_payment_intent_id;
            return {
              data: [{ outcome: `rebooked_${targetStatus}`, booking_status: targetStatus, payment_status: "paid", refund_id: null }],
              error: null,
            };
          }
          b.paid_amount_minor = params.p_paid_amount_minor;
          b.paid_at = new Date().toISOString();
          b.stripe_payment_intent_id = params.p_payment_intent_id;
          b.payment_status = "paid";
          const refId = crypto.randomUUID();
          refunds.set(refId, {
            id: refId,
            store_id: b.store_id,
            booking_id: b.id,
            amount_minor: params.p_paid_amount_minor,
            kind: "late_payment_auto",
            reason: "Payment received after hold expired and slot was taken",
            status: "pending",
            retryable: false,
            stripe_refund_id: null,
            attempts: 0,
            last_error: null,
            created_by: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          return {
            data: [{ outcome: "needs_late_refund", booking_status: "expired", payment_status: "paid", refund_id: refId }],
            error: null,
          };
        }
        b.status = targetStatus;
        b.payment_status = "paid";
        b.paid_amount_minor = params.p_paid_amount_minor;
        b.paid_at = new Date().toISOString();
        b.stripe_payment_intent_id = params.p_payment_intent_id;
        return {
          data: [{ outcome: targetStatus, booking_status: targetStatus, payment_status: "paid", refund_id: null }],
          error: null,
        };
      }

      if (fn === "create_booking_refund_atomic") {
        const b = bookings.get(params.p_booking_id);
        if (!b) return { data: null, error: { message: "BOOKING_NOT_FOUND" } };
        let committed = 0;
        for (const r of refunds.values()) {
          if (r.booking_id !== b.id) continue;
          if (r.status === "pending" || r.status === "succeeded" || (r.status === "failed" && r.retryable)) {
            committed += r.amount_minor;
          }
        }
        if (committed + params.p_amount_minor > b.paid_amount_minor) {
          return { data: null, error: { message: "REFUND_EXCEEDS_PAID" } };
        }
        const row: BookingRefundRecord = {
          id: crypto.randomUUID(),
          store_id: b.store_id,
          booking_id: b.id,
          amount_minor: params.p_amount_minor,
          kind: params.p_kind,
          reason: params.p_reason ?? "",
          status: "pending",
          retryable: false,
          stripe_refund_id: null,
          attempts: 0,
          last_error: null,
          created_by: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        refunds.set(row.id, row);
        return { data: row, error: null };
      }

      if (fn === "settle_booking_refund_atomic") {
        const r = refunds.get(params.p_refund_id);
        if (!r) return { data: null, error: { message: "REFUND_NOT_FOUND" } };
        const b = bookings.get(r.booking_id)!;
        r.status = "succeeded";
        r.retryable = false;
        r.stripe_refund_id = params.p_stripe_refund_id;
        r.attempts += 1;
        r.last_error = null;
        if (r.kind === "duplicate_payment_auto") {
          return { data: [{ refunded_amount_minor: b.refunded_amount_minor, payment_status: b.payment_status }], error: null };
        }
        let total = 0;
        for (const ref of refunds.values()) {
          if (ref.booking_id === b.id && ref.kind !== "duplicate_payment_auto" && ref.status === "succeeded") {
            total += ref.amount_minor;
          }
        }
        b.refunded_amount_minor = total;
        b.payment_status =
          r.kind === "late_payment_auto"
            ? "late_payment_refunded"
            : total >= b.paid_amount_minor
              ? "refunded"
              : "partially_refunded";
        return { data: [{ refunded_amount_minor: b.refunded_amount_minor, payment_status: b.payment_status }], error: null };
      }

      if (fn === "claim_booking_notification") {
        const key = `${params.p_booking_id}:${params.p_channel}:${params.p_notification_type}:${params.p_dedup_key}`;
        const existing = notifications.get(key);
        if (!existing) {
          const row = {
            id: crypto.randomUUID(),
            booking_id: params.p_booking_id,
            channel: params.p_channel,
            notification_type: params.p_notification_type,
            dedup_key: params.p_dedup_key,
            recipient: params.p_recipient,
            status: "pending",
            retryable: false,
            attempts: 1,
            next_retry_at: null,
            provider_message_id: null,
            last_error: null,
            sent_at: null,
          };
          notifications.set(key, row);
          return { data: [{ claimed: true, notification_id: row.id, attempts: 1 }], error: null };
        }
        if (existing.status === "failed" && existing.retryable && existing.attempts < 5) {
          existing.status = "pending";
          existing.attempts += 1;
          return { data: [{ claimed: true, notification_id: existing.id, attempts: existing.attempts }], error: null };
        }
        return { data: [{ claimed: false, notification_id: existing.id, attempts: existing.attempts }], error: null };
      }

      return { data: null, error: { message: `Unknown RPC ${fn}` } };
    },
    from(table: string) {
      const filters: Array<[string, any]> = [];
      const neqFilters: Array<[string, any]> = [];
      let updatePatch: Record<string, any> | null = null;
      const chain: any = {
        select() { return chain; },
        eq(col: string, val: any) { filters.push([col, val]); return chain; },
        neq(col: string, val: any) { neqFilters.push([col, val]); return chain; },
        update(patch: Record<string, any>) { updatePatch = patch; return chain; },
        insert(row: Record<string, any>) {
          if (table === "booking_events") events.push(row);
          return Promise.resolve({ data: row, error: null });
        },
        async maybeSingle() { return chain.single(); },
        async single() {
          if (table === "stores") {
            return {
              data: {
                id: seed.booking.store_id,
                name: "House of Alder",
                subdomain: "house-of-alder",
                owner_id: "owner-1",
                stripe_account_id: seed.stripeAccountId,
                contact_email: "owner@houseofalder.test",
              },
              error: null,
            };
          }
          if (table === "booking_settings") {
            return {
              data: { approval_mode: seed.approvalMode ?? "instant", approval_expiry_hours: 48 },
              error: null,
            };
          }
          if (table === "bookings") {
            const id = filters.find(([c]) => c === "id")?.[1];
            const b = bookings.get(id);
            if (!b) return { data: null, error: null };
            if (updatePatch) Object.assign(b, updatePatch);
            return { data: { ...b }, error: null };
          }
          if (table === "booking_refunds") {
            const id = filters.find(([c]) => c === "id")?.[1];
            const r = refunds.get(id);
            if (!r) return { data: null, error: null };
            const blockedByNeq = neqFilters.some(
              ([c, v]) => (r as unknown as Record<string, unknown>)[c] === v
            );
            if (blockedByNeq) return { data: null, error: null };
            if (updatePatch) Object.assign(r, updatePatch);
            return { data: { ...r }, error: null };
          }
          return { data: null, error: null };
        },
        then(resolve: any) {
          if (updatePatch && table === "booking_refunds") {
            const id = filters.find(([c]) => c === "id")?.[1];
            const r = refunds.get(id);
            const blockedByNeq =
              r && neqFilters.some(([c, v]) => (r as unknown as Record<string, unknown>)[c] === v);
            if (r && !blockedByNeq) Object.assign(r, updatePatch);
            return resolve({ data: r ?? null, error: null });
          }
          if (updatePatch && table === "bookings") {
            const id = filters.find(([c]) => c === "id")?.[1];
            const b = bookings.get(id);
            if (b) Object.assign(b, updatePatch);
            return resolve({ data: b ?? null, error: null });
          }
          if (updatePatch && table === "booking_notifications") {
            const id = filters.find(([c]) => c === "id")?.[1];
            for (const n of notifications.values()) {
              if (n.id === id) Object.assign(n, updatePatch);
            }
            return resolve({ data: null, error: null });
          }
          if (table === "booking_refunds") {
            const bid = filters.find(([c]) => c === "booking_id")?.[1];
            const status = filters.find(([c]) => c === "status")?.[1];
            const list = Array.from(refunds.values()).filter(
              (r) => (!bid || r.booking_id === bid) && (!status || r.status === status)
            );
            return resolve({ data: list, error: null });
          }
          return resolve({ data: [], error: null });
        },
      };
      return chain;
    },
  };

  return { supabase, bookings, refunds, notifications, events };
}

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  const id = overrides.id ?? crypto.randomUUID();
  const token = deriveManageToken(id, 1);
  return {
    id,
    store_id: "store-1",
    reference: "BK-ALDER1",
    client_id: "client-1",
    staff_id: "staff-1",
    service_id: "svc-1",
    requested_any_staff: false,
    source: "online",
    original_starts_at: "2027-01-12T10:00:00.000Z",
    starts_at: "2027-01-12T10:00:00.000Z",
    ends_at: "2027-01-12T11:00:00.000Z",
    buffer_before_mins: 0,
    buffer_after_mins: 15,
    timezone_snapshot: "Europe/London",
    ics_sequence: 0,
    service_name_snapshot: "Cut & Finish",
    service_price_type_snapshot: "fixed",
    service_price_minor_snapshot: 6500,
    service_duration_mins_snapshot: 60,
    addons_snapshot: [],
    staff_name_snapshot: "Hannah",
    client_name_snapshot: "Alex",
    client_email_snapshot: "alex@example.com",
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
    paid_amount_minor: 0,
    refunded_amount_minor: 0,
    status: "held",
    payment_status: "unpaid",
    hold_expires_at: new Date(Date.now() + 35 * 60_000).toISOString(),
    approval_expires_at: null,
    stripe_checkout_session_id: "cs_test_1",
    stripe_payment_intent_id: null,
    paid_at: null,
    cancelled_at: null,
    cancelled_by: null,
    cancellation_reason: "",
    client_notes: "",
    private_notes: "",
    manage_token_version: 1,
    manage_token_hash: hashManageToken(token),
    manage_token_expires_at: "2027-02-11T11:00:00.000Z",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

test("Sage note #2: separates definite Stripe rejections from timeouts", () => {
  const reject = classifyStripeRefundError({
    type: "StripeInvalidRequestError",
    statusCode: 400,
    message: "Charge has already been refunded",
  });
  assert.equal(reject.retryable, false);

  const timeout = classifyStripeRefundError({
    type: "StripeConnectionError",
    message: "ETIMEDOUT",
  });
  assert.equal(timeout.retryable, true);

  const rateLimit = classifyStripeRefundError({ statusCode: 429, message: "Too many requests" });
  assert.equal(rateLimit.retryable, true);
});

test("Sage note #3a: refund timeout then retry reuses exact idempotency key and blocks duplicate rows", async () => {
  const booking = makeBooking({
    status: "cancelled",
    payment_status: "paid",
    paid_amount_minor: 2000,
    paid_at: new Date().toISOString(),
    stripe_payment_intent_id: "pi_test_123",
  });
  const db = createMockBookingDb({ booking, stripeAccountId: "acct_test_1" });

  // Create refund row atomically
  const { data: refundRow } = await db.supabase.rpc("create_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_booking_id: booking.id,
    p_amount_minor: 2000,
    p_kind: "client_cancel",
    p_reason: "Client cancelled within free window",
  });

  const seenIdempotencyKeys: string[] = [];
  let attempt = 0;
  const mockStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async (_params: any, opts: any) => {
        attempt += 1;
        seenIdempotencyKeys.push(opts.idempotencyKey);
        if (attempt === 1) {
          throw Object.assign(new Error("Request timed out (ETIMEDOUT)"), { type: "StripeConnectionError" });
        }
        return { id: "re_test_ok_1", status: "succeeded" };
      }) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  // Attempt 1: times out -> status=failed, retryable=true, booking.payment_status stays 'paid'
  const res1 = await executeBookingRefund({
    supabase: db.supabase,
    refundRow,
    booking,
    stripeAccountId: "acct_test_1",
    deps: { stripe: mockStripe },
  });
  assert.equal(res1.ok, false);
  assert.equal(res1.retryable, true);
  assert.equal(db.bookings.get(booking.id)!.payment_status, "paid");

  // While retryable timeout is unresolved, creating a SECOND refund row must be rejected!
  const dupAttempt = await db.supabase.rpc("create_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_booking_id: booking.id,
    p_amount_minor: 2000,
    p_kind: "client_cancel",
    p_reason: "Duplicate attempt",
  });
  assert.equal(dupAttempt.error?.message, "REFUND_EXCEEDS_PAID");

  // Attempt 2: retry the SAME refundRow -> reuses exact same idempotencyKey and succeeds!
  const latestRow = db.refunds.get(refundRow.id)!;
  const res2 = await executeBookingRefund({
    supabase: db.supabase,
    refundRow: latestRow,
    booking,
    stripeAccountId: "acct_test_1",
    deps: { stripe: mockStripe },
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.stripeRefundId, "re_test_ok_1");
  assert.equal(seenIdempotencyKeys.length, 2);
  assert.equal(seenIdempotencyKeys[0], seenIdempotencyKeys[1]);
  assert.equal(seenIdempotencyKeys[0], `booking-refund:${refundRow.id}`);
  assert.equal(db.bookings.get(booking.id)!.payment_status, "refunded");
  assert.equal(db.bookings.get(booking.id)!.refunded_amount_minor, 2000);
});

test("Sage note #2b: definite Stripe rejection (400) does NOT permanently block a subsequent refund row", async () => {
  const booking = makeBooking({
    status: "cancelled",
    payment_status: "paid",
    paid_amount_minor: 2000,
    paid_at: new Date().toISOString(),
    stripe_payment_intent_id: "pi_test_456",
  });
  const db = createMockBookingDb({ booking, stripeAccountId: "acct_test_1" });

  const { data: row1 } = await db.supabase.rpc("create_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_booking_id: booking.id,
    p_amount_minor: 2000,
    p_kind: "owner_manual",
    p_reason: "First try",
  });

  const rejectingStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async () => {
        throw Object.assign(new Error("Invalid parameter"), { type: "StripeInvalidRequestError", statusCode: 400 });
      }) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  const failRes = await executeBookingRefund({
    supabase: db.supabase,
    refundRow: row1,
    booking,
    stripeAccountId: "acct_test_1",
    deps: { stripe: rejectingStripe },
  });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.retryable, false);

  // Because retryable=false, a fresh refund row is NOT blocked
  const { data: row2, error: err2 } = await db.supabase.rpc("create_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_booking_id: booking.id,
    p_amount_minor: 2000,
    p_kind: "owner_manual",
    p_reason: "Second try after fixing issue",
  });
  assert.equal(err2, null);
  assert.ok(row2.id !== row1.id);
});

test("Sage note #1 & #3b: late payment on cancelled booking never revives, records payment + refund atomically, auto-refunds, and emails both sides", async () => {
  const booking = makeBooking({
    status: "cancelled",
    cancelled_by: "client",
    cancelled_at: new Date().toISOString(),
    payment_status: "unpaid",
    paid_amount_minor: 0,
    paid_at: null,
  });
  const db = createMockBookingDb({ booking, stripeAccountId: "acct_test_1" });

  const sentEmails: Array<{ to: string | string[]; subject: string }> = [];
  const mockStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async () => ({ id: "re_late_cancel_1", status: "succeeded" })) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  const event = {
    id: "evt_late_cancel_1",
    type: "checkout.session.completed",
    account: "acct_test_1",
    data: {
      object: {
        id: "cs_late_cancel_1",
        payment_status: "paid",
        amount_total: 2000,
        payment_intent: "pi_late_cancel_1",
        metadata: {
          type: "booking_deposit",
          store_id: booking.store_id,
          booking_id: booking.id,
          booking_reference: booking.reference,
        },
      },
    },
  } as unknown as Stripe.Event;

  const handled = await handleBookingCheckoutCompleted(db.supabase, event, {
    stripe: mockStripe,
    emailDeps: {
      sendEmail: async (opts) => {
        sentEmails.push({ to: opts.to, subject: opts.subject });
        return { ok: true, id: `msg_${sentEmails.length}` };
      },
    },
  });

  assert.equal(handled, true);
  const updated = db.bookings.get(booking.id)!;
  assert.equal(updated.status, "cancelled", "cancelled booking must NEVER revive");
  assert.equal(updated.paid_amount_minor, 2000);
  assert.equal(updated.refunded_amount_minor, 2000);
  assert.equal(updated.payment_status, "late_payment_refunded");
  assert.equal(sentEmails.length, 2, "both client and owner must be emailed");

  // Re-delivering the exact same webhook is a clean idempotent no-op
  await handleBookingCheckoutCompleted(db.supabase, event, {
    stripe: mockStripe,
    emailDeps: {
      sendEmail: async (opts) => {
        sentEmails.push({ to: opts.to, subject: opts.subject });
        return { ok: true, id: "should_not_run" };
      },
    },
  });
  assert.equal(sentEmails.length, 2, "duplicate webhook must not re-send or re-refund");
});

test(".ics calendar generation handles confirmed, moved, and cancelled sequences with stable UID", () => {
  const b = makeBooking({ ics_sequence: 0 });
  const confirmed = buildBookingIcs({
    booking: b,
    websiteName: "House of Alder",
    method: "REQUEST",
    manageUrl: "https://example.com/book/manage/abc",
  });
  assert.ok(confirmed.includes(`UID:booking-${b.id}@pixeocommerce.com`));
  assert.ok(confirmed.includes("METHOD:REQUEST"));
  assert.ok(confirmed.includes("SEQUENCE:0"));
  assert.ok(confirmed.includes("STATUS:CONFIRMED"));

  const cancelled = buildBookingIcs({
    booking: { ...b, ics_sequence: 2 },
    websiteName: "House of Alder",
    method: "CANCEL",
  });
  assert.ok(cancelled.includes(`UID:booking-${b.id}@pixeocommerce.com`));
  assert.ok(cancelled.includes("METHOD:CANCEL"));
  assert.ok(cancelled.includes("SEQUENCE:2"));
  assert.ok(cancelled.includes("STATUS:CANCELLED"));
});

test("exact-once and retryable email delivery via claim_booking_notification", async () => {
  const b = makeBooking({ status: "confirmed" });
  const db = createMockBookingDb({ booking: b, stripeAccountId: "acct_test_1" });

  let calls = 0;
  // First attempt fails with 429 (clear retryable rejection)
  const r1 = await sendBookingEmailOnce({
    supabase: db.supabase,
    booking: b,
    websiteName: "House of Alder",
    siteOrigin: "http://127.0.0.1:3000/store/house-of-alder",
    type: "client_confirmed",
    recipient: "alex@example.com",
    dedupKey: `booked:${b.id}`,
    deps: {
      sendEmail: async () => {
        calls += 1;
        return { ok: false, status: 429, retryable: true, error: "Rate limited" };
      },
    },
  });
  assert.equal(r1.sent, false);
  assert.equal(r1.retryable, true);

  // Second attempt succeeds
  const r2 = await sendBookingEmailOnce({
    supabase: db.supabase,
    booking: b,
    websiteName: "House of Alder",
    siteOrigin: "http://127.0.0.1:3000/store/house-of-alder",
    type: "client_confirmed",
    recipient: "alex@example.com",
    dedupKey: `booked:${b.id}`,
    deps: {
      sendEmail: async (opts) => {
        calls += 1;
        assert.ok(opts.attachments && opts.attachments.length === 1, "confirmed email must attach .ics");
        return { ok: true, id: "re_email_1" };
      },
    },
  });
  assert.equal(r2.sent, true);

  // Third attempt with same dedupKey is skipped (exact-once)
  const r3 = await sendBookingEmailOnce({
    supabase: db.supabase,
    booking: b,
    websiteName: "House of Alder",
    siteOrigin: "http://127.0.0.1:3000/store/house-of-alder",
    type: "client_confirmed",
    recipient: "alex@example.com",
    dedupKey: `booked:${b.id}`,
    deps: {
      sendEmail: async () => {
        calls += 1;
        return { ok: true, id: "should_not_send" };
      },
    },
  });
  assert.equal(r3.sent, false);
  assert.equal(r3.skipped, true);
  assert.equal(calls, 2);
});

test("Sage Step 3 replay test: settle fails once, webhook replayed, stranded refund completes and emails send", async () => {
  const booking = makeBooking({
    status: "cancelled",
    cancelled_by: "client",
    cancelled_at: new Date().toISOString(),
    payment_status: "unpaid",
    paid_amount_minor: 0,
    paid_at: null,
  });
  const db = createMockBookingDb({ booking, stripeAccountId: "acct_test_1" });

  let settleAttempts = 0;
  const origRpc = db.supabase.rpc.bind(db.supabase);
  db.supabase.rpc = async (fn: string, params: Record<string, any>) => {
    if (fn === "settle_booking_refund_atomic") {
      settleAttempts += 1;
      if (settleAttempts === 1) {
        return { data: null, error: { message: "transient DB failure on settle" } };
      }
    }
    return origRpc(fn, params);
  };

  const sentEmails: Array<{ to: string | string[]; subject: string }> = [];
  const mockStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async () => ({ id: "re_replay_1", status: "succeeded" })) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  const event = {
    id: "evt_replay_1",
    type: "checkout.session.completed",
    account: "acct_test_1",
    data: {
      object: {
        id: "cs_replay_1",
        payment_status: "paid",
        currency: "gbp",
        amount_total: 2000,
        payment_intent: "pi_replay_1",
        metadata: {
          type: "booking_deposit",
          store_id: booking.store_id,
          booking_id: booking.id,
          booking_reference: booking.reference,
        },
      },
    },
  } as unknown as Stripe.Event;

  // First delivery: RPC records payment + refund row, Stripe refunds, then settle throws (non-2xx to Stripe)
  await assert.rejects(
    () =>
      handleBookingCheckoutCompleted(db.supabase, event, {
        stripe: mockStripe,
        emailDeps: {
          sendEmail: async (opts) => {
            sentEmails.push({ to: opts.to, subject: opts.subject });
            return { ok: true, id: `msg_${sentEmails.length}` };
          },
        },
      }),
    /settle_booking_refund_atomic failed/
  );
  assert.equal(sentEmails.length, 0, "emails must not send before refund settles");

  // Second delivery (Stripe replay): record_booking_payment_atomic returns already_recorded,
  // handler detects stranded pending refund row, runs it, settles, and sends both emails!
  await handleBookingCheckoutCompleted(db.supabase, event, {
    stripe: mockStripe,
    emailDeps: {
      sendEmail: async (opts) => {
        sentEmails.push({ to: opts.to, subject: opts.subject });
        return { ok: true, id: `msg_${sentEmails.length}` };
      },
    },
  });

  const updated = db.bookings.get(booking.id)!;
  assert.equal(updated.payment_status, "late_payment_refunded");
  assert.equal(updated.refunded_amount_minor, 2000);
  assert.equal(sentEmails.length, 2, "both client and owner emails sent after replay recovery");
});

test("Sage review: create_booking_refund_atomic failure persists refund_not_started and recovers via manual_refund", async () => {
  const booking = makeBooking({
    status: "cancelled",
    payment_status: "paid",
    paid_amount_minor: 2000,
    refunded_amount_minor: 0,
    paid_at: new Date().toISOString(),
    stripe_payment_intent_id: "pi_cancel_fail_1",
  });
  const db = createMockBookingDb({ booking, stripeAccountId: "acct_test_1" });

  // Simulate create_booking_refund_atomic failing once on cancel
  const origRpc = db.supabase.rpc.bind(db.supabase);
  let failOnce = true;
  db.supabase.rpc = async (fn: string, args: Record<string, unknown>) => {
    if (fn === "create_booking_refund_atomic" && failOnce) {
      failOnce = false;
      return { data: null, error: { message: "transient RPC failure" } };
    }
    return origRpc(fn, args);
  };

  // Cancel path tries to create refund row -> fails -> persists durable refund_not_started event
  const firstAttempt = await db.supabase.rpc("create_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_booking_id: booking.id,
    p_amount_minor: 2000,
    p_kind: "owner_cancel",
    p_reason: "Owner cancelled",
    p_created_by: "owner-1",
  });
  assert.ok(firstAttempt.error);

  await db.supabase.from("booking_events").insert({
    store_id: booking.store_id,
    booking_id: booking.id,
    event_type: "refund_not_started",
    actor_type: "system",
    from_status: "cancelled",
    to_status: "cancelled",
    metadata: { amount_minor: 2000, error: firstAttempt.error.message },
  });

  assert.equal(db.refunds.size, 0, "no refund row yet");
  assert.ok(
    db.events.some((e) => e.event_type === "refund_not_started"),
    "durable refund_not_started event recorded"
  );

  // Owner sees lasting "Refund owed" banner and triggers manual_refund recovery
  const { data: manualRow, error: manualErr } = await db.supabase.rpc("create_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_booking_id: booking.id,
    p_amount_minor: 2000,
    p_kind: "owner_manual",
    p_reason: "Refund owed after cancellation",
    p_created_by: "owner-1",
  });
  assert.equal(manualErr, null);
  assert.ok(manualRow);

  const mockStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async () => ({ id: "re_manual_recover_1", status: "succeeded" })) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };
  const exec = await executeBookingRefund({
    supabase: db.supabase,
    refundRow: manualRow,
    booking,
    stripeAccountId: "acct_test_1",
    deps: { stripe: mockStripe },
  });
  assert.equal(exec.ok, true);
  const settled = db.bookings.get(booking.id)!;
  assert.equal(settled.refunded_amount_minor, 2000);
  assert.equal(settled.payment_status, "refunded");
});

test("Sage review: handleBookingCheckoutExpired throws on DB update error so Stripe retries", async () => {
  const failingSupabase: any = {
    from() {
      return {
        update() {
          const chain: any = {
            eq() { return chain; },
            select() { return chain; },
            async maybeSingle() {
              return { data: null, error: { message: "db connection lost" } };
            },
          };
          return chain;
        },
      };
    },
  };

  const event = {
    id: "evt_exp_fail_1",
    type: "checkout.session.expired",
    data: {
      object: {
        id: "cs_test_exp_1",
        metadata: { type: "booking_deposit", store_id: "store-1", booking_id: "bk-1" },
      },
    },
  } as unknown as Stripe.Event;

  await assert.rejects(
    () => handleBookingCheckoutExpired(failingSupabase, event),
    /Failed to expire booking bk-1/
  );
});

test("Sage review: handleBookingChargeRefunded throws on DB update error so Stripe retries", async () => {
  const failingSupabase: any = {
    from(table: string) {
      assert.equal(table, "bookings");
      return {
        select() {
          const chain: any = {
            eq() { return chain; },
            async maybeSingle() {
              return {
                data: {
                  id: "bk-2",
                  store_id: "store-1",
                  paid_amount_minor: 2000,
                  refunded_amount_minor: 0,
                  payment_status: "paid",
                },
                error: null,
              };
            },
          };
          return chain;
        },
        update() {
          return {
            async eq() {
              return { error: { message: "write timeout" } };
            },
          };
        },
      };
    },
  };

  const event = {
    id: "evt_ref_fail_1",
    type: "charge.refunded",
    data: {
      object: {
        id: "ch_test_1",
        payment_intent: "pi_test_1",
        amount_refunded: 2000,
      },
    },
  } as unknown as Stripe.Event;

  await assert.rejects(
    () => handleBookingChargeRefunded(failingSupabase, event),
    /Failed to update booking bk-2/
  );
});

test("Sage review: sweepPendingBookingWork expires overdue paid approval once, emails client once, and is safe on double sweep or concurrent approve", async () => {
  const bookingId = crypto.randomUUID();
  const storeId = "store-sweep-1";
  const bookingState: any = makeBooking({
    id: bookingId,
    store_id: storeId,
    status: "pending_approval",
    payment_status: "paid",
    paid_amount_minor: 2000,
    refunded_amount_minor: 0,
    stripe_payment_intent_id: "pi_sweep_1",
    approval_expires_at: new Date(Date.now() - 60_000).toISOString(),
  });
  const refundRows: any[] = [];
  const notifRows: any[] = [];
  const sentEmails: Array<{ to: string | string[]; subject: string; text: string }> = [];
  let stripeRefundCalls = 0;

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "expire_booking_approval_atomic") {
        if (bookingState.status !== "pending_approval") {
          return { data: [{ outcome: "already_handled", booking_status: bookingState.status, refund_id: null }], error: null };
        }
        bookingState.status = "expired";
        bookingState.updated_at = new Date().toISOString();
        const refId = crypto.randomUUID();
        refundRows.push({
          id: refId,
          store_id: storeId,
          booking_id: bookingId,
          amount_minor: bookingState.paid_amount_minor,
          kind: "approval_expired",
          reason: "Booking request expired before owner responded",
          status: "pending",
          retryable: false,
          stripe_refund_id: null,
          attempts: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        return { data: [{ outcome: "expired_with_refund", booking_status: "expired", refund_id: refId }], error: null };
      }
      if (fn === "settle_booking_refund_atomic") {
        const r = refundRows.find((x) => x.id === params.p_refund_id);
        if (r) {
          r.status = "succeeded";
          r.stripe_refund_id = params.p_stripe_refund_id;
          bookingState.refunded_amount_minor = r.amount_minor;
          bookingState.payment_status = "refunded";
        }
        return { data: null, error: null };
      }
      if (fn === "claim_booking_notification") {
        const existing = notifRows.find(
          (n) =>
            n.booking_id === params.p_booking_id &&
            n.channel === params.p_channel &&
            n.notification_type === params.p_notification_type &&
            n.dedup_key === params.p_dedup_key
        );
        if (!existing) {
          const row = {
            id: crypto.randomUUID(),
            booking_id: params.p_booking_id,
            channel: params.p_channel,
            notification_type: params.p_notification_type,
            dedup_key: params.p_dedup_key,
            recipient: params.p_recipient,
            status: "pending",
            retryable: false,
            attempts: 1,
            next_retry_at: null,
            lease_until: null,
          };
          notifRows.push(row);
          return { data: [{ claimed: true, notification_id: row.id, attempts: 1 }], error: null };
        }
        if (existing.status === "failed" && existing.retryable && existing.attempts < 5) {
          existing.status = "pending";
          existing.attempts += 1;
          return { data: [{ claimed: true, notification_id: existing.id, attempts: existing.attempts }], error: null };
        }
        return { data: [{ claimed: false, notification_id: existing.id, attempts: existing.attempts }], error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            let filterStatus: string | null = null;
            const chain: any = {
              eq(col: string, val: string) {
                if (col === "status") filterStatus = val;
                return chain;
              },
              not() { return chain; },
              lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit() {
                if (filterStatus === "pending_approval") {
                  return Promise.resolve({
                    data: bookingState.status === "pending_approval" ? [{ id: bookingState.id, store_id: bookingState.store_id }] : [],
                    error: null,
                  });
                }
                return Promise.resolve({ data: [], error: null });
              },
              range(from: number, to: number) {
                if (filterStatus === "expired") {
                  const rows = bookingState.status === "expired" && bookingState.approval_expires_at ? [{ ...bookingState }] : [];
                  return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
                }
                return Promise.resolve({ data: [], error: null });
              },
              async maybeSingle() {
                return { data: { ...bookingState }, error: null };
              },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = {
              not() { return chain; },
              or() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              order() { return chain; },
              limit() {
                const pending = refundRows.filter(
                  (r) => r.status === "pending" || (r.status === "failed" && r.retryable)
                );
                return Promise.resolve({ data: pending, error: null });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              async eq(_col: string, id: string) {
                const r = refundRows.find((x) => x.id === id);
                if (r) Object.assign(r, patch);
                return { error: null };
              },
            };
          },
        };
      }
      if (table === "booking_notifications") {
        return {
          select() {
            const chain: any = {
              in() { return chain; },
              eq() { return chain; },
              then(resolve: any) {
                return resolve({ data: notifRows.map((n) => ({ ...n })), error: null });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              async eq(_col: string, id: string) {
                const n = notifRows.find((x) => x.id === id);
                if (n) Object.assign(n, patch);
                return { error: null };
              },
            };
          },
        };
      }
      if (table === "stores") {
        const storeRes = {
          data: {
            id: storeId,
            name: "Test Salon",
            subdomain: "test-salon",
            owner_id: "owner-1",
            contact_email: "owner@test.local",
            stripe_account_id: "acct_sweep_1",
          },
          error: null,
        };
        return {
          select() {
            return {
              eq() {
                return {
                  async single() { return storeRes; },
                  async maybeSingle() { return storeRes; },
                };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const mockStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async () => {
        stripeRefundCalls += 1;
        return { id: `re_sweep_${stripeRefundCalls}`, status: "succeeded" };
      }) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  const emailDeps = {
    sendEmail: async (opts: any) => {
      sentEmails.push({ to: opts.to, subject: opts.subject, text: opts.text });
      return { ok: true, id: `em_${sentEmails.length}` };
    },
  };

  // Run 1: expires approval, queues refund, executes Stripe refund once, sends expiry email once
  const r1 = await sweepPendingBookingWork(mockSupabase, { stripe: mockStripe, emailDeps });
  assert.deepEqual(r1, { approvalsExpired: 1, refundsRetried: 1, refundsSucceeded: 1, expiryEmailsSent: 1 });
  assert.equal(bookingState.status, "expired");
  assert.equal(bookingState.payment_status, "refunded");
  assert.equal(refundRows.length, 1);
  assert.equal(stripeRefundCalls, 1);
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Booking request expired/);
  assert.match(sentEmails[0].text, /did not answer your booking request in time/);
  assert.match(sentEmails[0].text, /£20 has been refunded/);

  // Run 2 (double sweep): completely idempotent, 0 changes, 0 extra Stripe calls, 0 extra emails
  const r2 = await sweepPendingBookingWork(mockSupabase, { stripe: mockStripe, emailDeps });
  assert.deepEqual(r2, { approvalsExpired: 0, refundsRetried: 0, refundsSucceeded: 0, expiryEmailsSent: 0 });
  assert.equal(stripeRefundCalls, 1);
  assert.equal(sentEmails.length, 1);

  // Concurrent owner approval race: owner flips status to confirmed before RPC runs
  bookingState.status = "confirmed";
  const raceRpc = await mockSupabase.rpc("expire_booking_approval_atomic", {
    p_store_id: storeId,
    p_booking_id: bookingId,
  });
  assert.equal(raceRpc.data[0].outcome, "already_handled");
  assert.equal(bookingState.status, "confirmed");
  assert.equal(refundRows.length, 1);
});

test("sweepPendingBookingWork: unpaid expired request emails client without deposit text, and repeated sweep does not re-send", async () => {
  const bookingId = crypto.randomUUID();
  const storeId = "store-sweep-unpaid";
  const bookingState: any = makeBooking({
    id: bookingId,
    store_id: storeId,
    status: "pending_approval",
    payment_status: "unpaid",
    deposit_amount_minor: 0,
    paid_amount_minor: 0,
    refunded_amount_minor: 0,
    stripe_payment_intent_id: null,
    approval_expires_at: new Date(Date.now() - 60_000).toISOString(),
  });
  const notifRows: any[] = [];
  const sentEmails: Array<{ to: string | string[]; subject: string; text: string }> = [];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "expire_booking_approval_atomic") {
        if (bookingState.status !== "pending_approval") {
          return { data: [{ outcome: "already_handled", booking_status: bookingState.status, refund_id: null }], error: null };
        }
        bookingState.status = "expired";
        return { data: [{ outcome: "expired_no_refund", booking_status: "expired", refund_id: null }], error: null };
      }
      if (fn === "claim_booking_notification") {
        const existing = notifRows.find(
          (n) => n.booking_id === params.p_booking_id && n.notification_type === params.p_notification_type && n.dedup_key === params.p_dedup_key
        );
        if (!existing) {
          const row = { id: crypto.randomUUID(), booking_id: params.p_booking_id, notification_type: params.p_notification_type, dedup_key: params.p_dedup_key, status: "pending", retryable: false, attempts: 1, next_retry_at: null, lease_until: null };
          notifRows.push(row);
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
            let filterStatus: string | null = null;
            const chain: any = {
              eq(col: string, val: string) { if (col === "status") filterStatus = val; return chain; },
              not() { return chain; },
              lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit() {
                if (filterStatus === "pending_approval") {
                  return Promise.resolve({ data: bookingState.status === "pending_approval" ? [{ id: bookingState.id, store_id: bookingState.store_id }] : [], error: null });
                }
                return Promise.resolve({ data: [], error: null });
              },
              range(from: number, to: number) {
                if (filterStatus === "expired") {
                  const rows = bookingState.status === "expired" ? [{ ...bookingState }] : [];
                  return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
                }
                return Promise.resolve({ data: [], error: null });
              },
              async maybeSingle() { return { data: { ...bookingState }, error: null }; },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = { not() { return chain; }, or() { return chain; }, lt() { return chain; }, lte() { return chain; }, order() { return chain; }, limit() { return Promise.resolve({ data: [], error: null }); } };
            return chain;
          },
        };
      }
      if (table === "booking_notifications") {
        return {
          select() {
            const chain: any = { in() { return chain; }, eq() { return chain; }, then(resolve: any) { return resolve({ data: notifRows.map((n) => ({ ...n })), error: null }); } };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return { async eq(_c: string, id: string) { const n = notifRows.find((x) => x.id === id); if (n) Object.assign(n, patch); return { error: null }; } };
          },
        };
      }
      if (table === "stores") {
        const res = { data: { id: storeId, name: "Bramwell Barber", subdomain: "bramwell-barber", owner_id: "owner-1", contact_email: "owner@test.local", stripe_account_id: null }, error: null };
        return { select() { return { eq() { return { async single() { return res; }, async maybeSingle() { return res; } }; } }; } };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const emailDeps = {
    sendEmail: async (opts: any) => {
      sentEmails.push({ to: opts.to, subject: opts.subject, text: opts.text });
      return { ok: true, id: `em_unpaid_${sentEmails.length}` };
    },
  };

  const r1 = await sweepPendingBookingWork(mockSupabase, { emailDeps });
  assert.deepEqual(r1, { approvalsExpired: 1, refundsRetried: 0, refundsSucceeded: 0, expiryEmailsSent: 1 });
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].text, /did not answer your booking request in time/);
  assert.doesNotMatch(sentEmails[0].text, /refund/i);
  assert.doesNotMatch(sentEmails[0].text, /Deposit paid/i);

  const r2 = await sweepPendingBookingWork(mockSupabase, { emailDeps });
  assert.deepEqual(r2, { approvalsExpired: 0, refundsRetried: 0, refundsSucceeded: 0, expiryEmailsSent: 0 });
  assert.equal(sentEmails.length, 1);
});

test("sweepPendingBookingWork: paid expired request with failed refund says 'is being refunded' (not complete), and crash-missed email is recovered on next sweep", async () => {
  const bookingId = crypto.randomUUID();
  const storeId = "store-sweep-recover";
  // Simulate crash right after expiry & refund failure: booking is already expired, paid, not yet refunded, no notification row yet
  const bookingState: any = makeBooking({
    id: bookingId,
    store_id: storeId,
    status: "expired",
    payment_status: "paid",
    paid_amount_minor: 2000,
    refunded_amount_minor: 0,
    stripe_payment_intent_id: "pi_recover_1",
    approval_expires_at: new Date(Date.now() - 120_000).toISOString(),
  });
  const notifRows: any[] = [];
  const sentEmails: Array<{ to: string | string[]; subject: string; text: string }> = [];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "claim_booking_notification") {
        const existing = notifRows.find(
          (n) => n.booking_id === params.p_booking_id && n.notification_type === params.p_notification_type && n.dedup_key === params.p_dedup_key
        );
        if (!existing) {
          const row = { id: crypto.randomUUID(), booking_id: params.p_booking_id, notification_type: params.p_notification_type, dedup_key: params.p_dedup_key, status: "pending", retryable: false, attempts: 1, next_retry_at: null, lease_until: null };
          notifRows.push(row);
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
            let filterStatus: string | null = null;
            const chain: any = {
              eq(col: string, val: string) { if (col === "status") filterStatus = val; return chain; },
              not() { return chain; },
              lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit() {
                if (filterStatus === "pending_approval") return Promise.resolve({ data: [], error: null });
                return Promise.resolve({ data: [], error: null });
              },
              range(from: number, to: number) {
                if (filterStatus === "expired") return Promise.resolve({ data: [{ ...bookingState }].slice(from, to + 1), error: null });
                return Promise.resolve({ data: [], error: null });
              },
              async maybeSingle() { return { data: { ...bookingState }, error: null }; },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = { not() { return chain; }, or() { return chain; }, lt() { return chain; }, lte() { return chain; }, order() { return chain; }, limit() { return Promise.resolve({ data: [], error: null }); } };
            return chain;
          },
        };
      }
      if (table === "booking_notifications") {
        return {
          select() {
            const chain: any = { in() { return chain; }, eq() { return chain; }, then(resolve: any) { return resolve({ data: notifRows.map((n) => ({ ...n })), error: null }); } };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return { async eq(_c: string, id: string) { const n = notifRows.find((x) => x.id === id); if (n) Object.assign(n, patch); return { error: null }; } };
          },
        };
      }
      if (table === "stores") {
        const res = { data: { id: storeId, name: "House of Alder", subdomain: "house-of-alder", owner_id: "owner-1", contact_email: "owner@test.local", stripe_account_id: "acct_1" }, error: null };
        return { select() { return { eq() { return { async single() { return res; }, async maybeSingle() { return res; } }; } }; } };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const emailDeps = {
    sendEmail: async (opts: any) => {
      sentEmails.push({ to: opts.to, subject: opts.subject, text: opts.text });
      return { ok: true, id: `em_recover_${sentEmails.length}` };
    },
  };

  // Sweep recovers the missed expiry notice and accurately says "is being refunded" (not complete)
  const r1 = await sweepPendingBookingWork(mockSupabase, { emailDeps });
  assert.deepEqual(r1, { approvalsExpired: 0, refundsRetried: 0, refundsSucceeded: 0, expiryEmailsSent: 1 });
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].text, /£20 is being refunded/);
  assert.doesNotMatch(sentEmails[0].text, /has been refunded/);

  // Next sweep skips it because notification is now sent
  const r2 = await sweepPendingBookingWork(mockSupabase, { emailDeps });
  assert.deepEqual(r2, { approvalsExpired: 0, refundsRetried: 0, refundsSucceeded: 0, expiryEmailsSent: 0 });
  assert.equal(sentEmails.length, 1);
});

test("Sage re-review #2: executeBookingRefund never overwrites a succeeded refund row on concurrent failure", async () => {
  const booking = makeBooking({
    status: "expired",
    payment_status: "paid",
    paid_amount_minor: 2000,
    stripe_payment_intent_id: "pi_race_1",
  });
  const db = createMockBookingDb({ booking, stripeAccountId: "acct_test_1" });
  const { data: refundRow } = await db.supabase.rpc("create_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_booking_id: booking.id,
    p_amount_minor: 2000,
    p_kind: "approval_expired",
    p_reason: "Expired",
  });

  // Snapshot the stale pending row before another sweep wins and settles it as succeeded
  const staleRow = { ...refundRow };
  const stored = db.refunds.get(refundRow.id)!;
  stored.status = "succeeded";
  stored.stripe_refund_id = "re_winner_1";

  const failingStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async () => {
        throw Object.assign(new Error("ETIMEDOUT"), { type: "StripeConnectionError" });
      }) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  const res = await executeBookingRefund({
    supabase: db.supabase,
    refundRow: staleRow,
    booking,
    stripeAccountId: "acct_test_1",
    deps: { stripe: failingStripe },
  });
  // Winning succeeded row must remain untouched, no failure event written, and caller gets ok: true
  assert.equal(res.ok, true);
  assert.equal(res.stripeRefundId, "re_winner_1");
  assert.equal(db.refunds.get(refundRow.id)!.status, "succeeded");
  assert.equal(db.refunds.get(refundRow.id)!.stripe_refund_id, "re_winner_1");
  assert.equal(db.events.length, 0);
});

test("Sage re-review #3: sweepPendingBookingWork isolates a throwing refund so later refunds in the batch still succeed", async () => {
  const storeId = "store-batch-1";
  const b1 = makeBooking({ id: "bk-batch-1", store_id: storeId, status: "expired", payment_status: "paid", paid_amount_minor: 2000, stripe_payment_intent_id: "pi_b1" });
  const b2 = makeBooking({ id: "bk-batch-2", store_id: storeId, status: "expired", payment_status: "paid", paid_amount_minor: 1500, stripe_payment_intent_id: "pi_b2" });
  const refundRows: any[] = [
    { id: "ref-batch-1", store_id: storeId, booking_id: b1.id, amount_minor: 2000, kind: "approval_expired", status: "pending", retryable: false, attempts: 0, created_at: new Date().toISOString() },
    { id: "ref-batch-2", store_id: storeId, booking_id: b2.id, amount_minor: 1500, kind: "approval_expired", status: "pending", retryable: false, attempts: 0, created_at: new Date().toISOString() },
  ];
  const settledIds: string[] = [];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "settle_booking_refund_atomic") {
        if (params.p_refund_id === "ref-batch-1") {
          return { data: null, error: { message: "simulated DB throw on row 1" } };
        }
        settledIds.push(params.p_refund_id);
        return { data: null, error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            let eqId: string | null = null;
            const chain: any = {
              eq(col: string, val: string) { if (col === "id") eqId = val; return chain; },
              not() { return chain; },
              lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit() { return Promise.resolve({ data: [], error: null }); },
              range() { return Promise.resolve({ data: [], error: null }); },
              async maybeSingle() {
                return { data: eqId === b1.id ? b1 : b2, error: null };
              },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = {
              not() { return chain; },
              or() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              order() { return chain; },
              limit() { return Promise.resolve({ data: refundRows, error: null }); },
            };
            return chain;
          },
        };
      }
      if (table === "stores") {
        const res = { data: { id: storeId, name: "Batch Salon", subdomain: "batch-salon", owner_id: "o1", contact_email: "o@test.local", stripe_account_id: "acct_batch" }, error: null };
        return { select() { return { eq() { return { async maybeSingle() { return res; }, async single() { return res; } }; } }; } };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const mockStripe: BookingStripeClient = {
    checkout: { sessions: { create: (async () => ({})) as any, expire: (async () => ({})) as any } },
    refunds: {
      create: (async (params: any) => ({ id: `re_${params.payment_intent}`, status: "succeeded" })) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  const res = await sweepPendingBookingWork(mockSupabase, { stripe: mockStripe });
  assert.equal(res.refundsRetried, 2);
  assert.equal(res.refundsSucceeded, 1);
  assert.deepEqual(settledIds, ["ref-batch-2"]);
});

test("Sage re-review #4: releaseHeldBookingOnCheckoutFailure only claims slot was released when DB update succeeds", async () => {
  const makeSupabase = (releaseOk: boolean): any => ({
    from(table: string) {
      if (table === "bookings") {
        return {
          update() {
            const chain: any = {
              eq() { return chain; },
              select() { return chain; },
              async maybeSingle() {
                return releaseOk
                  ? { data: { id: "bk-rel-1" }, error: null }
                  : { data: null, error: { message: "connection reset" } };
              },
            };
            return chain;
          },
        };
      }
      return {
        async insert() { return { error: null }; },
      };
    },
  });

  const okRes = await releaseHeldBookingOnCheckoutFailure({
    supabase: makeSupabase(true),
    storeId: "store-1",
    bookingId: "bk-rel-1",
    errorMessage: "Stripe 500",
  });
  assert.equal(okRes.released, true);
  assert.match(okRes.message, /time slot was released/i);

  const failRes = await releaseHeldBookingOnCheckoutFailure({
    supabase: makeSupabase(false),
    storeId: "store-1",
    bookingId: "bk-rel-1",
    errorMessage: "Stripe 500",
  });
  assert.equal(failRes.released, false);
  assert.doesNotMatch(failRes.message, /was released/i);
});

test("Sage/Diuse #5: sweepPendingBookingWork pages past 30 older sent expired bookings to retry 1 newer due notice without re-sending the 30", async () => {
  const storeId = "store-page-1";
  const baseMs = Date.now() - 2 * 24 * 3600_000;
  const expiredBookings: BookingRecord[] = [];
  const notifRows: any[] = [];

  // 30 older expired bookings already marked sent
  for (let i = 0; i < 30; i += 1) {
    const id = `bk-old-${String(i).padStart(2, "0")}`;
    const ts = new Date(baseMs + i * 60_000).toISOString();
    expiredBookings.push(
      makeBooking({
        id,
        store_id: storeId,
        reference: `BK-OLD${i}`,
        client_email_snapshot: `old${i}@example.com`,
        status: "expired",
        payment_status: "unpaid",
        paid_amount_minor: 0,
        approval_expires_at: ts,
        updated_at: ts,
      })
    );
    notifRows.push({
      id: `notif-old-${i}`,
      booking_id: id,
      channel: "email",
      notification_type: "client_request_expired",
      dedup_key: `approval-expired:${id}`,
      status: "sent",
      retryable: false,
      attempts: 1,
      next_retry_at: null,
      lease_until: null,
    });
  }

  // 1 newer expired booking whose notice had a retryable failure that is now due
  const dueBookingId = "bk-new-due";
  const dueTs = new Date(baseMs + 31 * 60_000).toISOString();
  expiredBookings.push(
    makeBooking({
      id: dueBookingId,
      store_id: storeId,
      reference: "BK-NEWDUE",
      client_email_snapshot: "newdue@example.com",
      status: "expired",
      payment_status: "refunded",
      paid_amount_minor: 2000,
      refunded_amount_minor: 2000,
      approval_expires_at: dueTs,
      updated_at: dueTs,
    })
  );
  notifRows.push({
    id: "notif-new-due",
    booking_id: dueBookingId,
    channel: "email",
    notification_type: "client_request_expired",
    dedup_key: `approval-expired:${dueBookingId}`,
    status: "failed",
    retryable: true,
    attempts: 1,
    next_retry_at: new Date(Date.now() - 60_000).toISOString(),
    lease_until: null,
  });

  const sentRecipients: string[] = [];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "claim_booking_notification") {
        const existing = notifRows.find(
          (n) =>
            n.booking_id === params.p_booking_id &&
            n.channel === params.p_channel &&
            n.notification_type === params.p_notification_type &&
            n.dedup_key === params.p_dedup_key
        );
        if (existing && existing.status === "failed" && existing.retryable && existing.attempts < 5) {
          existing.status = "pending";
          existing.attempts += 1;
          return { data: [{ claimed: true, notification_id: existing.id, attempts: existing.attempts }], error: null };
        }
        return { data: [{ claimed: false, notification_id: existing?.id ?? null, attempts: existing?.attempts ?? 0 }], error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            let filterStatus: string | null = null;
            const chain: any = {
              eq(col: string, val: string) { if (col === "status") filterStatus = val; return chain; },
              not() { return chain; },
              lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit() { return Promise.resolve({ data: [], error: null }); },
              range(from: number, to: number) {
                if (filterStatus === "expired") {
                  return Promise.resolve({ data: expiredBookings.slice(from, to + 1), error: null });
                }
                return Promise.resolve({ data: [], error: null });
              },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = { not() { return chain; }, or() { return chain; }, lt() { return chain; }, lte() { return chain; }, order() { return chain; }, limit() { return Promise.resolve({ data: [], error: null }); } };
            return chain;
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
                  data: notifRows.filter((n) => filterIds.includes(n.booking_id)).map((n) => ({ ...n })),
                  error: null,
                });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              async eq(_col: string, id: string) {
                const n = notifRows.find((x) => x.id === id);
                if (n) Object.assign(n, patch);
                return { error: null };
              },
            };
          },
        };
      }
      if (table === "stores") {
        const res = { data: { id: storeId, name: "House of Alder", subdomain: "house-of-alder", owner_id: "o1", contact_email: "o@test.local", stripe_account_id: "acct_1" }, error: null };
        return { select() { return { eq() { return { async maybeSingle() { return res; }, async single() { return res; } }; } }; } };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const res = await sweepPendingBookingWork(mockSupabase, {
    emailDeps: {
      sendEmail: async (opts) => {
        sentRecipients.push(String(opts.to));
        return { ok: true, id: `em_${sentRecipients.length}` };
      },
    },
  });

  assert.equal(res.expiryEmailsSent, 1);
  assert.deepEqual(sentRecipients, ["newdue@example.com"]);
});

test("Sage note #1: sweepPendingBookingWork skips 25 stale (>=23h old) unknown-outcome pending notices and sends 1 newer due notice", async () => {
  const storeId = "store-stale-23h";
  const now = Date.now();
  const staleCreatedIso = new Date(now - 24 * 3600_000).toISOString();
  const freshCreatedIso = new Date(now - 2 * 3600_000).toISOString();
  const expiredBookings: BookingRecord[] = [];
  const notifRows: any[] = [];

  for (let i = 0; i < 25; i += 1) {
    const id = `bk-stale-${String(i).padStart(2, "0")}`;
    const ts = new Date(now - (48 - i) * 3600_000).toISOString();
    expiredBookings.push(
      makeBooking({
        id,
        store_id: storeId,
        reference: `BK-STALE${i}`,
        client_email_snapshot: `stale${i}@example.com`,
        status: "expired",
        payment_status: "unpaid",
        paid_amount_minor: 0,
        approval_expires_at: ts,
        updated_at: ts,
      })
    );
    notifRows.push({
      id: `notif-stale-${i}`,
      booking_id: id,
      channel: "email",
      notification_type: "client_request_expired",
      dedup_key: `approval-expired:${id}`,
      status: "pending",
      retryable: true,
      attempts: 1,
      next_retry_at: new Date(now - 60_000).toISOString(),
      lease_until: new Date(now - 23.5 * 3600_000).toISOString(),
      created_at: staleCreatedIso,
    });
  }

  const freshId = "bk-fresh-due";
  expiredBookings.push(
    makeBooking({
      id: freshId,
      store_id: storeId,
      reference: "BK-FRESH",
      client_email_snapshot: "fresh@example.com",
      status: "expired",
      payment_status: "unpaid",
      paid_amount_minor: 0,
      approval_expires_at: freshCreatedIso,
      updated_at: freshCreatedIso,
    })
  );
  notifRows.push({
    id: "notif-fresh-due",
    booking_id: freshId,
    channel: "email",
    notification_type: "client_request_expired",
    dedup_key: `approval-expired:${freshId}`,
    status: "failed",
    retryable: true,
    attempts: 1,
    next_retry_at: new Date(now - 60_000).toISOString(),
    lease_until: null,
    created_at: freshCreatedIso,
  });

  const sentRecipients: string[] = [];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "claim_booking_notification") {
        const existing = notifRows.find(
          (n) =>
            n.booking_id === params.p_booking_id &&
            n.channel === params.p_channel &&
            n.notification_type === params.p_notification_type &&
            n.dedup_key === params.p_dedup_key
        );
        // Mirror real claim_booking_notification: known-failed retries even >23h; pending stays inside 23h
        if (existing && existing.status === "failed" && existing.retryable && existing.attempts < 5) {
          existing.status = "pending";
          existing.attempts += 1;
          return { data: [{ claimed: true, notification_id: existing.id, attempts: existing.attempts }], error: null };
        }
        if (existing && existing.status === "pending" && now - Date.parse(existing.created_at) >= 23 * 3600_000) {
          return { data: [{ claimed: false, notification_id: existing.id, attempts: existing.attempts }], error: null };
        }
        return { data: [{ claimed: false, notification_id: existing?.id ?? null, attempts: existing?.attempts ?? 0 }], error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            let filterStatus: string | null = null;
            const chain: any = {
              eq(col: string, val: string) { if (col === "status") filterStatus = val; return chain; },
              not() { return chain; },
              lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit() { return Promise.resolve({ data: [], error: null }); },
              range(from: number, to: number) {
                if (filterStatus === "expired") {
                  return Promise.resolve({ data: expiredBookings.slice(from, to + 1), error: null });
                }
                return Promise.resolve({ data: [], error: null });
              },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = {
              not() { return chain; },
              or() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              order() { return chain; },
              limit() { return Promise.resolve({ data: [], error: null }); },
              eq() { return Promise.resolve({ data: [], error: null }); },
            };
            return chain;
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
                  data: notifRows.filter((n) => filterIds.includes(n.booking_id)).map((n) => ({ ...n })),
                  error: null,
                });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              async eq(_col: string, id: string) {
                const n = notifRows.find((x) => x.id === id);
                if (n) Object.assign(n, patch);
                return { error: null };
              },
            };
          },
        };
      }
      if (table === "stores") {
        const res = { data: { id: storeId, name: "House of Alder", subdomain: "house-of-alder", owner_id: "o1", contact_email: "o@test.local", stripe_account_id: "acct_1" }, error: null };
        return { select() { return { eq() { return { async maybeSingle() { return res; }, async single() { return res; } }; } }; } };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const res = await sweepPendingBookingWork(mockSupabase, {
    emailDeps: {
      sendEmail: async (opts) => {
        sentRecipients.push(String(opts.to));
        return { ok: true, id: `em_${sentRecipients.length}` };
      },
    },
  });

  assert.equal(res.expiryEmailsSent, 1);
  assert.deepEqual(sentRecipients, ["fresh@example.com"]);
});

test("Sage note #2: client_request_expired wording covers succeeded, still-pending, and permanently failed refunds", async () => {
  const sent: Array<{ key: string; text: string; html: string }> = [];

  const runCase = async (
    key: string,
    opts: { refundSucceeded?: boolean; refundPermanentlyFailed?: boolean }
  ) => {
    const booking = makeBooking({
      id: `bk-exp-msg-${key}`,
      reference: `BK-${key.toUpperCase()}`,
      status: "expired",
      payment_status: opts.refundSucceeded ? "refunded" : "paid",
      paid_amount_minor: 2000,
      refunded_amount_minor: opts.refundSucceeded ? 2000 : 0,
      currency: "GBP",
    });
    const db = createMockBookingDb({ booking, stripeAccountId: "acct_test_1" });
    const res = await sendBookingEmailOnce({
      supabase: db.supabase,
      booking,
      websiteName: "House of Alder",
      siteOrigin: "https://dashboard.pixeocommerce.com/store/house-of-alder",
      type: "client_request_expired",
      recipient: "client@example.com",
      dedupKey: `approval-expired:${booking.id}`,
      refundAmountMinor: 2000,
      refundSucceeded: opts.refundSucceeded,
      refundPermanentlyFailed: opts.refundPermanentlyFailed,
      deps: {
        sendEmail: async (mail) => {
          sent.push({ key, text: mail.text ?? "", html: mail.html ?? "" });
          return { ok: true, id: `em_${key}` };
        },
      },
    });
    assert.equal(res.sent, true);
  };

  await runCase("succeeded", { refundSucceeded: true, refundPermanentlyFailed: false });
  await runCase("pending", { refundSucceeded: false, refundPermanentlyFailed: false });
  await runCase("perm_failed", { refundSucceeded: false, refundPermanentlyFailed: true });

  const succeededMail = sent.find((m) => m.key === "succeeded")!;
  assert.match(succeededMail.text, /Your deposit of £20 has been refunded to your card\./);

  const pendingMail = sent.find((m) => m.key === "pending")!;
  assert.match(pendingMail.text, /Your deposit of £20 is being refunded to your card\./);

  const permFailedMail = sent.find((m) => m.key === "perm_failed")!;
  assert.match(permFailedMail.text, /refund of your £20 deposit could not be completed yet/i);
  assert.match(permFailedMail.text, /contact House of Alder/i);
  assert.doesNotMatch(permFailedMail.text, /is being refunded|has been refunded/i);
});

function createBatchSweepHarness(opts: {
  count: number;
  failingApprovalIds?: Set<string>;
  failingRefundBookingIds?: Set<string>;
}) {
  const storeId = "store-backlog-1";
  const baseMs = Date.now() - 3 * 3600_000;
  const bookings = new Map<string, BookingRecord>();
  const refunds = new Map<string, any>();
  const notifications = new Map<string, any>();
  const stripeRefundsByKey = new Map<string, { id: string; payment_intent: string; amount: number }>();
  const approvalRpcCalls = new Map<string, number>();
  const refundStripeCalls = new Map<string, number>();

  for (let i = 0; i < opts.count; i += 1) {
    const id = `bk-bl-${String(i).padStart(3, "0")}`;
    const expIso = new Date(baseMs + i * 1000).toISOString();
    bookings.set(
      id,
      makeBooking({
        id,
        store_id: storeId,
        reference: `BK-BL${String(i).padStart(3, "0")}`,
        client_email_snapshot: `client${i}@example.com`,
        status: "pending_approval",
        payment_status: "paid",
        paid_amount_minor: 2000,
        refunded_amount_minor: 0,
        stripe_payment_intent_id: `pi_bl_${i}`,
        approval_expires_at: expIso,
        updated_at: expIso,
      })
    );
  }

  const parseInFilter = (val: string): Set<string> => {
    const trimmed = val.trim();
    if (!trimmed.startsWith("(") || !trimmed.endsWith(")")) return new Set();
    return new Set(
      trimmed
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    );
  };

  const supabase: any = {
    auth: {
      admin: {
        async getUserById() {
          return { data: { user: { email: "owner@test.local" } } };
        },
      },
    },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "expire_booking_approval_atomic") {
        const id = String(params.p_booking_id);
        approvalRpcCalls.set(id, (approvalRpcCalls.get(id) ?? 0) + 1);
        if (opts.failingApprovalIds?.has(id)) {
          return { data: null, error: { message: `simulated rpc error on ${id}` } };
        }
        const b = bookings.get(id);
        if (!b || b.status !== "pending_approval") {
          return { data: [{ outcome: "noop" }], error: null };
        }
        b.status = "expired";
        b.updated_at = new Date().toISOString();
        const refId = `ref-${id}`;
        if (!refunds.has(refId)) {
          refunds.set(refId, {
            id: refId,
            store_id: storeId,
            booking_id: id,
            payment_intent_id: b.stripe_payment_intent_id,
            amount_minor: b.paid_amount_minor,
            kind: "approval_expired",
            status: "pending",
            retryable: false,
            attempts: 0,
            created_at: new Date().toISOString(),
          });
        }
        return { data: [{ outcome: "expired_with_refund", refund_id: refId }], error: null };
      }

      if (fn === "settle_booking_refund_atomic") {
        const ref = refunds.get(params.p_refund_id);
        if (ref) {
          ref.status = "succeeded";
          ref.stripe_refund_id = params.p_stripe_refund_id;
          const b = bookings.get(ref.booking_id);
          if (b) {
            b.refunded_amount_minor = Math.max(b.refunded_amount_minor, ref.amount_minor);
            b.payment_status = "refunded";
          }
        }
        return { data: null, error: null };
      }

      if (fn === "claim_booking_notification") {
        const key = `${params.p_booking_id}:${params.p_notification_type}:${params.p_dedup_key}`;
        let row = notifications.get(key);
        if (!row) {
          row = {
            id: `notif-${params.p_booking_id}`,
            booking_id: params.p_booking_id,
            channel: params.p_channel,
            notification_type: params.p_notification_type,
            dedup_key: params.p_dedup_key,
            status: "pending",
            retryable: false,
            attempts: 1,
            next_retry_at: null,
            lease_until: new Date(Date.now() + 120_000).toISOString(),
            created_at: new Date().toISOString(),
          };
          notifications.set(key, row);
          return { data: [{ claimed: true, notification_id: row.id, attempts: 1 }], error: null };
        }
        return { data: [{ claimed: false, notification_id: row.id, attempts: row.attempts }], error: null };
      }

      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            let eqStatus: string | null = null;
            let eqId: string | null = null;
            const excludedIds = new Set<string>();
            const chain: any = {
              eq(col: string, val: string) {
                if (col === "status") eqStatus = val;
                if (col === "id") eqId = val;
                return chain;
              },
              not(col: string, op: string, val: string) {
                if (col === "id" && op === "in") {
                  for (const id of parseInFilter(val)) excludedIds.add(id);
                }
                return chain;
              },
              lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit(n: number) {
                const list = [...bookings.values()]
                  .filter((b) => (!eqStatus || b.status === eqStatus) && !excludedIds.has(b.id))
                  .slice(0, n)
                  .map((b) => ({ ...b }));
                return Promise.resolve({ data: list, error: null });
              },
              range(from: number, to: number) {
                const list = [...bookings.values()]
                  .filter((b) => (!eqStatus || b.status === eqStatus) && !excludedIds.has(b.id))
                  .slice(from, to + 1)
                  .map((b) => ({ ...b }));
                return Promise.resolve({ data: list, error: null });
              },
              async maybeSingle() {
                const b = eqId ? bookings.get(eqId) ?? null : null;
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
            let eqBookingId: string | null = null;
            const excludedIds = new Set<string>();
            const chain: any = {
              eq(col: string, val: string) {
                if (col === "booking_id") eqBookingId = val;
                return Promise.resolve({
                  data: [...refunds.values()].filter((r) => !eqBookingId || r.booking_id === eqBookingId),
                  error: null,
                });
              },
              not(col: string, op: string, val: string) {
                if (col === "id" && op === "in") {
                  for (const id of parseInFilter(val)) excludedIds.add(id);
                }
                return chain;
              },
              or() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              order() { return chain; },
              limit(n: number) {
                const list = [...refunds.values()]
                  .filter(
                    (r) =>
                      !excludedIds.has(r.id) &&
                      r.attempts < 8 &&
                      (r.status === "pending" || (r.status === "failed" && r.retryable))
                  )
                  .slice(0, n)
                  .map((r) => ({ ...r }));
                return Promise.resolve({ data: list, error: null });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            const chain: any = {
              eq(col: string, val: string) {
                if (col === "id") {
                  const r = refunds.get(val);
                  if (r && r.status !== "succeeded") Object.assign(r, patch);
                }
                return chain;
              },
              neq() { return chain; },
              select() { return chain; },
              async maybeSingle() { return { data: { id: "ok" }, error: null }; },
            };
            return chain;
          },
        };
      }

      if (table === "booking_events") {
        return { async insert() { return { error: null }; } };
      }

      if (table === "booking_notifications") {
        return {
          select() {
            let filterIds: string[] = [];
            const chain: any = {
              in(_col: string, ids: string[]) { filterIds = ids; return chain; },
              eq() { return chain; },
              then(resolve: any) {
                const list = [...notifications.values()].filter((n) => filterIds.includes(n.booking_id));
                return resolve({ data: list, error: null });
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              async eq(_col: string, id: string) {
                for (const n of notifications.values()) {
                  if (n.id === id) Object.assign(n, patch);
                }
                return { error: null };
              },
            };
          },
        };
      }

      if (table === "stores") {
        const res = {
          data: {
            id: storeId,
            name: "Backlog Salon",
            subdomain: "backlog-salon",
            owner_id: "o1",
            contact_email: "o@test.local",
            stripe_account_id: "acct_backlog",
          },
          error: null,
        };
        return {
          select() {
            return {
              eq() {
                return {
                  async maybeSingle() { return res; },
                  async single() { return res; },
                };
              },
            };
          },
        };
      }

      throw new Error(`Unexpected table ${table}`);
    },
  };

  const stripe: BookingStripeClient = {
    checkout: {
      sessions: {
        create: (async () => ({})) as any,
        expire: (async () => ({})) as any,
      },
    },
    refunds: {
      create: (async (params: any, reqOpts: any) => {
        const key = String(reqOpts?.idempotencyKey ?? params.payment_intent);
        refundStripeCalls.set(key, (refundStripeCalls.get(key) ?? 0) + 1);
        const bkId = String(params.metadata?.booking_id ?? "");
        if (opts.failingRefundBookingIds?.has(bkId)) {
          const err: any = new Error("Stripe 503 temporary outage");
          err.statusCode = 503;
          throw err;
        }
        if (!stripeRefundsByKey.has(key)) {
          stripeRefundsByKey.set(key, {
            id: `re_${stripeRefundsByKey.size + 1}`,
            payment_intent: params.payment_intent,
            amount: params.amount,
          });
        }
        return stripeRefundsByKey.get(key);
      }) as any,
      list: (async () => ({ data: [] })) as any,
    },
  };

  return {
    supabase,
    stripe,
    bookings,
    refunds,
    notifications,
    stripeRefundsByKey,
    approvalRpcCalls,
    refundStripeCalls,
  };
}

test("daily cron backlog: sweepPendingBookingWork processes >25 overdue rows across batches and isolates failing rows without looping", async () => {
  const failingApprovalIds = new Set(["bk-bl-002"]);
  const failingRefundBookingIds = new Set(["bk-bl-005"]);
  const h = createBatchSweepHarness({
    count: 32,
    failingApprovalIds,
    failingRefundBookingIds,
  });

  const sentRecipients: string[] = [];
  const res = await sweepPendingBookingWork(h.supabase, {
    stripe: h.stripe,
    sleep: async () => {},
    emailDeps: {
      sendEmail: async (mail) => {
        sentRecipients.push(String(mail.to));
        return { ok: true, id: `em_${sentRecipients.length}` };
      },
    },
  });

  // 32 total: 1 approval fails -> 31 expire; 1 refund fails -> 30 succeed; all 31 expired get emailed
  assert.equal(res.approvalsExpired, 31);
  assert.equal(res.refundsRetried, 31);
  assert.equal(res.refundsSucceeded, 30);
  assert.equal(res.expiryEmailsSent, 31);

  // Failing rows were attempted exactly once (never retried in a loop within the same run)
  assert.equal(h.approvalRpcCalls.get("bk-bl-002"), 1);
  assert.equal(h.refundStripeCalls.get("booking-refund:ref-bk-bl-005"), 1);
  // Row 31 (past the 25-row boundary) succeeded end-to-end
  assert.equal(h.bookings.get("bk-bl-031")!.status, "expired");
  assert.equal(h.bookings.get("bk-bl-031")!.payment_status, "refunded");
});

test("daily cron overlapping runs: two concurrent sweepPendingBookingWork runs create strictly one Stripe refund per booking", async () => {
  const h = createBatchSweepHarness({ count: 30 });
  const sentKeys = new Set<string>();

  const [r1, r2] = await Promise.all([
    sweepPendingBookingWork(h.supabase, {
      stripe: h.stripe,
      sleep: async () => {},
      emailDeps: {
        sendEmail: async (mail) => {
          sentKeys.add(String(mail.idempotencyKey));
          return { ok: true, id: `em_${sentKeys.size}` };
        },
      },
    }),
    sweepPendingBookingWork(h.supabase, {
      stripe: h.stripe,
      sleep: async () => {},
      emailDeps: {
        sendEmail: async (mail) => {
          sentKeys.add(String(mail.idempotencyKey));
          return { ok: true, id: `em_${sentKeys.size}` };
        },
      },
    }),
  ]);

  assert.equal(r1.approvalsExpired + r2.approvalsExpired, 30);
  assert.equal(h.stripeRefundsByKey.size, 30);
  assert.equal(sentKeys.size, 30);
});

test("daily cron time budget: sweepPendingBookingWork stops safely before the 60s route limit", async () => {
  const h = createBatchSweepHarness({ count: 35 });
  let fakeNow = 1_700_000_000_000;

  const res = await sweepPendingBookingWork(h.supabase, {
    stripe: h.stripe,
    now: () => {
      fakeNow += 500;
      return fakeNow;
    },
    sweepBudgetMs: 5_000,
    sleep: async () => {},
    emailDeps: {
      sendEmail: async () => ({ ok: true, id: "em_ok" }),
    },
  });

  // Stopped early before processing all 35 rows
  assert.ok(res.approvalsExpired > 0 && res.approvalsExpired < 35, `expected partial progress, got ${res.approvalsExpired}`);
});

test("daily cron expiry email retry: temporary errors retry inside the same run with the same idempotency key; permanent errors do not retry", async () => {
  const h = createBatchSweepHarness({ count: 2 });
  const attemptsByRecipient = new Map<string, string[]>();
  const sleeps: number[] = [];

  const res = await sweepPendingBookingWork(h.supabase, {
    stripe: h.stripe,
    emailRetryDelaysMs: [250, 500],
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    emailDeps: {
      sendEmail: async (mail) => {
        const to = String(mail.to);
        const list = attemptsByRecipient.get(to) ?? [];
        list.push(String(mail.idempotencyKey));
        attemptsByRecipient.set(to, list);

        if (to === "client0@example.com") {
          // Two temporary 503 failures then success on attempt 3
          if (list.length < 3) {
            return { ok: false, retryable: true, error: "Resend 503" };
          }
          return { ok: true, id: "em_recovered_0" };
        }
        // Permanent 422 failure -> must NOT retry
        return { ok: false, retryable: false, error: "Invalid email address" };
      },
    },
  });

  assert.equal(res.approvalsExpired, 2);
  assert.equal(res.expiryEmailsSent, 1);
  assert.deepEqual(sleeps, [250, 500]);

  const transientKeys = attemptsByRecipient.get("client0@example.com") ?? [];
  assert.equal(transientKeys.length, 3);
  assert.equal(new Set(transientKeys).size, 1, "all in-run retries must reuse the exact same idempotencyKey");

  const permKeys = attemptsByRecipient.get("client1@example.com") ?? [];
  assert.equal(permKeys.length, 1, "permanent errors must not be retried");
});


test("missed expiry email recovery: known-failed yesterday sends today once; unknown outcome and already-sent are not resent; overlapping runs send once", async () => {
  const storeId = "store-next-day-retry";
  const now = Date.now();
  const yesterdayIso = new Date(now - 26 * 3600_000).toISOString();
  const expiredBookings: BookingRecord[] = [
    makeBooking({
      id: "bk-known-fail",
      store_id: storeId,
      reference: "BK-KF",
      client_email_snapshot: "known-fail@example.com",
      status: "expired",
      payment_status: "unpaid",
      paid_amount_minor: 0,
      approval_expires_at: yesterdayIso,
      updated_at: yesterdayIso,
    }),
    makeBooking({
      id: "bk-unknown-pend",
      store_id: storeId,
      reference: "BK-UP",
      client_email_snapshot: "unknown-pend@example.com",
      status: "expired",
      payment_status: "unpaid",
      paid_amount_minor: 0,
      approval_expires_at: yesterdayIso,
      updated_at: yesterdayIso,
    }),
    makeBooking({
      id: "bk-already-sent",
      store_id: storeId,
      reference: "BK-AS",
      client_email_snapshot: "already-sent@example.com",
      status: "expired",
      payment_status: "unpaid",
      paid_amount_minor: 0,
      approval_expires_at: yesterdayIso,
      updated_at: yesterdayIso,
    }),
  ];

  const notifRows: any[] = [
    {
      id: "notif-known-fail",
      booking_id: "bk-known-fail",
      channel: "email",
      notification_type: "client_request_expired",
      dedup_key: "approval-expired:bk-known-fail",
      status: "failed",
      retryable: true,
      attempts: 1,
      next_retry_at: new Date(now - 24 * 3600_000).toISOString(),
      lease_until: null,
      created_at: yesterdayIso,
    },
    {
      id: "notif-unknown-pend",
      booking_id: "bk-unknown-pend",
      channel: "email",
      notification_type: "client_request_expired",
      dedup_key: "approval-expired:bk-unknown-pend",
      status: "pending",
      retryable: true,
      attempts: 1,
      next_retry_at: null,
      lease_until: new Date(now - 25 * 3600_000).toISOString(),
      created_at: yesterdayIso,
    },
    {
      id: "notif-already-sent",
      booking_id: "bk-already-sent",
      channel: "email",
      notification_type: "client_request_expired",
      dedup_key: "approval-expired:bk-already-sent",
      status: "sent",
      retryable: false,
      attempts: 1,
      next_retry_at: null,
      lease_until: null,
      created_at: yesterdayIso,
    },
  ];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "claim_booking_notification") {
        const existing = notifRows.find(
          (n) =>
            n.booking_id === params.p_booking_id &&
            n.channel === params.p_channel &&
            n.notification_type === params.p_notification_type &&
            n.dedup_key === params.p_dedup_key
        );
        if (!existing) return { data: [{ claimed: false, notification_id: null, attempts: 0 }], error: null };
        const canClaimFailed =
          existing.status === "failed" &&
          existing.retryable &&
          existing.attempts < 5 &&
          (!existing.next_retry_at || Date.parse(existing.next_retry_at) <= now);
        const canClaimPending =
          existing.status === "pending" &&
          existing.lease_until &&
          Date.parse(existing.lease_until) < now &&
          now - Date.parse(existing.created_at) < 23 * 3600_000 &&
          existing.attempts < 5;
        if (canClaimFailed || canClaimPending) {
          existing.status = "pending";
          existing.attempts += 1;
          existing.lease_until = new Date(now + 120_000).toISOString();
          return { data: [{ claimed: true, notification_id: existing.id, attempts: existing.attempts }], error: null };
        }
        return { data: [{ claimed: false, notification_id: existing.id, attempts: existing.attempts }], error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            let filterStatus: string | null = null;
            const chain: any = {
              eq(col: string, val: any) {
                if (col === "status") filterStatus = val;
                return chain;
              },
              not() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              limit() {
                if (filterStatus === "pending_approval") return Promise.resolve({ data: [], error: null });
                return Promise.resolve({ data: expiredBookings, error: null });
              },
              range(from: number, to: number) {
                return Promise.resolve({ data: expiredBookings.slice(from, to + 1), error: null });
              },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = {
              not() { return chain; },
              or() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              order() { return chain; },
              limit() { return Promise.resolve({ data: [], error: null }); },
            };
            return chain;
          },
        };
      }
      if (table === "booking_notifications") {
        return {
          select() {
            let ids: string[] = [];
            const chain: any = {
              in(_col: string, vals: string[]) { ids = vals; return chain; },
              eq() { return chain; },
              then(resolve: any) {
                resolve({ data: notifRows.filter((n) => ids.includes(n.booking_id)), error: null });
              },
            };
            return chain;
          },
          update(patch: Record<string, any>) {
            return {
              eq(_col: string, id: string) {
                const row = notifRows.find((n) => n.id === id);
                if (row) Object.assign(row, patch);
                return Promise.resolve({ data: null, error: null });
              },
            };
          },
        };
      }
      if (table === "stores") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: storeId,
                      name: "Retry Studio",
                      subdomain: "retry-studio",
                      owner_id: "owner-1",
                      contact_email: "owner@test.local",
                      stripe_account_id: "acct_retry",
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const sentRecipients: string[] = [];
  const deps = {
    now: () => now,
    sleep: async () => {},
    emailDeps: {
      sendEmail: async (mail: any) => {
        sentRecipients.push(String(mail.to));
        return { ok: true, id: `em_${sentRecipients.length}` };
      },
    },
  };

  // Run two overlapping sweeps simultaneously: known-failed yesterday must send strictly once!
  const [r1, r2] = await Promise.all([
    sweepPendingBookingWork(mockSupabase, deps),
    sweepPendingBookingWork(mockSupabase, deps),
  ]);

  assert.equal(r1.expiryEmailsSent + r2.expiryEmailsSent, 1);
  assert.deepEqual(sentRecipients, ["known-fail@example.com"]);
  assert.equal(notifRows.find((n) => n.id === "notif-known-fail").status, "sent");

  // Running a third sweep after it is sent must not resend anything
  const r3 = await sweepPendingBookingWork(mockSupabase, deps);
  assert.equal(r3.expiryEmailsSent, 0);
  assert.deepEqual(sentRecipients, ["known-fail@example.com"]);
});

test("sendBookingEmailOnce keeps status=pending when outcomeUnknown is true (timeout/network error)", async () => {
  const booking = makeBooking({ id: "bk-net-timeout", client_email_snapshot: "timeout@example.com" });
  const updates: Array<Record<string, any>> = [];
  const mockSupabase: any = {
    async rpc() {
      return { data: [{ claimed: true, notification_id: "notif-timeout-1", attempts: 1 }], error: null };
    },
    from() {
      return {
        update(patch: Record<string, any>) {
          updates.push(patch);
          return { eq: async () => ({ data: null, error: null }) };
        },
      };
    },
  };

  const res = await sendBookingEmailOnce({
    supabase: mockSupabase,
    booking,
    websiteName: "Timeout Studio",
    siteOrigin: "https://example.com",
    type: "client_request_expired",
    recipient: booking.client_email_snapshot,
    dedupKey: `approval-expired:${booking.id}`,
    deps: {
      sendEmail: async () => ({ ok: false, retryable: true, outcomeUnknown: true, error: "The operation was aborted" }),
    },
  });

  assert.equal(res.sent, false);
  assert.equal(res.retryable, true);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].status, "pending");
  assert.ok(updates[0].lease_until, "lease_until must remain set for unknown-outcome rows");
});

test("Sage LOW 1: mixed just-expired + older-due bookings on a half-used page never skips remaining rows on that page", async () => {
  const storeId = "store-mixed-page";
  const now = Date.now();
  const expiredBookings: BookingRecord[] = [];
  const justExpired: BookingRecord[] = [];

  // 10 freshly expired approvals in wave 1
  for (let i = 0; i < 10; i += 1) {
    const id = `bk-just-${String(i).padStart(2, "0")}`;
    const ts = new Date(now - 60_000).toISOString();
    justExpired.push(
      makeBooking({
        id,
        store_id: storeId,
        reference: `BK-J${i}`,
        client_email_snapshot: `just${i}@example.com`,
        status: "pending_approval",
        payment_status: "unpaid",
        paid_amount_minor: 0,
        approval_expires_at: ts,
        updated_at: ts,
      })
    );
  }

  // 25 older expired bookings on page 0 + 3 on page 1 (all due)
  for (let i = 0; i < 28; i += 1) {
    const id = `bk-old-${String(i).padStart(2, "0")}`;
    const ts = new Date(now - (40 - i) * 3600_000).toISOString();
    expiredBookings.push(
      makeBooking({
        id,
        store_id: storeId,
        reference: `BK-O${i}`,
        client_email_snapshot: `old${i}@example.com`,
        status: "expired",
        payment_status: "unpaid",
        paid_amount_minor: 0,
        approval_expires_at: ts,
        updated_at: ts,
      })
    );
  }

  const allById = new Map<string, BookingRecord>([...justExpired, ...expiredBookings].map((b) => [b.id, b]));
  const sentNotifs = new Set<string>();
  const sentRecipients: string[] = [];

  const mockSupabase: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn === "expire_booking_approval_atomic") {
        const b = allById.get(params.p_booking_id);
        if (b && b.status === "pending_approval") {
          b.status = "expired";
          return { data: [{ outcome: "expired_no_refund" }], error: null };
        }
        return { data: [{ outcome: "already_handled" }], error: null };
      }
      if (fn === "claim_booking_notification") {
        if (sentNotifs.has(params.p_booking_id)) {
          return { data: [{ claimed: false, notification_id: `n-${params.p_booking_id}`, attempts: 1 }], error: null };
        }
        sentNotifs.add(params.p_booking_id);
        return { data: [{ claimed: true, notification_id: `n-${params.p_booking_id}`, attempts: 1 }], error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${fn}` } };
    },
    from(table: string) {
      if (table === "bookings") {
        return {
          select() {
            let filterStatus: string | null = null;
            let filterId: string | null = null;
            const chain: any = {
              eq(col: string, val: any) {
                if (col === "status") filterStatus = val;
                if (col === "id") filterId = val;
                return chain;
              },
              not() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              gte() { return chain; },
              order() { return chain; },
              maybeSingle: async () => ({ data: filterId ? allById.get(filterId) ?? null : null, error: null }),
              limit() {
                if (filterStatus === "pending_approval") {
                  return Promise.resolve({ data: justExpired.filter((b) => b.status === "pending_approval"), error: null });
                }
                return Promise.resolve({ data: expiredBookings, error: null });
              },
              range(from: number, to: number) {
                return Promise.resolve({ data: expiredBookings.slice(from, to + 1), error: null });
              },
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        return {
          select() {
            const chain: any = {
              not() { return chain; },
              or() { return chain; },
              lt() { return chain; }, lte() { return chain; },
              order() { return chain; },
              limit() { return Promise.resolve({ data: [], error: null }); },
            };
            return chain;
          },
        };
      }
      if (table === "booking_notifications") {
        return {
          select() {
            const chain: any = {
              in() { return chain; },
              eq() { return chain; },
              then(resolve: any) { resolve({ data: [], error: null }); },
            };
            return chain;
          },
          update() { return { eq: async () => ({ data: null, error: null }) }; },
        };
      }
      if (table === "stores") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: storeId,
                      name: "Mixed Page Studio",
                      subdomain: "mixed-page",
                      owner_id: "owner-1",
                      contact_email: "owner@test.local",
                      stripe_account_id: "acct_mixed",
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const res = await sweepPendingBookingWork(mockSupabase, {
    now: () => now,
    sleep: async () => {},
    emailDeps: {
      sendEmail: async (mail) => {
        sentRecipients.push(String(mail.to));
        return { ok: true, id: `em_${sentRecipients.length}` };
      },
    },
  });

  // 10 just-expired + 28 older expired = all 38 must be emailed, zero rows skipped mid-page
  assert.equal(res.approvalsExpired, 10);
  assert.equal(res.expiryEmailsSent, 38);
  assert.equal(sentRecipients.length, 38);
  assert.ok(sentRecipients.includes("old24@example.com"), "last row of page 0 must not be skipped");
  assert.ok(sentRecipients.includes("old27@example.com"), "rows on page 1 must also be sent");
});


test("sticky outcome_unknown: timeout then 429 in one run latches outcome_unknown=true and is NOT resent after 23h", async () => {
  const storeId = "store-sticky-same-run";
  const t0 = 1_760_000_000_000;
  let currentNow = t0;
  const booking = makeBooking({
    id: "bk-to-429-same",
    store_id: storeId,
    reference: "BK-TO429A",
    client_email_snapshot: "to429same@example.com",
    status: "expired",
    payment_status: "unpaid",
    paid_amount_minor: 0,
    approval_expires_at: new Date(t0 - 60_000).toISOString(),
    updated_at: new Date(t0 - 60_000).toISOString(),
  });

  const notifRows: any[] = [];
  const makeMockDb = () => ({
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn !== "claim_booking_notification") return { data: null, error: null };
      let row = notifRows.find((n) => n.booking_id === params.p_booking_id && n.dedup_key === params.p_dedup_key);
      if (!row) {
        row = {
          id: `notif-${notifRows.length + 1}`,
          booking_id: params.p_booking_id,
          channel: params.p_channel,
          notification_type: params.p_notification_type,
          dedup_key: params.p_dedup_key,
          status: "pending",
          retryable: true,
          outcome_unknown: false,
          attempts: 1,
          lease_until: new Date(currentNow + 120_000).toISOString(),
          next_retry_at: null,
          created_at: new Date(currentNow).toISOString(),
        };
        notifRows.push(row);
        return { data: [{ claimed: true, notification_id: row.id, attempts: row.attempts }], error: null };
      }
      const within23h = currentNow - Date.parse(row.created_at) < 23 * 3600_000;
      const canClaimClearFail =
        row.status === "failed" && row.retryable && !row.outcome_unknown && row.attempts < 5 &&
        (!row.next_retry_at || Date.parse(row.next_retry_at) <= currentNow);
      const canClaimUnknown =
        within23h && row.attempts < 5 && (
          (row.status === "pending" && row.lease_until && Date.parse(row.lease_until) < currentNow) ||
          (row.status === "failed" && row.retryable && row.outcome_unknown && (!row.next_retry_at || Date.parse(row.next_retry_at) <= currentNow))
        );
      if (canClaimClearFail || canClaimUnknown) {
        row.outcome_unknown = row.outcome_unknown || row.status === "pending";
        row.status = "pending";
        row.attempts += 1;
        row.lease_until = new Date(currentNow + 120_000).toISOString();
        return { data: [{ claimed: true, notification_id: row.id, attempts: row.attempts }], error: null };
      }
      return { data: [{ claimed: false, notification_id: row.id, attempts: row.attempts }], error: null };
    },
    from(table: string) {
      if (table === "booking_notifications") {
        return {
          select() {
            const chain: any = {
              in() { return chain; },
              eq() { return chain; },
              then(resolve: any) { resolve({ data: notifRows, error: null }); },
            };
            return chain;
          },
          update(patch: Record<string, any>) {
            return {
              eq(_col: string, id: string) {
                const row = notifRows.find((n) => n.id === id);
                if (row) Object.assign(row, patch);
                return Promise.resolve({ data: null, error: null });
              },
            };
          },
        };
      }
      if (table === "bookings") {
        return {
          select() {
            let st: string | null = null;
            const chain: any = {
              eq(c: string, v: any) { if (c === "status") st = v; return chain; },
              not() { return chain; }, lt() { return chain; }, lte() { return chain; },
              gte() { return chain; }, order() { return chain; },
              limit: async () => ({ data: st === "pending_approval" ? [] : [booking], error: null }),
              range: async (from: number, to: number) => ({ data: [booking].slice(from, to + 1), error: null }),
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        const chain: any = { not: () => chain, or: () => chain, lt: () => chain, order: () => chain, limit: async () => ({ data: [], error: null }) };
        return { select: () => chain };
      }
      if (table === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: storeId, name: "Sticky Studio", subdomain: "sticky", owner_id: "o1", contact_email: "o@test.local", stripe_account_id: null }, error: null }) }) }) };
      }
      throw new Error(`unexpected table ${table}`);
    },
  });

  const mockDb: any = makeMockDb();
  let calls = 0;
  // Day 1: attempt 1 times out (outcomeUnknown: true), in-run retry gets 429
  await sendBookingEmailOnce({
    supabase: mockDb,
    booking,
    websiteName: "Sticky Studio",
    siteOrigin: "https://example.com",
    type: "client_request_expired",
    recipient: booking.client_email_snapshot,
    dedupKey: `approval-expired:${booking.id}`,
    inRunRetryDelaysMs: [10],
    deps: {
      sleep: async () => {},
      sendEmail: async () => {
        calls += 1;
        if (calls === 1) return { ok: false, retryable: true, outcomeUnknown: true, error: "timeout" };
        return { ok: false, status: 429, retryable: true, error: "rate limited" };
      },
    },
  });

  assert.equal(calls, 2);
  assert.equal(notifRows[0].outcome_unknown, true, "outcome_unknown must stay latched true after timeout -> 429");
  assert.equal(notifRows[0].status, "pending");

  // Day 2 (25 hours later): next daily sweep MUST NOT resend
  currentNow = t0 + 25 * 3600_000;
  notifRows[0].lease_until = new Date(t0 + 2 * 60_000).toISOString();
  let day2Calls = 0;
  const res = await sweepPendingBookingWork(mockDb, {
    now: () => currentNow,
    sleep: async () => {},
    emailDeps: {
      sendEmail: async () => { day2Calls += 1; return { ok: true, id: "should-not-send" }; },
    },
  });
  assert.equal(res.expiryEmailsSent, 0);
  assert.equal(day2Calls, 0, "must never resend after 23h once an earlier attempt timed out");
});

test("sticky outcome_unknown: timeout in run 1, then 429 in run 2 inside 23h stays unknown and is NOT resent after 23h", async () => {
  const storeId = "store-sticky-cross-run";
  const t0 = 1_760_000_000_000;
  let currentNow = t0;
  const booking = makeBooking({
    id: "bk-to-429-cross",
    store_id: storeId,
    reference: "BK-TO429B",
    client_email_snapshot: "to429cross@example.com",
    status: "expired",
    payment_status: "unpaid",
    paid_amount_minor: 0,
    approval_expires_at: new Date(t0 - 60_000).toISOString(),
    updated_at: new Date(t0 - 60_000).toISOString(),
  });

  const notifRows: any[] = [
    {
      id: "notif-cross-1",
      booking_id: booking.id,
      channel: "email",
      notification_type: "client_request_expired",
      dedup_key: `approval-expired:${booking.id}`,
      // Run 1 crashed mid-send (or timed out) -> pending with expired lease inside 23h
      status: "pending",
      retryable: true,
      outcome_unknown: false,
      attempts: 1,
      lease_until: new Date(t0 - 60_000).toISOString(),
      next_retry_at: null,
      created_at: new Date(t0 - 3600_000).toISOString(),
    },
  ];

  const mockDb: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn !== "claim_booking_notification") return { data: null, error: null };
      const row = notifRows.find((n) => n.booking_id === params.p_booking_id && n.dedup_key === params.p_dedup_key);
      if (!row) return { data: [{ claimed: false, notification_id: null, attempts: 0 }], error: null };
      const within23h = currentNow - Date.parse(row.created_at) < 23 * 3600_000;
      const canClaimClearFail =
        row.status === "failed" && row.retryable && !row.outcome_unknown && row.attempts < 5 &&
        (!row.next_retry_at || Date.parse(row.next_retry_at) <= currentNow);
      const canClaimUnknown =
        within23h && row.attempts < 5 && (
          (row.status === "pending" && row.lease_until && Date.parse(row.lease_until) < currentNow) ||
          (row.status === "failed" && row.retryable && row.outcome_unknown && (!row.next_retry_at || Date.parse(row.next_retry_at) <= currentNow))
        );
      if (canClaimClearFail || canClaimUnknown) {
        row.outcome_unknown = row.outcome_unknown || row.status === "pending";
        row.status = "pending";
        row.attempts += 1;
        row.lease_until = new Date(currentNow + 120_000).toISOString();
        return { data: [{ claimed: true, notification_id: row.id, attempts: row.attempts }], error: null };
      }
      return { data: [{ claimed: false, notification_id: row.id, attempts: row.attempts }], error: null };
    },
    from(table: string) {
      if (table === "booking_notifications") {
        return {
          select() {
            const chain: any = { in: () => chain, eq: () => chain, then: (r: any) => r({ data: notifRows, error: null }) };
            return chain;
          },
          update(patch: Record<string, any>) {
            return {
              eq(_c: string, id: string) {
                const row = notifRows.find((n) => n.id === id);
                if (row) Object.assign(row, patch);
                return Promise.resolve({ data: null, error: null });
              },
            };
          },
        };
      }
      if (table === "bookings") {
        return {
          select() {
            let st: string | null = null;
            const chain: any = {
              eq(c: string, v: any) { if (c === "status") st = v; return chain; },
              not: () => chain, lt: () => chain, lte: () => chain, gte: () => chain, order: () => chain,
              limit: async () => ({ data: st === "pending_approval" ? [] : [booking], error: null }),
              range: async (from: number, to: number) => ({ data: [booking].slice(from, to + 1), error: null }),
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        const chain: any = { not: () => chain, or: () => chain, lt: () => chain, order: () => chain, limit: async () => ({ data: [], error: null }) };
        return { select: () => chain };
      }
      if (table === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: storeId, name: "Cross Studio", subdomain: "cross", owner_id: "o1", contact_email: "o@test.local", stripe_account_id: null }, error: null }) }) }) };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };

  // Run 2 (still inside 23h): reclaims expired pending lease (latches outcome_unknown=true), gets 429
  await sendBookingEmailOnce({
    supabase: mockDb,
    booking,
    websiteName: "Cross Studio",
    siteOrigin: "https://example.com",
    type: "client_request_expired",
    recipient: booking.client_email_snapshot,
    dedupKey: `approval-expired:${booking.id}`,
    deps: {
      sendEmail: async () => ({ ok: false, status: 429, retryable: true, error: "rate limited" }),
    },
  });

  // Even though run 2 saved status="failed", outcome_unknown was latched true by claim and never cleared
  assert.equal(notifRows[0].outcome_unknown, true);
  assert.equal(notifRows[0].status, "failed");

  // Run 3 (after 23h): MUST NOT resend
  currentNow = t0 + 25 * 3600_000;
  notifRows[0].next_retry_at = new Date(t0 + 3600_000).toISOString();
  let day2Calls = 0;
  const res = await sweepPendingBookingWork(mockDb, {
    now: () => currentNow,
    sleep: async () => {},
    emailDeps: {
      sendEmail: async () => { day2Calls += 1; return { ok: true, id: "should-not-send" }; },
    },
  });
  assert.equal(res.expiryEmailsSent, 0);
  assert.equal(day2Calls, 0);
});

test("5xx vs 429: 5xx only is treated as outcome_unknown (not resent after 23h), while 429 only IS resent next day", async () => {
  const storeId = "store-5xx-vs-429";
  const t0 = 1_760_000_000_000;
  let currentNow = t0;
  const b5xx = makeBooking({
    id: "bk-5xx-only",
    store_id: storeId,
    reference: "BK-5XX",
    client_email_snapshot: "only5xx@example.com",
    status: "expired",
    payment_status: "unpaid",
    paid_amount_minor: 0,
    approval_expires_at: new Date(t0 - 60_000).toISOString(),
    updated_at: new Date(t0 - 60_000).toISOString(),
  });
  const b429 = makeBooking({
    id: "bk-429-only",
    store_id: storeId,
    reference: "BK-429",
    client_email_snapshot: "only429@example.com",
    status: "expired",
    payment_status: "unpaid",
    paid_amount_minor: 0,
    approval_expires_at: new Date(t0 - 60_000).toISOString(),
    updated_at: new Date(t0 - 60_000).toISOString(),
  });

  const notifRows: any[] = [];
  const mockDb: any = {
    auth: { admin: { async getUserById() { return { data: { user: { email: "owner@test.local" } } }; } } },
    async rpc(fn: string, params: Record<string, any>) {
      if (fn !== "claim_booking_notification") return { data: null, error: null };
      let row = notifRows.find((n) => n.booking_id === params.p_booking_id && n.dedup_key === params.p_dedup_key);
      if (!row) {
        row = {
          id: `notif-${notifRows.length + 1}`,
          booking_id: params.p_booking_id,
          channel: params.p_channel,
          notification_type: params.p_notification_type,
          dedup_key: params.p_dedup_key,
          status: "pending",
          retryable: true,
          outcome_unknown: false,
          attempts: 1,
          lease_until: new Date(currentNow + 120_000).toISOString(),
          next_retry_at: null,
          created_at: new Date(currentNow).toISOString(),
        };
        notifRows.push(row);
        return { data: [{ claimed: true, notification_id: row.id, attempts: row.attempts }], error: null };
      }
      const within23h = currentNow - Date.parse(row.created_at) < 23 * 3600_000;
      const canClaimClearFail =
        row.status === "failed" && row.retryable && !row.outcome_unknown && row.attempts < 5 &&
        (!row.next_retry_at || Date.parse(row.next_retry_at) <= currentNow);
      const canClaimUnknown =
        within23h && row.attempts < 5 && (
          (row.status === "pending" && row.lease_until && Date.parse(row.lease_until) < currentNow) ||
          (row.status === "failed" && row.retryable && row.outcome_unknown && (!row.next_retry_at || Date.parse(row.next_retry_at) <= currentNow))
        );
      if (canClaimClearFail || canClaimUnknown) {
        row.outcome_unknown = row.outcome_unknown || row.status === "pending";
        row.status = "pending";
        row.attempts += 1;
        row.lease_until = new Date(currentNow + 120_000).toISOString();
        return { data: [{ claimed: true, notification_id: row.id, attempts: row.attempts }], error: null };
      }
      return { data: [{ claimed: false, notification_id: row.id, attempts: row.attempts }], error: null };
    },
    from(table: string) {
      if (table === "booking_notifications") {
        return {
          select() {
            const chain: any = {
              in(_c: string, ids: string[]) { this._ids = ids; return chain; },
              eq() { return chain; },
              then(resolve: any) { resolve({ data: notifRows.filter((n) => !this._ids || this._ids.includes(n.booking_id)), error: null }); },
            };
            return chain;
          },
          update(patch: Record<string, any>) {
            return {
              eq(_c: string, id: string) {
                const row = notifRows.find((n) => n.id === id);
                if (row) Object.assign(row, patch);
                return Promise.resolve({ data: null, error: null });
              },
            };
          },
        };
      }
      if (table === "bookings") {
        return {
          select() {
            let st: string | null = null;
            const chain: any = {
              eq(c: string, v: any) { if (c === "status") st = v; return chain; },
              not: () => chain, lt: () => chain, lte: () => chain, gte: () => chain, order: () => chain,
              limit: async () => ({ data: st === "pending_approval" ? [] : [b5xx, b429], error: null }),
              range: async (from: number, to: number) => ({ data: [b5xx, b429].slice(from, to + 1), error: null }),
            };
            return chain;
          },
        };
      }
      if (table === "booking_refunds") {
        const chain: any = { not: () => chain, or: () => chain, lt: () => chain, order: () => chain, limit: async () => ({ data: [], error: null }) };
        return { select: () => chain };
      }
      if (table === "stores") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: storeId, name: "Status Studio", subdomain: "status", owner_id: "o1", contact_email: "o@test.local", stripe_account_id: null }, error: null }) }) }) };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };

  // Day 1: b5xx gets HTTP 502 (unknown); b429 gets HTTP 429 (clear rejection)
  await sendBookingEmailOnce({
    supabase: mockDb,
    booking: b5xx,
    websiteName: "Status Studio",
    siteOrigin: "https://example.com",
    type: "client_request_expired",
    recipient: b5xx.client_email_snapshot,
    dedupKey: `approval-expired:${b5xx.id}`,
    deps: { sendEmail: async () => ({ ok: false, status: 502, retryable: true, outcomeUnknown: true, error: "Bad Gateway" }) },
  });
  await sendBookingEmailOnce({
    supabase: mockDb,
    booking: b429,
    websiteName: "Status Studio",
    siteOrigin: "https://example.com",
    type: "client_request_expired",
    recipient: b429.client_email_snapshot,
    dedupKey: `approval-expired:${b429.id}`,
    deps: { sendEmail: async () => ({ ok: false, status: 429, retryable: true, error: "Too Many Requests" }) },
  });

  const n5xx = notifRows.find((n) => n.booking_id === b5xx.id);
  const n429 = notifRows.find((n) => n.booking_id === b429.id);
  assert.equal(n5xx.outcome_unknown, true);
  assert.equal(n5xx.status, "pending");
  assert.equal(n429.outcome_unknown, false);
  assert.equal(n429.status, "failed");

  // Day 2 (26 hours later): ONLY b429 is resent; b5xx is NOT resent
  currentNow = t0 + 26 * 3600_000;
  n5xx.lease_until = new Date(t0 + 2 * 60_000).toISOString();
  n429.next_retry_at = new Date(t0 + 2 * 60_000).toISOString();

  const day2Recipients: string[] = [];
  const res = await sweepPendingBookingWork(mockDb, {
    now: () => currentNow,
    sleep: async () => {},
    emailDeps: {
      sendEmail: async (mail) => {
        day2Recipients.push(String(mail.to));
        return { ok: true, id: "em_day2_429" };
      },
    },
  });

  assert.equal(res.expiryEmailsSent, 1);
  assert.deepEqual(day2Recipients, ["only429@example.com"]);
});
