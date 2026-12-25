import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const UpdateClientSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  phone: z.string().max(40).optional(),
  private_notes: z.string().max(2000).optional(),
});

export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;
    const [clientRes, bookingsRes] = await Promise.all([
      admin.from("booking_clients").select("*").eq("store_id", store.id).eq("id", id).maybeSingle(),
      admin.from("bookings").select("*").eq("store_id", store.id).eq("client_id", id).order("starts_at", { ascending: false }),
    ]);
    if (!clientRes.data) throw new BookingApiError("Client not found.", 404, "NOT_FOUND");
    return NextResponse.json({ client: clientRes.data, bookings: bookingsRes.data ?? [] });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateClientSchema.safeParse(body);
    if (!parsed.success) throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid update.", 400);

    const patch: Record<string, unknown> = { ...parsed.data, updated_at: new Date().toISOString() };
    if ("email" in patch) {
      patch.email = typeof patch.email === "string" && patch.email.trim() ? patch.email.trim().toLowerCase() : null;
    }

    const { data, error } = await admin
      .from("booking_clients")
      .update(patch)
      .eq("store_id", store.id)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new BookingApiError(error.message, 400);
    if (!data) throw new BookingApiError("Client not found.", 404, "NOT_FOUND");
    return NextResponse.json({ client: data });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;

    // Pre-check upcoming bookings (excluding expired holds) so we can return direct links if deletion is blocked
    const nowIso = new Date().toISOString();
    const { data: upcomingRaw, error: upErr } = await admin
      .from("bookings")
      .select("id, reference, starts_at, service_name_snapshot, staff_name_snapshot, status, hold_expires_at")
      .eq("store_id", store.id)
      .eq("client_id", id)
      .in("status", ["held", "pending_approval", "confirmed", "arrived"])
      .gt("ends_at", nowIso)
      .order("starts_at", { ascending: true });
    if (upErr) throw new BookingApiError("Could not check upcoming appointments.", 500);

    const nowMs = Date.now();
    const upcoming = (upcomingRaw ?? []).filter(
      (b: any) => !(b.status === "held" && b.hold_expires_at && Date.parse(b.hold_expires_at) <= nowMs)
    );

    if (upcoming.length > 0) {
      throw new BookingApiError(
        "Cancel or move this client's upcoming appointments before deleting their details.",
        409,
        "CLIENT_HAS_UPCOMING_BOOKINGS",
        { upcomingBookings: upcoming }
      );
    }

    const { data, error } = await admin.rpc("anonymise_booking_client_atomic", {
      p_store_id: store.id,
      p_client_id: id,
    });
    if (error) {
      throw new BookingApiError(
        error.message.includes("CLIENT_HAS_UPCOMING_BOOKINGS")
          ? "Cancel or move this client's upcoming appointments before deleting their details."
          : error.message,
        error.message.includes("CLIENT_HAS_UPCOMING_BOOKINGS") ? 409 : 400
      );
    }
    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json({ ok: true, mode: row?.mode ?? "deleted", scrubbedBookings: row?.scrubbed_bookings ?? 0 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
