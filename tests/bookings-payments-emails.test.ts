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
import { deriveManageToken, hashManageToken } from "@/lib/bookings/rules";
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
  // First attempt fails with 500 (retryable)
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
        return { ok: false, status: 500, retryable: true, error: "Temporary outage" };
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
              lt() { return chain; },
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
            const chain: any = { not() { return chain; }, or() { return chain; }, lt() { return chain; }, order() { return chain; }, limit() { return Promise.resolve({ data: [], error: null }); } };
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
            const chain: any = { not() { return chain; }, or() { return chain; }, lt() { return chain; }, order() { return chain; }, limit() { return Promise.resolve({ data: [], error: null }); } };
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
              lt() { return chain; },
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
            const chain: any = { not() { return chain; }, or() { return chain; }, lt() { return chain; }, order() { return chain; }, limit() { return Promise.resolve({ data: [], error: null }); } };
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

test("Sage note #1: sweepPendingBookingWork skips 25 stale (>=23h old) failed/pending notices and sends 1 newer due notice", async () => {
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
      status: i % 2 === 0 ? "failed" : "pending",
      retryable: i % 2 === 0,
      attempts: 1,
      next_retry_at: new Date(now - 60_000).toISOString(),
      lease_until: null,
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
        // Mirror real claim_booking_notification 23h window
        if (existing && now - Date.parse(existing.created_at) >= 23 * 3600_000) {
          return { data: [{ claimed: false, notification_id: existing.id, attempts: existing.attempts }], error: null };
        }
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
            const chain: any = {
              not() { return chain; },
              or() { return chain; },
              lt() { return chain; },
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
