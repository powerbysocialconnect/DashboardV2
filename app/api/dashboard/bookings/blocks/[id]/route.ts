import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const UpdateBlockSchema = z.object({
  staff_id: z.string().uuid(),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  title: z.string().trim().max(120).optional().default("Blocked"),
});

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const { id } = await props.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateBlockSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid time block.", 400);
    }
    const { data, error } = await admin.rpc("update_time_block_atomic", {
      p_store_id: store.id,
      p_block_id: id,
      p_staff_id: parsed.data.staff_id,
      p_starts_at: parsed.data.starts_at,
      p_ends_at: parsed.data.ends_at,
      p_title: parsed.data.title,
    });
    if (error) {
      if (error.code === "23P01" || error.message.includes("TIME_BLOCK_CONFLICT")) {
        throw new BookingApiError("That time overlaps an existing booking.", 409, "TIME_BLOCK_CONFLICT");
      }
      throw new BookingApiError(error.message, 400);
    }
    return NextResponse.json({ block: data });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;
    const { error } = await admin
      .from("booking_time_blocks")
      .delete()
      .eq("store_id", store.id)
      .eq("id", id);
    if (error) throw new BookingApiError(error.message, 400);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
