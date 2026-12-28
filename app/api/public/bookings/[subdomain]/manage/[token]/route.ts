import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { bookingErrorResponse, BookingApiError } from "@/lib/bookings/serverAuth";
import { evaluateClientCancellation, evaluateClientReschedule } from "@/lib/bookings/rules";
import { hashManageToken } from "@/lib/bookings/rules.server";
import { storeHasBookingsAddon } from "@/lib/bookings/addon";
import type { BookingRecord } from "@/lib/bookings/types";

export const dynamic = "force-dynamic";

export async function loadBookingByManageToken(subdomain: string, token: string) {
  const admin = createAdminClient();
  const { data: store } = await admin
    .from("stores")
    .select("id, name, subdomain, current_plan_name, stripe_account_id, contact_email, public_status, lane, branding, bookings_addon_active, bookings_addon_admin_grant")
    .eq("subdomain", subdomain)
    .maybeSingle();
  if (!store) throw new BookingApiError("Website not found.", 404, "NOT_FOUND");

  const tokenHash = hashManageToken(token);
  const { data: booking } = await admin
    .from("bookings")
    .select("*")
    .eq("store_id", store.id)
    .eq("manage_token_hash", tokenHash)
    .maybeSingle();

  if (!booking) throw new BookingApiError("This booking link is not valid or has expired.", 404, "INVALID_TOKEN");

  if (booking.manage_token_expires_at && Date.parse(booking.manage_token_expires_at) < Date.now()) {
    throw new BookingApiError("This booking link has expired.", 410, "TOKEN_EXPIRED");
  }

  return { admin, store, booking: booking as BookingRecord };
}

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ subdomain: string; token: string }> }
) {
  try {
    const { subdomain, token } = await props.params;
    const { store, booking } = await loadBookingByManageToken(subdomain, token);
    const nowMs = Date.now();

    const cancelPolicy = evaluateClientCancellation({
      status: booking.status,
      startsAtMs: Date.parse(booking.starts_at),
      originalStartsAtMs: Date.parse(booking.original_starts_at),
      nowMs,
      cancelCutoffHours: booking.policy_snapshot?.cancel_cutoff_hours ?? 24,
      paidAmountMinor: booking.paid_amount_minor,
      refundedAmountMinor: booking.refunded_amount_minor,
    });

    const canRebook = storeHasBookingsAddon(store) && store.public_status === "active";
    const reschedulePolicy = canRebook
      ? evaluateClientReschedule({
          status: booking.status,
          startsAtMs: Date.parse(booking.starts_at),
          nowMs,
          rescheduleCutoffHours: booking.policy_snapshot?.reschedule_cutoff_hours ?? 24,
        })
      : { canReschedule: false, reason: "This website is not taking new bookings right now, so the time cannot be changed online." };

    return NextResponse.json({
      website: { name: store.name, subdomain: store.subdomain },
      booking: {
        id: booking.id,
        reference: booking.reference,
        status: booking.status,
        payment_status: booking.payment_status,
        starts_at: booking.starts_at,
        ends_at: booking.ends_at,
        timezone_snapshot: booking.timezone_snapshot,
        service_id: booking.service_id,
        staff_id: booking.staff_id,
        service_name_snapshot: booking.service_name_snapshot,
        service_price_type_snapshot: booking.service_price_type_snapshot,
        service_duration_mins_snapshot: booking.service_duration_mins_snapshot,
        addons_snapshot: booking.addons_snapshot,
        staff_name_snapshot: booking.staff_name_snapshot,
        client_name_snapshot: booking.client_name_snapshot,
        currency: booking.currency,
        total_price_minor: booking.total_price_minor,
        deposit_amount_minor: booking.deposit_amount_minor,
        paid_amount_minor: booking.paid_amount_minor,
        refunded_amount_minor: booking.refunded_amount_minor,
        policy_snapshot: booking.policy_snapshot,
      },
      cancelPolicy,
      reschedulePolicy,
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
