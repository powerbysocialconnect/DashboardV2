import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError } from "@/lib/bookings/serverAuth";
import { evaluateClientCancellation } from "@/lib/bookings/rules";
import { executeBookingRefund, expireBookingCheckoutSessionBestEffort, resolveOwnerNotificationEmail } from "@/lib/bookings/payments";
import { sendBookingEmailOnce } from "@/lib/bookings/emails";
import { loadBookingByManageToken } from "../route";
import type { BookingRecord, BookingRefundRecord } from "@/lib/bookings/types";

export const dynamic = "force-dynamic";

const CancelBodySchema = z.object({
  reason: z.string().trim().max(500).optional().default(""),
});

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ subdomain: string; token: string }> }
) {
  try {
    const { subdomain, token } = await props.params;
    const body = await request.json().catch(() => ({}));
    const parsed = CancelBodySchema.safeParse(body);
    const reason = parsed.success ? parsed.data.reason : "";

    const { admin, store, booking } = await loadBookingByManageToken(subdomain, token);
    const policy = evaluateClientCancellation({
      status: booking.status,
      startsAtMs: Date.parse(booking.starts_at),
      originalStartsAtMs: Date.parse(booking.original_starts_at),
      nowMs: Date.now(),
      cancelCutoffHours: booking.policy_snapshot?.cancel_cutoff_hours ?? 24,
      paidAmountMinor: booking.paid_amount_minor,
      refundedAmountMinor: booking.refunded_amount_minor,
    });

    if (!policy.canClientCancel) {
      throw new BookingApiError(policy.reason, 409, "CANNOT_CANCEL");
    }

    const { data: updated, error } = await admin.rpc("transition_booking_status_atomic", {
      p_store_id: store.id,
      p_booking_id: booking.id,
      p_allowed_from: ["held", "pending_approval", "confirmed"],
      p_to_status: "cancelled",
      p_actor_type: "visitor",
      p_actor_id: null,
      p_cancelled_by: "client",
      p_cancellation_reason: reason,
    });
    if (error) throw new BookingApiError("This booking could not be cancelled.", 409);
    const cancelled = updated as BookingRecord;

    if (booking.status === "held" && booking.stripe_checkout_session_id) {
      await expireBookingCheckoutSessionBestEffort({
        sessionId: booking.stripe_checkout_session_id,
        stripeAccountId: store.stripe_account_id,
      });
    }

    let refundedMinor = 0;
    let refundPending = false;
    let refundWarning: string | null = null;
    if (policy.refundEligible && policy.refundAmountMinor > 0) {
      const { data: refRow, error: refErr } = await admin.rpc("create_booking_refund_atomic", {
        p_store_id: store.id,
        p_booking_id: booking.id,
        p_amount_minor: policy.refundAmountMinor,
        p_kind: "client_cancel",
        p_reason: reason || "Client cancelled within free cancellation window",
        p_created_by: null,
      });
      if (refErr || !refRow) {
        const { error: evErr } = await admin.from("booking_events").insert({
          store_id: store.id,
          booking_id: booking.id,
          event_type: "refund_not_started",
          actor_type: "system",
          from_status: cancelled.status,
          to_status: cancelled.status,
          metadata: {
            amount_minor: policy.refundAmountMinor,
            kind: "client_cancel",
            error: refErr?.message ?? "create_booking_refund_atomic returned no row",
          },
        });
        if (evErr) {
          console.error("[bookings/manage/cancel] failed to persist refund_not_started event:", evErr.message);
        }
        refundPending = true;
        refundWarning = "Your booking is cancelled, but your deposit refund is still to be processed.";
      } else if (!store.stripe_account_id) {
        await admin
          .from("booking_refunds")
          .update({ status: "failed", retryable: true, last_error: "Stripe account not connected", updated_at: new Date().toISOString() })
          .eq("id", (refRow as BookingRefundRecord).id);
        refundPending = true;
        refundWarning = "Your booking is cancelled, but your deposit refund is still to be processed.";
      } else {
        const exec = await executeBookingRefund({
          supabase: admin,
          refundRow: refRow as BookingRefundRecord,
          booking: cancelled,
          stripeAccountId: store.stripe_account_id,
        });
        if (exec.ok) {
          refundedMinor = policy.refundAmountMinor;
        } else {
          refundPending = true;
          refundWarning = "Your booking is cancelled, but your deposit refund is still to be processed.";
        }
      }
    }

    const siteOrigin = `${new URL(request.url).origin}/store/${store.subdomain}`;
    const ownerEmail = await resolveOwnerNotificationEmail(admin, store as any);
    await Promise.all([
      sendBookingEmailOnce({
        supabase: admin,
        booking: cancelled,
        websiteName: store.name,
        siteOrigin,
        type: "client_cancelled",
        recipient: cancelled.client_email_snapshot,
        dedupKey: `cancelled:${cancelled.id}:${cancelled.ics_sequence}`,
        refundAmountMinor: refundedMinor,
      }),
      sendBookingEmailOnce({
        supabase: admin,
        booking: cancelled,
        websiteName: store.name,
        siteOrigin,
        type: "owner_cancelled",
        recipient: ownerEmail,
        dedupKey: `cancelled:${cancelled.id}:${cancelled.ics_sequence}`,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      status: "cancelled",
      refundedMinor,
      refundPending,
      refundWarning,
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
