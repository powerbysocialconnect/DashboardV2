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
      .eq("id", refundRow.id);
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
    await supabase
      .from("booking_refunds")
      .update({
        status: "failed",
        retryable,
        attempts: refundRow.attempts + 1,
        last_error: message,
        updated_at: new Date(nowMs).toISOString(),
      })
      .eq("id", refundRow.id);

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
  const { data: store } = await supabase
    .from("stores")
    .select("id, name, subdomain, owner_id, stripe_account_id, contact_email")
    .eq("id", storeId)
    .maybeSingle();

  let ownerEmail: string | null = (store?.contact_email as string | null) ?? null;
  if (!ownerEmail && store?.owner_id) {
    try {
      const { data: userRes } = await supabase.auth.admin.getUserById(store.owner_id as string);
      ownerEmail = userRes?.user?.email ?? null;
    } catch {
      ownerEmail = null;
    }
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:3000";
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

  const { data: preBooking } = await supabase
    .from("bookings")
    .select("id, currency, deposit_amount_minor")
    .eq("store_id", storeId)
    .eq("id", bookingId)
    .maybeSingle();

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

  const { data: settings } = await supabase
    .from("booking_settings")
    .select("approval_mode, approval_expiry_hours")
    .eq("store_id", storeId)
    .maybeSingle();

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
  if (!res || res.outcome === "already_recorded") {
    return true;
  }

  const { data: updatedBooking } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();
  if (!updatedBooking) return true;
  const booking = updatedBooking as BookingRecord;

  if (res.outcome === "duplicate_payment" && res.refund_id) {
    const { data: refundRow } = await supabase
      .from("booking_refunds")
      .select("*")
      .eq("id", res.refund_id)
      .single();
    if (refundRow) {
      await executeBookingRefund({
        supabase,
        refundRow: refundRow as BookingRefundRecord,
        booking,
        stripeAccountId: info.stripeAccountId,
        deps,
      });
    }
    return true;
  }

  if (res.outcome === "needs_late_refund" && res.refund_id) {
    const { data: refundRow } = await supabase
      .from("booking_refunds")
      .select("*")
      .eq("id", res.refund_id)
      .single();

    if (refundRow) {
      const refRes = await executeBookingRefund({
        supabase,
        refundRow: refundRow as BookingRefundRecord,
        booking,
        stripeAccountId: info.stripeAccountId,
        deps,
      });

      if (refRes.ok) {
        await Promise.all([
          sendBookingEmailOnce({
            supabase,
            booking,
            websiteName: info.websiteName,
            siteOrigin: info.siteOrigin,
            type: "client_late_payment_refunded",
            recipient: booking.client_email_snapshot,
            dedupKey: `late-refund:${refundRow.id}`,
            refundAmountMinor: paidAmountMinor,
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
            refundAmountMinor: paidAmountMinor,
            deps: deps?.emailDeps,
          }),
        ]);
      }
    }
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

  const { data: updated } = await supabase
    .from("bookings")
    .update({ status: "expired" })
    .eq("store_id", storeId)
    .eq("id", bookingId)
    .eq("status", "held")
    .select("id")
    .maybeSingle();

  if (updated) {
    await supabase.from("booking_events").insert({
      store_id: storeId,
      booking_id: bookingId,
      event_type: "checkout_expired",
      actor_type: "stripe",
      from_status: "held",
      to_status: "expired",
      metadata: { session_id: session.id },
    });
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

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, store_id, paid_amount_minor, refunded_amount_minor, payment_status")
    .eq("stripe_payment_intent_id", pi)
    .maybeSingle();

  if (!booking) return false;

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

  await supabase
    .from("bookings")
    .update({
      refunded_amount_minor: nextRefunded,
      payment_status: nextPaymentStatus,
    })
    .eq("id", booking.id);

  return true;
}
