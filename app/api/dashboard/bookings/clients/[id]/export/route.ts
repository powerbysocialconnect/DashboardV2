import { NextRequest, NextResponse } from "next/server";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;
    const [clientRes, bookingsRes] = await Promise.all([
      admin.from("booking_clients").select("*").eq("store_id", store.id).eq("id", id).maybeSingle(),
      admin
        .from("bookings")
        .select(
          "id, reference, status, payment_status, starts_at, ends_at, timezone_snapshot, service_name_snapshot, addons_snapshot, staff_name_snapshot, currency, total_price_minor, deposit_amount_minor, paid_amount_minor, refunded_amount_minor, client_notes, created_at"
        )
        .eq("store_id", store.id)
        .eq("client_id", id)
        .order("starts_at", { ascending: false }),
    ]);
    if (!clientRes.data) throw new BookingApiError("Client not found.", 404, "NOT_FOUND");

    const payload = {
      exported_at: new Date().toISOString(),
      website: store.name,
      client: {
        id: clientRes.data.id,
        name: clientRes.data.name,
        email: clientRes.data.email,
        phone: clientRes.data.phone,
        created_at: clientRes.data.created_at,
      },
      bookings: bookingsRes.data ?? [],
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="client-export-${id.slice(0, 8)}.json"`,
      },
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
