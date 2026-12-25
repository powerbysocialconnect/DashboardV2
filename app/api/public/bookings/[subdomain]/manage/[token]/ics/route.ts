import { NextRequest, NextResponse } from "next/server";
import { bookingErrorResponse } from "@/lib/bookings/serverAuth";
import { buildBookingIcs } from "@/lib/bookings/ics";
import { loadBookingByManageToken } from "../route";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ subdomain: string; token: string }> }
) {
  try {
    const { subdomain, token } = await props.params;
    const { store, booking } = await loadBookingByManageToken(subdomain, token);
    const manageUrl = `${new URL(request.url).origin}/store/${store.subdomain}/book/manage/${token}`;
    const ics = buildBookingIcs({
      booking,
      websiteName: store.name,
      method: booking.status === "cancelled" ? "CANCEL" : "REQUEST",
      manageUrl,
    });

    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="booking-${booking.reference.toLowerCase()}.ics"`,
      },
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
