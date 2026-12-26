import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, resolvePublicBookingStore } from "@/lib/bookings/serverAuth";
import { evaluateClientReschedule } from "@/lib/bookings/rules";
import { findNearestFreeSlots, loadStoreAvailabilityData } from "@/lib/bookings/db";
import { sendBookingEmailOnce } from "@/lib/bookings/emails";
import { freeExpiredSlotsForWebsite, resolveOwnerNotificationEmail } from "@/lib/bookings/payments";
import { getLocalDateParts } from "@/lib/bookings/timezone";
import { loadBookingByManageToken } from "../route";
import type { BookingRecord } from "@/lib/bookings/types";

export const dynamic = "force-dynamic";

const RescheduleSchema = z.object({
  startsAtIso: z.string().datetime(),
  staffId: z.string().uuid().optional(),
});

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ subdomain: string; token: string }> }
) {
  try {
    const { subdomain, token } = await props.params;
    const body = await request.json().catch(() => null);
    const parsed = RescheduleSchema.safeParse(body);
    if (!parsed.success) throw new BookingApiError("Please choose a valid new time.", 400);

    // Rescheduling requires an active booking plan and open website
    const { admin: storeAdmin, store: publicStore, settings } = await resolvePublicBookingStore(subdomain);
    await freeExpiredSlotsForWebsite(storeAdmin, publicStore.id);
    const { admin, store, booking } = await loadBookingByManageToken(subdomain, token);

    const eligibility = evaluateClientReschedule({
      status: booking.status,
      startsAtMs: Date.parse(booking.starts_at),
      nowMs: Date.now(),
      rescheduleCutoffHours: booking.policy_snapshot?.reschedule_cutoff_hours ?? 24,
    });
    if (!eligibility.canReschedule) {
      throw new BookingApiError(eligibility.reason, 409, "CANNOT_RESCHEDULE");
    }
    if (!booking.service_id) {
      throw new BookingApiError("This service is no longer available to reschedule online.", 409);
    }

    const targetStaffId = parsed.data.staffId ?? booking.staff_id;
    const newStartsAtMs = Date.parse(parsed.data.startsAtIso);
    const localDateKey = getLocalDateParts(newStartsAtMs, settings.timezone).dateKey;
    const addonIds = (booking.addons_snapshot ?? []).map((a) => a.id);

    const { eligibleStaff, availability } = await loadStoreAvailabilityData({
      storeId: store.id,
      serviceId: booking.service_id,
      addonIds,
      requestedStaffId: targetStaffId,
      fromDate: localDateKey,
      toDate: localDateKey,
      excludeBookingId: booking.id,
      admin,
    });

    const slot = (availability.slotsByDate[localDateKey] ?? []).find(
      (s) => s.startsAtMs === newStartsAtMs && s.availableStaffIds.includes(targetStaffId)
    );
    if (!slot) {
      const nearestSlots = await findNearestFreeSlots({
        storeId: store.id,
        serviceId: booking.service_id,
        addonIds,
        requestedStaffId: targetStaffId,
        aroundDate: localDateKey,
        limit: 6,
        admin,
      });
      return NextResponse.json(
        { error: "That time is no longer free. Choose another time below.", code: "SLOT_TAKEN", nearestSlots },
        { status: 409 }
      );
    }

    const staffMember = eligibleStaff.find((s) => s.id === targetStaffId);
    const durationMs = Date.parse(booking.ends_at) - Date.parse(booking.starts_at);
    const newEndsAtMs = newStartsAtMs + durationMs;

    const { data: updated, error } = await admin.rpc("reschedule_booking_atomic", {
      p_store_id: store.id,
      p_booking_id: booking.id,
      p_new_staff_id: targetStaffId,
      p_new_staff_name: staffMember?.name ?? booking.staff_name_snapshot,
      p_new_starts_at: new Date(newStartsAtMs).toISOString(),
      p_new_ends_at: new Date(newEndsAtMs).toISOString(),
      p_actor_type: "visitor",
      p_actor_id: null,
      p_check_time_blocks: true,
    });

    if (error) {
      if (error.code === "23P01" || error.message.includes("SLOT_TAKEN")) {
        throw new BookingApiError("That time was just taken. Please pick another time.", 409, "SLOT_TAKEN");
      }
      if (error.message.includes("BOOKING_NOT_RESCHEDULABLE")) {
        throw new BookingApiError("This booking can no longer be moved.", 409, "CANNOT_RESCHEDULE");
      }
      if (error.message.includes("BOOKING_NOT_FOUND")) {
        throw new BookingApiError("We could not find this booking.", 404, "BOOKING_NOT_FOUND");
      }
      if (error.message.includes("TIME_BLOCKED")) {
        throw new BookingApiError("That time is no longer free. Please pick another time.", 409, "SLOT_TAKEN");
      }
      throw new BookingApiError("We could not move this booking. Please try again.", 409);
    }

    const moved = updated as BookingRecord;
    const siteOrigin = `${new URL(request.url).origin}/store/${store.subdomain}`;
    const ownerEmail = await resolveOwnerNotificationEmail(admin, store as any);
    await Promise.all([
      sendBookingEmailOnce({
        supabase: admin,
        booking: moved,
        websiteName: store.name,
        siteOrigin,
        type: "client_moved",
        recipient: moved.client_email_snapshot,
        dedupKey: `moved:${moved.id}:${moved.ics_sequence}`,
      }),
      sendBookingEmailOnce({
        supabase: admin,
        booking: moved,
        websiteName: store.name,
        siteOrigin,
        type: "owner_moved",
        recipient: ownerEmail,
        dedupKey: `moved:${moved.id}:${moved.ics_sequence}`,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      booking: {
        id: moved.id,
        starts_at: moved.starts_at,
        ends_at: moved.ends_at,
        staff_name_snapshot: moved.staff_name_snapshot,
      },
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
