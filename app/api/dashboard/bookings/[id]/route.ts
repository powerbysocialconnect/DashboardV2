import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";
import { executeBookingRefund, expireBookingCheckoutSessionBestEffort } from "@/lib/bookings/payments";
import { sendBookingEmailOnce } from "@/lib/bookings/emails";
import type { BookingRecord, BookingRefundRecord } from "@/lib/bookings/types";

export const dynamic = "force-dynamic";

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("decline"), reason: z.string().max(500).optional().default("") }),
  z.object({ action: z.literal("mark_arrived") }),
  z.object({ action: z.literal("mark_completed") }),
  z.object({ action: z.literal("mark_no_show") }),
  z.object({ action: z.literal("reopen") }),
  z.object({
    action: z.literal("cancel"),
    reason: z.string().max(500).optional().default(""),
    refund_deposit: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal("reschedule"),
    staff_id: z.string().uuid(),
    starts_at: z.string().datetime(),
    ends_at: z.string().datetime(),
  }),
  z.object({
    action: z.literal("update_notes"),
    private_notes: z.string().max(2000),
  }),
  z.object({
    action: z.literal("manual_refund"),
    amount_minor: z.number().int().min(1),
    reason: z.string().max(500).optional().default("Owner manual refund"),
  }),
  z.object({
    action: z.literal("retry_refund"),
    refund_id: z.string().uuid(),
  }),
]);

export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;
    const [bRes, evRes, refRes] = await Promise.all([
      admin.from("bookings").select("*").eq("store_id", store.id).eq("id", id).maybeSingle(),
      admin.from("booking_events").select("*").eq("store_id", store.id).eq("booking_id", id).order("created_at", { ascending: false }),
      admin.from("booking_refunds").select("*").eq("store_id", store.id).eq("booking_id", id).order("created_at", { ascending: false }),
    ]);
    if (!bRes.data) throw new BookingApiError("Booking not found.", 404, "NOT_FOUND");
    return NextResponse.json({
      booking: bRes.data,
      events: evRes.data ?? [],
      refunds: refRes.data ?? [],
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { user, store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;
    const body = await request.json().catch(() => null);
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid action.", 400);
    }

    const { data: existing } = await admin
      .from("bookings")
      .select("*")
      .eq("store_id", store.id)
      .eq("id", id)
      .maybeSingle();
    if (!existing) throw new BookingApiError("Booking not found.", 404, "NOT_FOUND");
    const cur = existing as BookingRecord;

    const origin = `${(process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "")}/store/${store.subdomain}`;
    const act = parsed.data;

    if (act.action === "update_notes") {
      const { data: updated, error } = await admin
        .from("bookings")
        .update({ private_notes: act.private_notes })
        .eq("store_id", store.id)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw new BookingApiError(error.message, 400);
      await admin.from("booking_events").insert({
        store_id: store.id,
        booking_id: id,
        event_type: "notes_updated",
        actor_type: "owner",
        actor_id: user.id,
      });
      return NextResponse.json({ booking: updated });
    }

    const statusTransitionError = (msg?: string) =>
      msg?.includes("INVALID_STATUS_TRANSITION")
        ? new BookingApiError(
            "This booking has already been updated. Refresh to see the latest.",
            409,
            "INVALID_STATUS_TRANSITION"
          )
        : new BookingApiError(msg || "Could not update booking status.", 409);

    if (act.action === "approve") {
      const { data: updated, error } = await admin.rpc("transition_booking_status_atomic", {
        p_store_id: store.id,
        p_booking_id: id,
        p_allowed_from: ["pending_approval"],
        p_to_status: "confirmed",
        p_actor_type: "owner",
        p_actor_id: user.id,
      });
      if (error) throw statusTransitionError(error.message);
      const booking = updated as BookingRecord;
      await sendBookingEmailOnce({
        supabase: admin,
        booking,
        websiteName: store.name,
        siteOrigin: origin,
        type: "client_confirmed",
        recipient: booking.client_email_snapshot,
        dedupKey: `approved:${booking.id}`,
      });
      return NextResponse.json({ booking });
    }

    if (act.action === "decline" || act.action === "cancel") {
      const allowedFrom =
        act.action === "decline"
          ? ["pending_approval"]
          : ["held", "pending_approval", "confirmed", "arrived"];
      const { data: updated, error } = await admin.rpc("transition_booking_status_atomic", {
        p_store_id: store.id,
        p_booking_id: id,
        p_allowed_from: allowedFrom,
        p_to_status: "cancelled",
        p_actor_type: "owner",
        p_actor_id: user.id,
        p_cancelled_by: "owner",
        p_cancellation_reason: act.reason,
      });
      if (error) throw statusTransitionError(error.message);
      const booking = updated as BookingRecord;

      if (cur.status === "held" && cur.stripe_checkout_session_id) {
        await expireBookingCheckoutSessionBestEffort({
          sessionId: cur.stripe_checkout_session_id,
          stripeAccountId: store.stripe_account_id,
        });
      }

      let refundedMinor = 0;
      let refundPending = false;
      let refundWarning: string | null = null;
      const shouldRefund = act.action === "decline" ? true : act.refund_deposit;
      const remainingPaid = Math.max(0, booking.paid_amount_minor - booking.refunded_amount_minor);
      if (shouldRefund && remainingPaid > 0) {
        const { data: refRow, error: refErr } = await admin.rpc("create_booking_refund_atomic", {
          p_store_id: store.id,
          p_booking_id: id,
          p_amount_minor: remainingPaid,
          p_kind: act.action === "decline" ? "owner_decline" : "owner_cancel",
          p_reason: act.reason || (act.action === "decline" ? "Owner declined request" : "Owner cancelled booking"),
          p_created_by: user.id,
        });
        if (refErr || !refRow) {
          const { error: evErr } = await admin.from("booking_events").insert({
            store_id: store.id,
            booking_id: id,
            event_type: "refund_not_started",
            actor_type: "system",
            actor_id: user.id,
            from_status: booking.status,
            to_status: booking.status,
            metadata: {
              amount_minor: remainingPaid,
              kind: act.action === "decline" ? "owner_decline" : "owner_cancel",
              error: refErr?.message ?? "create_booking_refund_atomic returned no row",
            },
          });
          if (evErr) {
            console.error("[bookings/dashboard] failed to persist refund_not_started event:", evErr.message);
          }
          refundPending = true;
          refundWarning = "Booking was cancelled, but the deposit refund could not be started automatically and still needs to be processed.";
        } else if (!store.stripe_account_id) {
          await admin
            .from("booking_refunds")
            .update({ status: "failed", retryable: true, last_error: "Stripe account not connected", updated_at: new Date().toISOString() })
            .eq("id", (refRow as BookingRefundRecord).id);
          refundPending = true;
          refundWarning = "Booking was cancelled, but Stripe is not connected so the refund is still to be processed.";
        } else {
          const exec = await executeBookingRefund({
            supabase: admin,
            refundRow: refRow as BookingRefundRecord,
            booking,
            stripeAccountId: store.stripe_account_id,
          });
          if (exec.ok) {
            refundedMinor = remainingPaid;
          } else {
            refundPending = true;
            refundWarning = "Booking was cancelled, but the deposit refund is still to be processed. You can retry it from the booking panel.";
          }
        }
      }

      await sendBookingEmailOnce({
        supabase: admin,
        booking,
        websiteName: store.name,
        siteOrigin: origin,
        type: "client_cancelled",
        recipient: booking.client_email_snapshot,
        dedupKey: `cancelled:${booking.id}:${booking.ics_sequence}`,
        refundAmountMinor: refundedMinor,
      });

      const { data: fresh } = await admin.from("bookings").select("*").eq("id", id).single();
      return NextResponse.json({ booking: fresh ?? booking, refundedMinor, refundPending, refundWarning });
    }

    if (act.action === "mark_arrived" || act.action === "mark_completed" || act.action === "mark_no_show") {
      const map = {
        mark_arrived: { from: ["confirmed"], to: "arrived" },
        mark_completed: { from: ["confirmed", "arrived"], to: "completed" },
        mark_no_show: { from: ["confirmed", "arrived"], to: "no_show" },
      }[act.action];
      const { data: updated, error } = await admin.rpc("transition_booking_status_atomic", {
        p_store_id: store.id,
        p_booking_id: id,
        p_allowed_from: map.from,
        p_to_status: map.to,
        p_actor_type: "owner",
        p_actor_id: user.id,
      });
      if (error) throw statusTransitionError(error.message);
      return NextResponse.json({ booking: updated });
    }

    if (act.action === "reopen") {
      const { data: updated, error } = await admin.rpc("reopen_booking_atomic", {
        p_store_id: store.id,
        p_booking_id: id,
        p_actor_id: user.id,
      });
      if (error) {
        if (error.code === "23P01" || error.message.includes("SLOT_TAKEN")) {
          throw new BookingApiError("Cannot reopen: another booking or block now occupies this time.", 409, "SLOT_TAKEN");
        }
        throw statusTransitionError(error.message);
      }
      return NextResponse.json({ booking: updated });
    }

    if (act.action === "reschedule") {
      const { data: staff } = await admin
        .from("booking_staff")
        .select("id, name")
        .eq("store_id", store.id)
        .eq("id", act.staff_id)
        .maybeSingle();
      if (!staff) throw new BookingApiError("Team member not found.", 404);

      const { data: updated, error } = await admin.rpc("reschedule_booking_atomic", {
        p_store_id: store.id,
        p_booking_id: id,
        p_new_staff_id: staff.id,
        p_new_staff_name: staff.name,
        p_new_starts_at: act.starts_at,
        p_new_ends_at: act.ends_at,
        p_actor_type: "owner",
        p_actor_id: user.id,
        p_check_time_blocks: true,
      });
      if (error) {
        if (error.code === "23P01" || error.message.includes("SLOT_TAKEN")) {
          throw new BookingApiError("That time overlaps another appointment or blocked time.", 409, "SLOT_TAKEN");
        }
        throw new BookingApiError(error.message, 409);
      }
      const booking = updated as BookingRecord;
      await sendBookingEmailOnce({
        supabase: admin,
        booking,
        websiteName: store.name,
        siteOrigin: origin,
        type: "client_moved",
        recipient: booking.client_email_snapshot,
        dedupKey: `moved:${booking.id}:${booking.ics_sequence}`,
      });
      return NextResponse.json({ booking });
    }

    if (act.action === "manual_refund") {
      if (!store.stripe_account_id) throw new BookingApiError("Stripe is not connected for this website.", 400);
      const { data: refRow, error: refErr } = await admin.rpc("create_booking_refund_atomic", {
        p_store_id: store.id,
        p_booking_id: id,
        p_amount_minor: act.amount_minor,
        p_kind: "owner_manual",
        p_reason: act.reason,
        p_created_by: user.id,
      });
      if (refErr || !refRow) throw new BookingApiError(refErr?.message || "Could not create refund.", 409);

      const exec = await executeBookingRefund({
        supabase: admin,
        refundRow: refRow as BookingRefundRecord,
        booking: cur,
        stripeAccountId: store.stripe_account_id,
      });
      const { data: fresh } = await admin.from("bookings").select("*").eq("id", id).single();
      return NextResponse.json({ booking: fresh ?? cur, refund: exec });
    }

    if (act.action === "retry_refund") {
      if (!store.stripe_account_id) throw new BookingApiError("Stripe is not connected for this website.", 400);
      const { data: refRow } = await admin
        .from("booking_refunds")
        .select("*")
        .eq("store_id", store.id)
        .eq("booking_id", id)
        .eq("id", act.refund_id)
        .maybeSingle();
      if (!refRow) throw new BookingApiError("Refund record not found.", 404);
      const exec = await executeBookingRefund({
        supabase: admin,
        refundRow: refRow as BookingRefundRecord,
        booking: cur,
        stripeAccountId: store.stripe_account_id,
      });
      const { data: fresh } = await admin.from("bookings").select("*").eq("id", id).single();
      return NextResponse.json({ booking: fresh ?? cur, refund: exec });
    }

    throw new BookingApiError("Unsupported action.", 400);
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
