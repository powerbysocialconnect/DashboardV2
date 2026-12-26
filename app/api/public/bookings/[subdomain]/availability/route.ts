import { NextRequest, NextResponse } from "next/server";
import { bookingErrorResponse, BookingApiError, resolvePublicBookingStore } from "@/lib/bookings/serverAuth";
import { checkBookingRateLimit, loadStoreAvailabilityData } from "@/lib/bookings/db";
import { freeExpiredSlotsForWebsite } from "@/lib/bookings/payments";
import { addDaysToDateKey, getLocalDateParts } from "@/lib/bookings/timezone";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, props: { params: Promise<{ subdomain: string }> }) {
  try {
    const { subdomain } = await props.params;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!checkBookingRateLimit(`avail:${subdomain}:${ip}`, 90, 60_000)) {
      throw new BookingApiError("Too many availability requests. Please wait a moment.", 429, "RATE_LIMITED");
    }

    const { store, settings, admin } = await resolvePublicBookingStore(subdomain);
    const { searchParams } = new URL(request.url);
    const serviceId = searchParams.get("serviceId");
    if (!serviceId) throw new BookingApiError("serviceId is required.", 400);

    const staffId = searchParams.get("staffId") || "any";
    const addonIds = (searchParams.get("addonIds") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const todayLocal = getLocalDateParts(Date.now(), settings.timezone).dateKey;
    const fromDate = searchParams.get("from") || todayLocal;
    const toDate = searchParams.get("to") || addDaysToDateKey(fromDate, 6);
    const excludeBookingId = searchParams.get("excludeBookingId") || undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      throw new BookingApiError("Invalid date range.", 400);
    }

    await freeExpiredSlotsForWebsite(admin, store.id);

    const { availability } = await loadStoreAvailabilityData({
      storeId: store.id,
      serviceId,
      addonIds,
      requestedStaffId: staffId,
      fromDate,
      toDate,
      excludeBookingId,
      admin,
    });

    return NextResponse.json(availability);
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
