import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const CreateBlockSchema = z.object({
  staff_id: z.string().uuid(),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  title: z.string().trim().max(120).optional().default("Blocked"),
});

export async function GET(request: NextRequest) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    let q = admin.from("booking_time_blocks").select("*").eq("store_id", store.id).order("starts_at");
    if (from) q = q.gte("ends_at", from);
    if (to) q = q.lte("starts_at", to);

    const { data, error } = await q;
    if (error) throw new BookingApiError(error.message, 400);
    return NextResponse.json({ blocks: data ?? [] });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const body = await request.json().catch(() => null);
    const parsed = CreateBlockSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid time block.", 400);
    }
    const { data, error } = await admin.rpc("create_time_block_atomic", {
      p_store_id: store.id,
      p_staff_id: parsed.data.staff_id,
      p_starts_at: parsed.data.starts_at,
      p_ends_at: parsed.data.ends_at,
      p_title: parsed.data.title,
      p_created_by: user.id,
    });
    if (error) {
      if (error.code === "23P01" || error.message.includes("TIME_BLOCK_CONFLICT")) {
        throw new BookingApiError("That time overlaps an existing booking.", 409, "TIME_BLOCK_CONFLICT");
      }
      throw new BookingApiError(error.message, 400);
    }
    return NextResponse.json({ block: data }, { status: 201 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
