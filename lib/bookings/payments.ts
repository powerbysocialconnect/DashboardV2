import Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BookingRecord, BookingRefundRecord } from "./types";
import { sendBookingEmailOnce, type BookingEmailDeps } from "./emails";

let cachedStripe: Stripe | null = null;
function getDefaultStripe(): Stripe {
  if (!cachedStripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
    cachedStripe = new Stripe(key, { apiVersion: "2025-02-24.acacia" });
  }
  return cachedStripe;
}

export interface BookingStripeClient {
  checkout: {
    sessions: {
      create: Stripe["checkout"]["sessions"]["create"];
      expire: Stripe["checkout"]["sessions"]["expire"];
    };
  };
  refunds: {
    create: Stripe["refunds"]["create"];
    list: Stripe["refunds"]["list"];
  };
}

export interface BookingPaymentDeps {
  stripe?: BookingStripeClient;
  emailDeps?: BookingEmailDeps;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  sweepBudgetMs?: number;
  emailRetryDelaysMs?: number[];
}

/**
 * Sage build note #2: cleanly separate a definite Stripe rejection (retryable = false,
 * does not permanently block future refund attempts) from an ambiguous timeout / 5xx / 429
 * (retryable = true, reserves the balance until retried with the exact same idempotency key).
 */
export function classifyStripeRefundError(err: unknown): { retryable: boolean; message: string } {
  const e = err as {
    type?: string;
    code?: string;
    statusCode?: number;
    message?: string;
    name?: string;
  } | null;

  const message = e?.message || (err instanceof Error ? err.message : "Stripe refund failed");
  const type = e?.type ?? e?.name ?? "";
  const status = typeof e?.statusCode === "number" ? e.statusCode : undefined;

  // Definite Stripe rejections where Stripe explicitly refused and did NOT create a refund
  if (
    type === "StripeInvalidRequestError" ||
    type === "StripeCardError" ||
    type === "StripePermissionError" ||
    type === "StripeAuthenticationError"
  ) {
    return { retryable: false, message };
  }
  if (status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429) {
    return { retryable: false, message };
  }

  // Timeouts, connection errors, 408/409/429, 5xx, or unknown errors -> ambiguous, MUST retry with same key
  return { retryable: true, message };
}

/**
 * Creates a Stripe Checkout Session directly on the website owner's connected Stripe account
 * with 0% PixeoCommerce fee, matching DB hold expiry.
 */
export async function createBookingDepositCheckoutSession(opts: {
  booking: BookingRecord;
  stripeAccountId: string;
  websiteName: string;
  successUrl: string;
  cancelUrl: string;
  deps?: BookingPaymentDeps;
}): Promise<{ id: string; url: string }> {
  const stripeClient = opts.deps?.stripe ?? getDefaultStripe();
  const holdExpiresMs = opts.booking.hold_expires_at
    ? Date.parse(opts.booking.hold_expires_at)
    : Date.now() + 35 * 60_000;
  const expiresAtSec = Math.floor(holdExpiresMs / 1000);

  const metadata = {
    type: "booking_deposit",
    store_id: opts.booking.store_id,
    booking_id: opts.booking.id,
    booking_reference: opts.booking.reference,
  };

  const session = await stripeClient.checkout.sessions.create(
    {
      mode: "payment",
      payment_method_types: ["card"],
      expires_at: expiresAtSec,
      customer_email: opts.booking.client_email_snapshot || undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: opts.booking.currency.toLowerCase(),
            unit_amount: opts.booking.deposit_amount_minor,
            product_data: {
              name: `${opts.booking.service_name_snapshot} — Deposit`,
              description: `${opts.websiteName} · Ref ${opts.booking.reference}`,
            },
          },
        },
      ],
      metadata,
      payment_intent_data: { metadata },
      success_url: opts.successUrl,
      cancel_url: opts.cancelUrl,
    },
    {
      stripeAccount: opts.stripeAccountId,
      idempotencyKey: `booking-checkout:${opts.booking.id}`,
    }
  );

  if (!session.url) {
    throw new Error("Stripe Checkout Session did not return a URL");
  }
  return { id: session.id, url: session.url };
}

export async function expireBookingCheckoutSessionBestEffort(opts: {
  sessionId: string | null | undefined;
  stripeAccountId: string | null | undefined;
  deps?: BookingPaymentDeps;
}): Promise<void> {
  if (!opts.sessionId || !opts.stripeAccountId) return;
  const stripeClient = opts.deps?.stripe ?? getDefaultStripe();
  try {
    await stripeClient.checkout.sessions.expire(opts.sessionId, {
      stripeAccount: opts.stripeAccountId,
    });
  } catch {
    // Best-effort only: session may already be expired or completed
  }
}

/**
 * Executes (or retries) a `booking_refunds` row against Stripe Connect using `booking-refund:<id>`
 * as the idempotency key. Reconciles `bookings.refunded_amount_minor` and `payment_status` only
 * after Stripe confirms the refund.
 */
export async function executeBookingRefund(opts: {
  supabase: SupabaseClient;
  refundRow: BookingRefundRecord;
  booking: Pick<BookingRecord, "id" | "store_id" | "paid_amount_minor" | "stripe_payment_intent_id">;
  stripeAccountId: string;
  nowMs?: number;
  deps?: BookingPaymentDeps;
}): Promise<{ ok: boolean; stripeRefundId?: string; retryable?: boolean; error?: string }> {
  const { supabase, refundRow, booking, stripeAccountId } = opts;
  const stripeClient = opts.deps?.stripe ?? getDefaultStripe();
  const nowMs = opts.nowMs ?? Date.now();

  if (refundRow.status === "succeeded" && refundRow.stripe_refund_id) {
    return { ok: true, stripeRefundId: refundRow.stripe_refund_id };
  }

  const targetPaymentIntentId =
    refundRow.payment_intent_id ?? booking.stripe_payment_intent_id;

  if (!targetPaymentIntentId) {
    await supabase
      .from("booking_refunds")
      .update({
        status: "failed",
        retryable: false,
        attempts: refundRow.attempts + 1,
        last_error: "Missing payment_intent_id",
        updated_at: new Date(nowMs).toISOString(),
      })
      .eq("id", refundRow.id)
      .neq("status", "succeeded");
    return { ok: false, retryable: false, error: "Missing payment_intent_id" };
  }

  let stripeRefundId: string | null = null;

  try {
    // Past Stripe's 24h idempotency window: inspect existing refunds on the PaymentIntent first
    const ageMs = nowMs - Date.parse(refundRow.created_at);
    if (ageMs > 23 * 3600_000) {
      const existing = await stripeClient.refunds.list(
        { payment_intent: targetPaymentIntentId, limit: 100 },
        { stripeAccount: stripeAccountId }
      );
      const match = existing.data.find((r) => r.metadata?.booking_refund_id === refundRow.id);
      if (match && match.status !== "failed" && match.status !== "canceled") {
        stripeRefundId = match.id;
      }
    }

    if (!stripeRefundId) {
      const created = await stripeClient.refunds.create(
        {
          payment_intent: targetPaymentIntentId,
          amount: refundRow.amount_minor,
          reason: "requested_by_customer",
          metadata: {
            booking_id: booking.id,
            booking_refund_id: refundRow.id,
          },
        },
        {
          stripeAccount: stripeAccountId,
          idempotencyKey: `booking-refund:${refundRow.id}`,
        }
      );
      stripeRefundId = created.id;
    }
  } catch (err) {
    const { retryable, message } = classifyStripeRefundError(err);
    const { data: updatedRefund, error: failUpdErr } = await supabase
      .from("booking_refunds")
      .update({
        status: "failed",
        retryable,
        attempts: refundRow.attempts + 1,
        last_error: message,
        updated_at: new Date(nowMs).toISOString(),
      })
      .eq("id", refundRow.id)
      .neq("status", "succeeded")
      .select("id")
      .maybeSingle();

    if (!failUpdErr && !updatedRefund) {
      const { data: currentRefund } = await supabase
        .from("booking_refunds")
        .select("status, stripe_refund_id")
        .eq("id", refundRow.id)
        .maybeSingle();
      if (currentRefund?.status === "succeeded") {
        return {
          ok: true,
          stripeRefundId: (currentRefund.stripe_refund_id as string | null) ?? undefined,
        };
      }
    }

    await supabase.from("booking_events").insert({
      store_id: booking.store_id,
      booking_id: booking.id,
      event_type: retryable ? "refund_retryable_failure" : "refund_permanent_rejection",
      actor_type: "stripe",
      metadata: { refund_id: refundRow.id, retryable, error: message },
    });

    return { ok: false, retryable, error: message };
  }

  // Stripe confirmed the refund -> settle refund row and booking balance atomically
  const { error: settleErr } = await supabase.rpc("settle_booking_refund_atomic", {
    p_store_id: booking.store_id,
    p_refund_id: refundRow.id,
    p_stripe_refund_id: stripeRefundId,
  });
  if (settleErr) {
    throw new Error(`settle_booking_refund_atomic failed: ${settleErr.message}`);
  }

  return { ok: true, stripeRefundId };
}

async function resolveOwnerContactAndOrigin(
  supabase: SupabaseClient,
  storeId: string
): Promise<{ websiteName: string; ownerEmail: string | null; siteOrigin: string; stripeAccountId: string | null }> {
  const { data: store, error: storeErr } = await supabase
    .from("stores")
    .select("id, name, subdomain, owner_id, stripe_account_id, contact_email")
    .eq("id", storeId)
    .maybeSingle();
  if (storeErr) throw new Error(`Failed to read website for booking webhook: ${storeErr.message}`);

  let ownerEmail: string | null = (store?.contact_email as string | null) ?? null;
  if (!ownerEmail && store?.owner_id) {
    try {
      const { data: userRes } = await supabase.auth.admin.getUserById(store.owner_id as string);
      ownerEmail = userRes?.user?.email ?? null;
    } catch {
      ownerEmail = null;
    }
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com";
  const siteOrigin = store?.subdomain
    ? `${baseUrl.replace(/\/+$/, "")}/store/${store.subdomain}`
    : baseUrl;

  return {
    websiteName: (store?.name as string) || "Website",
    ownerEmail,
    siteOrigin,
    stripeAccountId: (store?.stripe_account_id as string | null) ?? null,
  };
}

export async function resolveOwnerNotificationEmail(
  supabase: SupabaseClient,
  store: { contact_email?: string | null; owner_id?: string | null }
): Promise<string | null> {
  if (store.contact_email) return store.contact_email;
  if (!store.owner_id) return null;
  try {
    const { data } = await supabase.auth.admin.getUserById(store.owner_id);
    return data?.user?.email ?? null;
  } catch {
    return null;
  }
}

/**
 * Handles `checkout.session.completed` / `checkout.session.async_payment_succeeded` for `type = booking_deposit`.
 * Returns `true` if handled (so store/stall handlers skip it), `false` if not a booking deposit.
 */
export async function handleBookingCheckoutCompleted(
  supabase: SupabaseClient,
  event: Stripe.Event,
  deps?: BookingPaymentDeps
): Promise<boolean> {
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== "booking_deposit") return false;

  const storeId = session.metadata.store_id;
  const bookingId = session.metadata.booking_id;
  if (!storeId || !bookingId) return true;

  if (session.payment_status !== "paid") {
    return true;
  }

  const info = await resolveOwnerContactAndOrigin(supabase, storeId);
  if (!info.stripeAccountId || (event.account && event.account !== info.stripeAccountId)) {
    throw new Error("Stripe account mismatch for booking deposit webhook");
  }

  const { data: preBooking, error: preErr } = await supabase
    .from("bookings")
    .select("id, currency, deposit_amount_minor")
    .eq("store_id", storeId)
    .eq("id", bookingId)
    .maybeSingle();
  if (preErr) throw new Error(`Failed to read booking before payment: ${preErr.message}`);
  if (!preBooking) return true;

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;
  const paidAmountMinor = session.amount_total ?? 0;

  if (
    session.currency &&
    session.currency.toUpperCase() !== String(preBooking.currency).toUpperCase()
  ) {
    throw new Error(
      `Booking payment currency mismatch: expected ${preBooking.currency}, got ${session.currency}`
    );
  }
  if (
    typeof preBooking.deposit_amount_minor === "number" &&
    preBooking.deposit_amount_minor > 0 &&
    paidAmountMinor < preBooking.deposit_amount_minor
  ) {
    throw new Error(
      `Booking payment amount mismatch: expected at least ${preBooking.deposit_amount_minor}, got ${paidAmountMinor}`
    );
  }

  const { data: settings, error: settingsErr } = await supabase
    .from("booking_settings")
    .select("approval_mode, approval_expiry_hours")
    .eq("store_id", storeId)
    .maybeSingle();
  if (settingsErr) throw new Error(`Failed to read booking settings: ${settingsErr.message}`);

  // Atomic RPC records paid_at, paid_amount_minor, and (if late/cancelled/duplicate PI) inserts booking_refunds in ONE transaction
  const { data: rpcRows, error: rpcError } = await supabase.rpc("record_booking_payment_atomic", {
    p_store_id: storeId,
    p_booking_id: bookingId,
    p_paid_amount_minor: paidAmountMinor,
    p_payment_intent_id: paymentIntentId,
    p_checkout_session_id: session.id,
    p_approval_mode: settings?.approval_mode ?? "instant",
    p_approval_expiry_hours: settings?.approval_expiry_hours ?? 48,
  });

  if (rpcError) {
    throw new Error(`record_booking_payment_atomic failed: ${rpcError.message}`);
  }

  const res = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
  if (!res) return true;

  const { data: updatedBooking, error: readBookingErr } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();
  if (readBookingErr || !updatedBooking) {
    throw new Error(`Failed to read booking after payment: ${readBookingErr?.message ?? "not found"}`);
  }
  const booking = updatedBooking as BookingRecord;

  // Helper to execute a refund row and throw on retryable failure so Stripe retries the webhook
  const runRefundAndNotify = async (refundRow: BookingRefundRecord) => {
    const refRes = await executeBookingRefund({
      supabase,
      refundRow,
      booking,
      stripeAccountId: info.stripeAccountId!,
      deps,
    });
    if (!refRes.ok && refRes.retryable) {
      throw new Error(`Retryable booking refund failure: ${refRes.error ?? "unknown"}`);
    }
    if (refRes.ok && refundRow.kind === "late_payment_auto") {
      await Promise.all([
        sendBookingEmailOnce({
          supabase,
          booking,
          websiteName: info.websiteName,
          siteOrigin: info.siteOrigin,
          type: "client_late_payment_refunded",
          recipient: booking.client_email_snapshot,
          dedupKey: `late-refund:${refundRow.id}`,
          refundAmountMinor: refundRow.amount_minor,
          deps: deps?.emailDeps,
        }),
        sendBookingEmailOnce({
          supabase,
          booking,
          websiteName: info.websiteName,
          siteOrigin: info.siteOrigin,
          type: "owner_late_payment_refunded",
          recipient: info.ownerEmail,
          dedupKey: `late-refund:${refundRow.id}`,
          refundAmountMinor: refundRow.amount_minor,
          deps: deps?.emailDeps,
        }),
      ]);
    }
  };

  // On replay ('already_recorded'), recover any stranded pending/retryable refund rows & deduped emails
  if (res.outcome === "already_recorded") {
    const { data: strandedRefunds, error: refListErr } = await supabase
      .from("booking_refunds")
      .select("*")
      .eq("booking_id", bookingId);
    if (refListErr) throw new Error(`Failed to check stranded refunds: ${refListErr.message}`);

    const unresolved = ((strandedRefunds ?? []) as BookingRefundRecord[]).filter((r) => {
      const piMatch = !paymentIntentId || !r.payment_intent_id || r.payment_intent_id === paymentIntentId;
      return piMatch && (r.status === "pending" || (r.status === "failed" && r.retryable));
    });
    for (const r of unresolved) {
      await runRefundAndNotify(r);
    }

    // Also recover deduped confirmation/request emails if a previous attempt crashed before sending
    if (booking.status === "confirmed" || booking.status === "pending_approval") {
      const clientType =
        booking.status === "pending_approval" ? "client_requested" : "client_confirmed";
      await Promise.all([
        sendBookingEmailOnce({
          supabase,
          booking,
          websiteName: info.websiteName,
          siteOrigin: info.siteOrigin,
          type: clientType,
          recipient: booking.client_email_snapshot,
          dedupKey: `booked:${booking.id}`,
          deps: deps?.emailDeps,
        }),
        sendBookingEmailOnce({
          supabase,
          booking,
          websiteName: info.websiteName,
          siteOrigin: info.siteOrigin,
          type: "owner_new_booking",
          recipient: info.ownerEmail,
          dedupKey: `booked:${booking.id}`,
          deps: deps?.emailDeps,
        }),
      ]);
    }
    return true;
  }

  if ((res.outcome === "duplicate_payment" || res.outcome === "needs_late_refund") && res.refund_id) {
    const { data: refundRow, error: refReadErr } = await supabase
      .from("booking_refunds")
      .select("*")
      .eq("id", res.refund_id)
      .single();
    if (refReadErr || !refundRow) {
      throw new Error(`Failed to read refund row ${res.refund_id}: ${refReadErr?.message ?? "not found"}`);
    }
    await runRefundAndNotify(refundRow as BookingRefundRecord);
    return true;
  }

  const clientType =
    booking.status === "pending_approval" ? "client_requested" : "client_confirmed";
  await Promise.all([
    sendBookingEmailOnce({
      supabase,
      booking,
      websiteName: info.websiteName,
      siteOrigin: info.siteOrigin,
      type: clientType,
      recipient: booking.client_email_snapshot,
      dedupKey: `booked:${booking.id}`,
      deps: deps?.emailDeps,
    }),
    sendBookingEmailOnce({
      supabase,
      booking,
      websiteName: info.websiteName,
      siteOrigin: info.siteOrigin,
      type: "owner_new_booking",
      recipient: info.ownerEmail,
      dedupKey: `booked:${booking.id}`,
      deps: deps?.emailDeps,
    }),
  ]);

  return true;
}

export async function handleBookingCheckoutExpired(
  supabase: SupabaseClient,
  event: Stripe.Event
): Promise<boolean> {
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== "booking_deposit") return false;
  const bookingId = session.metadata.booking_id;
  const storeId = session.metadata.store_id;
  if (!bookingId || !storeId) return true;

  const { data: updated, error: updateErr } = await supabase
    .from("bookings")
    .update({ status: "expired" })
    .eq("store_id", storeId)
    .eq("id", bookingId)
    .eq("status", "held")
    .select("id")
    .maybeSingle();

  if (updateErr) {
    throw new Error(`Failed to expire booking ${bookingId} on checkout.session.expired: ${updateErr.message}`);
  }

  if (updated) {
    const { error: evErr } = await supabase.from("booking_events").insert({
      store_id: storeId,
      booking_id: bookingId,
      event_type: "checkout_expired",
      actor_type: "stripe",
      from_status: "held",
      to_status: "expired",
      metadata: { session_id: session.id },
    });
    if (evErr) {
      console.error("[bookings/webhook] failed to log checkout_expired event:", evErr.message);
    }
  }

  return true;
}

export async function handleBookingChargeRefunded(
  supabase: SupabaseClient,
  event: Stripe.Event
): Promise<boolean> {
  const charge = event.data.object as Stripe.Charge;
  const pi =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id ?? null;
  if (!pi) return false;

  const { data: booking, error: bErr } = await supabase
    .from("bookings")
    .select("id, store_id, paid_amount_minor, refunded_amount_minor, payment_status")
    .eq("stripe_payment_intent_id", pi)
    .maybeSingle();
  if (bErr) throw new Error(`Failed to match booking for charge.refunded: ${bErr.message}`);

  if (!booking) {
    // Also check duplicate-PI refunds so they never fall through to the store-order handler
    const { data: dupRef, error: dupRefErr } = await supabase
      .from("booking_refunds")
      .select("id")
      .eq("payment_intent_id", pi)
      .maybeSingle();
    if (dupRefErr) {
      throw new Error(`Failed to check duplicate booking refund for charge.refunded: ${dupRefErr.message}`);
    }
    return Boolean(dupRef);
  }

  const amountRefunded = charge.amount_refunded ?? 0;
  const nextRefunded = Math.max(booking.refunded_amount_minor ?? 0, amountRefunded);
  const nextPaymentStatus =
    booking.payment_status === "late_payment_refunded"
      ? "late_payment_refunded"
      : nextRefunded >= (booking.paid_amount_minor ?? 0) && nextRefunded > 0
        ? "refunded"
        : nextRefunded > 0
          ? "partially_refunded"
          : booking.payment_status;

  const { error: updateErr } = await supabase
    .from("bookings")
    .update({
      refunded_amount_minor: nextRefunded,
      payment_status: nextPaymentStatus,
    })
    .eq("id", booking.id);

  if (updateErr) {
    throw new Error(`Failed to update booking ${booking.id} on charge.refunded: ${updateErr.message}`);
  }

  return true;
}

/**
 * Retry sweeper for expired approval requests, pending/retryable refunds, and
 * client expiry notices (including crash recovery / retryable email failures).
 * Runs once a day through GET /api/cron/bookings (approved by the founder).
 * Works through backlogs in batches of 25 within the route's 60s maxDuration,
 * isolating failing rows so they never loop or block later rows, while keeping
 * one-refund protection intact across overlapping runs.
 */
export async function sweepPendingBookingWork(
  supabase: SupabaseClient,
  deps?: BookingPaymentDeps
): Promise<{
  approvalsExpired: number;
  refundsRetried: number;
  refundsSucceeded: number;
  expiryEmailsSent: number;
}> {
  const BATCH_SIZE = 25;
  const MAX_WAVES = 40;
  const MAX_SCAN_PAGES = 40;
  const MAX_FAILED_EXCLUSIONS = 100;
  const NOTIFICATION_CLAIM_WINDOW_MS = 23 * 3600_000;
  const DEFAULT_SWEEP_BUDGET_MS = 45_000;
  const DEFAULT_EMAIL_RETRY_DELAYS_MS = [400, 1200];

  const nowFn = deps?.now ?? Date.now;
  const startedAtMs = nowFn();
  const budgetMs = deps?.sweepBudgetMs ?? DEFAULT_SWEEP_BUDGET_MS;
  const emailRetryDelaysMs = deps?.emailRetryDelaysMs ?? DEFAULT_EMAIL_RETRY_DELAYS_MS;
  const hasBudget = (reserveMs = 0) => nowFn() + reserveMs - startedAtMs < budgetMs;

  const emailDeps: BookingEmailDeps | undefined =
    deps?.emailDeps || deps?.sleep
      ? { ...deps?.emailDeps, ...(deps?.sleep ? { sleep: deps.sleep } : {}) }
      : undefined;

  let approvalsExpired = 0;
  let refundsRetried = 0;
  let refundsSucceeded = 0;
  let expiryEmailsSent = 0;

  const attemptedApprovalIds = new Set<string>();
  const failedApprovalIds = new Set<string>();
  const attemptedRefundIds = new Set<string>();
  const failedRefundIds = new Set<string>();
  const attemptedEmailBookingIds = new Set<string>();

  let approvalsDone = false;
  let refundsDone = false;
  let emailsScanDone = false;
  let emailScanPage = 0;
  const cutoffIso = new Date(startedAtMs - 7 * 24 * 3600_000).toISOString();

  const isNotificationDue = (
    existing:
      | {
          status: string;
          retryable: boolean;
          outcome_unknown?: boolean | null;
          attempts: number;
          next_retry_at: string | null;
          lease_until: string | null;
          created_at?: string | null;
        }
      | undefined,
    nowMs: number
  ): boolean => {
    if (!existing) return true;
    if (existing.status === "sent") return false;
    if (existing.status === "failed") {
      // Sticky unknown outcome stays strictly inside Resend's 23h idempotency window.
      if (
        existing.outcome_unknown &&
        existing.created_at &&
        nowMs - Date.parse(existing.created_at) >= NOTIFICATION_CLAIM_WINDOW_MS
      ) {
        return false;
      }
      if (!existing.retryable || existing.attempts >= 5) return false;
      if (existing.next_retry_at && Date.parse(existing.next_retry_at) > nowMs) return false;
      return true;
    }
    if (existing.status === "pending") {
      // Unknown outcome (crash mid-send / network timeout): stay strictly inside Resend's 23h idempotency window.
      if (existing.created_at && nowMs - Date.parse(existing.created_at) >= NOTIFICATION_CLAIM_WINDOW_MS) {
        return false;
      }
      if (existing.attempts >= 5) return false;
      if (existing.lease_until && Date.parse(existing.lease_until) > nowMs) return false;
      return true;
    }
    return false;
  };

  const filterDueBatch = async (rows: BookingRecord[]): Promise<BookingRecord[]> => {
    const withEmail = rows.filter(
      (b) =>
        !attemptedEmailBookingIds.has(b.id) &&
        b.client_email_snapshot &&
        b.client_email_snapshot.trim() !== "" &&
        b.client_email_snapshot !== "[redacted]"
    );
    if (withEmail.length === 0) return [];

    const ids = withEmail.map((b) => b.id);
    const { data: existingNotifs, error: notifErr } = await supabase
      .from("booking_notifications")
      .select("booking_id, status, retryable, outcome_unknown, attempts, next_retry_at, lease_until, created_at")
      .in("booking_id", ids)
      .eq("channel", "email")
      .eq("notification_type", "client_request_expired");

    if (notifErr) {
      console.error("[bookings/sweeper] failed to read expiry notifications:", notifErr.message);
      return [];
    }

    const notifByBooking = new Map<
      string,
      {
        booking_id: string;
        status: string;
        retryable: boolean;
        outcome_unknown?: boolean | null;
        attempts: number;
        next_retry_at: string | null;
        lease_until: string | null;
        created_at?: string | null;
      }
    >();
    for (const n of (existingNotifs ?? []) as Array<{
      booking_id: string;
      status: string;
      retryable: boolean;
      outcome_unknown?: boolean | null;
      attempts: number;
      next_retry_at: string | null;
      lease_until: string | null;
      created_at?: string | null;
    }>) {
      notifByBooking.set(n.booking_id, n);
    }

    const nowMs = nowFn();
    return withEmail.filter((b) => isNotificationDue(notifByBooking.get(b.id), nowMs));
  };

  for (let wave = 0; wave < MAX_WAVES && hasBudget(); wave += 1) {
    const waveJustExpiredIds = new Set<string>();

    // 1. Atomically expire overdue pending_approval requests (frees slot + queues full deposit refund once)
    if (!approvalsDone && hasBudget()) {
      const baseApprovalQuery = supabase
        .from("bookings")
        .select("id, store_id")
        .eq("status", "pending_approval")
        .not("approval_expires_at", "is", null)
        .lte("approval_expires_at", new Date(nowFn()).toISOString());

      const filteredApprovalQuery =
        failedApprovalIds.size > 0
          ? baseApprovalQuery.not("id", "in", `(${[...failedApprovalIds].join(",")})`)
          : baseApprovalQuery;

      const { data: overdueApprovals, error: expErr } = await filteredApprovalQuery
        .order("approval_expires_at", { ascending: true })
        .limit(BATCH_SIZE);

      if (expErr) {
        console.error("[bookings/sweeper] failed to read overdue approvals:", expErr.message);
        approvalsDone = true;
      } else {
        const rows = (overdueApprovals ?? []) as Array<{ id: string; store_id: string }>;
        const unseen = rows.filter((r) => !attemptedApprovalIds.has(r.id));
        if (unseen.length === 0) {
          approvalsDone = true;
        } else {
          for (const row of unseen) {
            if (!hasBudget()) break;
            attemptedApprovalIds.add(row.id);
            try {
              const { data: rpcRows, error: rpcErr } = await supabase.rpc(
                "expire_booking_approval_atomic",
                {
                  p_store_id: row.store_id,
                  p_booking_id: row.id,
                }
              );
              if (rpcErr) {
                console.error(
                  `[bookings/sweeper] expire_booking_approval_atomic failed for ${row.id}:`,
                  rpcErr.message
                );
                failedApprovalIds.add(row.id);
                continue;
              }
              const res = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
              if (res?.outcome === "expired_with_refund" || res?.outcome === "expired_no_refund") {
                approvalsExpired += 1;
                waveJustExpiredIds.add(row.id);
              } else {
                failedApprovalIds.add(row.id);
              }
            } catch (rowErr) {
              console.error(
                `[bookings/sweeper] expire_booking_approval_atomic threw for ${row.id}:`,
                rowErr instanceof Error ? rowErr.message : String(rowErr)
              );
              failedApprovalIds.add(row.id);
            }
          }
          if (rows.length < BATCH_SIZE || failedApprovalIds.size >= MAX_FAILED_EXCLUSIONS) {
            approvalsDone = true;
          }
        }
      }
    }

    // 2. Execute pending/retryable refunds (including any newly queued approval_expired refunds from step 1)
    if ((!refundsDone || waveJustExpiredIds.size > 0) && hasBudget()) {
      const baseRefundQuery = supabase
        .from("booking_refunds")
        .select("*, stores!inner(stripe_account_id)")
        .not("stores.stripe_account_id", "is", null)
        .or("status.eq.pending,and(status.eq.failed,retryable.eq.true)")
        .lt("attempts", 8);

      const filteredRefundQuery =
        failedRefundIds.size > 0
          ? baseRefundQuery.not("id", "in", `(${[...failedRefundIds].join(",")})`)
          : baseRefundQuery;

      const { data: pendingRefunds, error } = await filteredRefundQuery
        .order("created_at", { ascending: true })
        .limit(BATCH_SIZE);

      if (error) {
        console.error("[bookings/sweeper] failed to read pending refunds:", error.message);
        refundsDone = true;
      } else {
        const rows = (pendingRefunds ?? []) as BookingRefundRecord[];
        const unseen = rows.filter((r) => !attemptedRefundIds.has(r.id));
        if (unseen.length === 0) {
          refundsDone = true;
        } else {
          for (const row of unseen) {
            if (!hasBudget()) break;
            attemptedRefundIds.add(row.id);
            try {
              const { data: booking, error: bErr } = await supabase
                .from("bookings")
                .select("id, store_id, paid_amount_minor, stripe_payment_intent_id")
                .eq("id", row.booking_id)
                .maybeSingle();
              if (bErr || !booking) {
                failedRefundIds.add(row.id);
                continue;
              }

              const info = await resolveOwnerContactAndOrigin(supabase, row.store_id);
              if (!info.stripeAccountId) {
                failedRefundIds.add(row.id);
                continue;
              }

              refundsRetried += 1;
              const res = await executeBookingRefund({
                supabase,
                refundRow: row,
                booking: booking as Pick<
                  BookingRecord,
                  "id" | "store_id" | "paid_amount_minor" | "stripe_payment_intent_id"
                >,
                stripeAccountId: info.stripeAccountId,
                nowMs: nowFn(),
                deps,
              });
              if (res.ok) {
                refundsSucceeded += 1;
              } else {
                failedRefundIds.add(row.id);
              }
            } catch (rowErr) {
              console.error(
                `[bookings/sweeper] refund ${row.id} failed unexpectedly:`,
                rowErr instanceof Error ? rowErr.message : String(rowErr)
              );
              failedRefundIds.add(row.id);
            }
          }
          if (rows.length < BATCH_SIZE || failedRefundIds.size >= MAX_FAILED_EXCLUSIONS) {
            refundsDone = true;
          }
        }
      }
    }

    // 3. Send (or recover after a crash / retryable send error) client_request_expired emails.
    // Page through recent expired approval bookings until we collect up to 25 per wave that
    // actually need an expiry notice, so older already-sent rows never starve newer notices.
    if ((!emailsScanDone || waveJustExpiredIds.size > 0) && hasBudget()) {
      const dueMap = new Map<string, BookingRecord>();

      if (waveJustExpiredIds.size > 0) {
        const justExpiredRows: BookingRecord[] = [];
        for (const id of waveJustExpiredIds) {
          if (!hasBudget()) break;
          const { data: b } = await supabase.from("bookings").select("*").eq("id", id).maybeSingle();
          if (b) justExpiredRows.push(b as BookingRecord);
        }
        for (const b of await filterDueBatch(justExpiredRows)) {
          dueMap.set(b.id, b);
        }
      }

      while (!emailsScanDone && emailScanPage < MAX_SCAN_PAGES && dueMap.size < BATCH_SIZE && hasBudget()) {
        const from = emailScanPage * BATCH_SIZE;
        const to = from + BATCH_SIZE - 1;
        const { data: pageRows, error: recentExpErr } = await supabase
          .from("bookings")
          .select("*")
          .eq("status", "expired")
          .not("approval_expires_at", "is", null)
          .gte("updated_at", cutoffIso)
          .order("updated_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to);

        if (recentExpErr) {
          console.error(
            "[bookings/sweeper] failed to read expired approval bookings for notices:",
            recentExpErr.message
          );
          emailsScanDone = true;
          break;
        }

        const rows = (pageRows ?? []) as BookingRecord[];
        if (rows.length === 0) {
          emailsScanDone = true;
          break;
        }

        const unseen = rows.filter((b) => !dueMap.has(b.id) && !attemptedEmailBookingIds.has(b.id));
        for (const b of await filterDueBatch(unseen)) {
          dueMap.set(b.id, b);
        }
        emailScanPage += 1;

        if (rows.length < BATCH_SIZE) {
          emailsScanDone = true;
          break;
        }
      }

      if (emailScanPage >= MAX_SCAN_PAGES) {
        emailsScanDone = true;
      }

      for (const booking of dueMap.values()) {
        if (!hasBudget()) break;
        attemptedEmailBookingIds.add(booking.id);
        try {
          const info = await resolveOwnerContactAndOrigin(supabase, booking.store_id);
          const paidMinor = booking.paid_amount_minor ?? 0;
          const refundSucceeded =
            paidMinor > 0 &&
            (booking.payment_status === "refunded" ||
              (booking.refunded_amount_minor ?? 0) >= paidMinor);

          let refundPermanentlyFailed = false;
          if (paidMinor > 0 && !refundSucceeded) {
            const refQuery = supabase.from("booking_refunds").select("status, retryable");
            if (typeof refQuery.eq === "function") {
              const { data: refRows } = await refQuery.eq("booking_id", booking.id);
              const list = (refRows ?? []) as Array<{ status: string; retryable: boolean }>;
              if (
                list.length > 0 &&
                list.some((r) => r.status === "failed" && !r.retryable) &&
                !list.some(
                  (r) =>
                    r.status === "succeeded" ||
                    r.status === "pending" ||
                    (r.status === "failed" && r.retryable)
                )
              ) {
                refundPermanentlyFailed = true;
              }
            }
          }

          const emailRes = await sendBookingEmailOnce({
            supabase,
            booking,
            websiteName: info.websiteName,
            siteOrigin: info.siteOrigin,
            type: "client_request_expired",
            recipient: booking.client_email_snapshot,
            dedupKey: `approval-expired:${booking.id}`,
            refundAmountMinor: paidMinor > 0 ? paidMinor : undefined,
            refundSucceeded,
            refundPermanentlyFailed,
            inRunRetryDelaysMs: emailRetryDelaysMs,
            canRetry: (delayMs) => hasBudget(delayMs + 500),
            deps: emailDeps,
          });
          if (emailRes.sent) {
            expiryEmailsSent += 1;
          }
        } catch (emailErr) {
          console.error(
            `[bookings/sweeper] expiry email for booking ${booking.id} failed unexpectedly:`,
            emailErr instanceof Error ? emailErr.message : String(emailErr)
          );
        }
      }
    }

    if (approvalsDone && refundsDone && emailsScanDone) {
      break;
    }
  }

  return { approvalsExpired, refundsRetried, refundsSucceeded, expiryEmailsSent };
}

/**
 * Releases a newly held booking slot if Stripe Checkout session creation fails.
 * Only reports the slot as released when the DB update actually succeeded.
 */
export async function releaseHeldBookingOnCheckoutFailure(opts: {
  supabase: SupabaseClient;
  storeId: string;
  bookingId: string;
  errorMessage: string;
}): Promise<{ released: boolean; message: string }> {
  const { supabase, storeId, bookingId, errorMessage } = opts;
  const { data: releasedRow, error: releaseErr } = await supabase
    .from("bookings")
    .update({ status: "expired" })
    .eq("store_id", storeId)
    .eq("id", bookingId)
    .eq("status", "held")
    .select("id")
    .maybeSingle();

  const released = !releaseErr && Boolean(releasedRow);
  if (releaseErr) {
    console.error(`[bookings/book] failed to release held booking ${bookingId}:`, releaseErr.message);
  }

  const { error: evErr } = await supabase.from("booking_events").insert({
    store_id: storeId,
    booking_id: bookingId,
    event_type: "checkout_creation_failed",
    actor_type: "system",
    from_status: "held",
    to_status: released ? "expired" : "held",
    metadata: {
      error: errorMessage,
      hold_released: released,
      ...(releaseErr ? { release_error: releaseErr.message } : {}),
    },
  });
  if (evErr) {
    console.error(`[bookings/book] failed to log checkout_creation_failed for ${bookingId}:`, evErr.message);
  }

  return {
    released,
    message: released
      ? "Could not start payment right now. Your time slot was released, so please try again."
      : "Could not start payment right now. Please wait a few minutes and try again if the time still shows as held.",
  };
}

export const DEFAULT_ON_DEMAND_EXPIRE_LIMIT = 10;

export interface OnDemandExpiryResult {
  expiredBookingIds: string[];
  refundIds: string[];
}

/**
 * Fast DB-only expiry of overdue `pending_approval` requests for ONE website.
 * Uses `expire_booking_approval_atomic` (which re-checks `status = 'pending_approval'`
 * and `approval_expires_at <= now()` inside a row lock) so slots free immediately without
 * waiting on Stripe or Resend. Never throws so the booking page / availability still loads
 * even if clearing fails.
 */
export async function expireOverdueApprovalsForWebsite(
  supabase: SupabaseClient,
  storeId: string,
  opts?: { limit?: number; nowIso?: string }
): Promise<OnDemandExpiryResult> {
  const limit = Math.max(1, opts?.limit ?? DEFAULT_ON_DEMAND_EXPIRE_LIMIT);
  const nowIso = opts?.nowIso ?? new Date().toISOString();
  const expiredBookingIds: string[] = [];
  const refundIds: string[] = [];

  try {
    const { data: overdueRows, error } = await supabase
      .from("bookings")
      .select("id")
      .eq("store_id", storeId)
      .eq("status", "pending_approval")
      .not("approval_expires_at", "is", null)
      .lte("approval_expires_at", nowIso)
      .order("approval_expires_at", { ascending: true })
      .limit(limit);

    if (error) {
      console.error(`[bookings/on-demand-expiry] failed to list overdue approvals for ${storeId}:`, error.message);
      return { expiredBookingIds, refundIds };
    }

    for (const row of (overdueRows ?? []) as Array<{ id: string }>) {
      try {
        const { data: rpcRows, error: rpcErr } = await supabase.rpc("expire_booking_approval_atomic", {
          p_store_id: storeId,
          p_booking_id: row.id,
        });
        if (rpcErr) {
          console.error(
            `[bookings/on-demand-expiry] expire_booking_approval_atomic failed for ${row.id}:`,
            rpcErr.message
          );
          continue;
        }
        const res = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
        if (res?.outcome === "expired_with_refund" || res?.outcome === "expired_no_refund") {
          expiredBookingIds.push(row.id);
          if (res.refund_id) {
            refundIds.push(String(res.refund_id));
          }
        }
      } catch (rowErr) {
        console.error(
          `[bookings/on-demand-expiry] unexpected error expiring ${row.id}:`,
          rowErr instanceof Error ? rowErr.message : String(rowErr)
        );
      }
    }
  } catch (err) {
    console.error(
      `[bookings/on-demand-expiry] failed for website ${storeId}:`,
      err instanceof Error ? err.message : String(err)
    );
  }

  return { expiredBookingIds, refundIds };
}

/**
 * Post-response settlement for approvals that were just expired on demand:
 * runs queued Stripe refunds and sends `client_request_expired` emails.
 * Never throws; any unfinished refund or email stays durably queued for the daily cron job.
 */
export async function settleExpiredApprovalsInBackground(
  supabase: SupabaseClient,
  storeId: string,
  expired: OnDemandExpiryResult,
  deps?: BookingPaymentDeps
): Promise<{ refundsSucceeded: number; expiryEmailsSent: number }> {
  let refundsSucceeded = 0;
  let expiryEmailsSent = 0;

  if (expired.expiredBookingIds.length === 0 && expired.refundIds.length === 0) {
    return { refundsSucceeded, expiryEmailsSent };
  }

  let info: { websiteName: string; ownerEmail: string | null; siteOrigin: string; stripeAccountId: string | null };
  try {
    info = await resolveOwnerContactAndOrigin(supabase, storeId);
  } catch (err) {
    console.error(
      `[bookings/on-demand-expiry] failed to resolve website ${storeId} for background settlement:`,
      err instanceof Error ? err.message : String(err)
    );
    return { refundsSucceeded, expiryEmailsSent };
  }

  // 1. Execute queued refunds for this website's just-expired bookings
  if (info.stripeAccountId && expired.refundIds.length > 0) {
    for (const refundId of expired.refundIds) {
      try {
        const { data: refundRow, error: refErr } = await supabase
          .from("booking_refunds")
          .select("*")
          .eq("id", refundId)
          .eq("store_id", storeId)
          .maybeSingle();
        if (refErr || !refundRow) continue;
        const r = refundRow as BookingRefundRecord;
        if (r.status === "succeeded" || (r.status === "failed" && !r.retryable)) continue;

        const { data: booking, error: bErr } = await supabase
          .from("bookings")
          .select("id, store_id, paid_amount_minor, stripe_payment_intent_id")
          .eq("id", r.booking_id)
          .eq("store_id", storeId)
          .maybeSingle();
        if (bErr || !booking) continue;

        const res = await executeBookingRefund({
          supabase,
          refundRow: r,
          booking: booking as Pick<
            BookingRecord,
            "id" | "store_id" | "paid_amount_minor" | "stripe_payment_intent_id"
          >,
          stripeAccountId: info.stripeAccountId,
          deps,
        });
        if (res.ok) refundsSucceeded += 1;
      } catch (err) {
        console.error(
          `[bookings/on-demand-expiry] background refund ${refundId} failed:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  // 2. Send deduped client_request_expired emails for each just-expired booking
  for (const bookingId of expired.expiredBookingIds) {
    try {
      const { data: bookingRow, error: bErr } = await supabase
        .from("bookings")
        .select("*")
        .eq("id", bookingId)
        .eq("store_id", storeId)
        .maybeSingle();
      if (bErr || !bookingRow) continue;
      const booking = bookingRow as BookingRecord;
      if (
        !booking.client_email_snapshot ||
        booking.client_email_snapshot.trim() === "" ||
        booking.client_email_snapshot === "[redacted]"
      ) {
        continue;
      }

      const paidMinor = booking.paid_amount_minor ?? 0;
      const refundSucceeded =
        paidMinor > 0 &&
        (booking.payment_status === "refunded" ||
          (booking.refunded_amount_minor ?? 0) >= paidMinor);

      let refundPermanentlyFailed = false;
      if (paidMinor > 0 && !refundSucceeded) {
        const { data: refRows } = await supabase
          .from("booking_refunds")
          .select("status, retryable")
          .eq("booking_id", booking.id);
        const list = (refRows ?? []) as Array<{ status: string; retryable: boolean }>;
        if (
          list.length > 0 &&
          list.some((r) => r.status === "failed" && !r.retryable) &&
          !list.some(
            (r) =>
              r.status === "succeeded" ||
              r.status === "pending" ||
              (r.status === "failed" && r.retryable)
          )
        ) {
          refundPermanentlyFailed = true;
        }
      }

      const bgEmailDeps: BookingEmailDeps | undefined =
        deps?.emailDeps || deps?.sleep
          ? { ...deps?.emailDeps, ...(deps?.sleep ? { sleep: deps.sleep } : {}) }
          : undefined;
      const emailRes = await sendBookingEmailOnce({
        supabase,
        booking,
        websiteName: info.websiteName,
        siteOrigin: info.siteOrigin,
        type: "client_request_expired",
        recipient: booking.client_email_snapshot,
        dedupKey: `approval-expired:${booking.id}`,
        refundAmountMinor: paidMinor > 0 ? paidMinor : undefined,
        refundSucceeded,
        refundPermanentlyFailed,
        inRunRetryDelaysMs: deps?.emailRetryDelaysMs ?? [400, 1200],
        deps: bgEmailDeps,
      });
      if (emailRes.sent) expiryEmailsSent += 1;
    } catch (err) {
      console.error(
        `[bookings/on-demand-expiry] background expiry email for ${bookingId} failed:`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  return { refundsSucceeded, expiryEmailsSent };
}

/**
 * Clears overdue approval requests for ONE website immediately in the DB (fast, bounded,
 * error-safe) and schedules Stripe refund + client expiry email work to run after the
 * response is sent.
 */
export async function freeExpiredSlotsForWebsite(
  supabase: SupabaseClient,
  storeId: string,
  opts?: {
    limit?: number;
    nowIso?: string;
    deps?: BookingPaymentDeps;
    schedule?: (work: () => Promise<unknown>) => void;
  }
): Promise<OnDemandExpiryResult> {
  const expired = await expireOverdueApprovalsForWebsite(supabase, storeId, {
    limit: opts?.limit,
    nowIso: opts?.nowIso,
  });

  if (expired.expiredBookingIds.length > 0 || expired.refundIds.length > 0) {
    const work = () => settleExpiredApprovalsInBackground(supabase, storeId, expired, opts?.deps);
    if (opts?.schedule) {
      opts.schedule(work);
    } else {
      try {
        const { after } = await import("next/server");
        after(async () => {
          await work();
        });
      } catch {
        // Outside Next.js request scope (e.g. unit tests / scripts): run unawaited
        void work().catch((err) => {
          console.error(
            "[bookings/on-demand-expiry] detached settlement failed:",
            err instanceof Error ? err.message : String(err)
          );
        });
      }
    }
  }

  return expired;
}
