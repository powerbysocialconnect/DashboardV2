import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const UpdateCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required.").max(120),
  sort_order: z.number().int().optional(),
});

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const { id } = await props.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateCategorySchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid category name.", 400);
    }

    const patch: Record<string, unknown> = { name: parsed.data.name };
    if (parsed.data.sort_order !== undefined) patch.sort_order = parsed.data.sort_order;

    const { data, error } = await admin
      .from("booking_service_categories")
      .update(patch)
      .eq("store_id", store.id)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw new BookingApiError(error.message, 400);
    if (!data) throw new BookingApiError("Category not found.", 404, "NOT_FOUND");
    return NextResponse.json({ category: data });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const { id } = await props.params;
    const { error } = await admin
      .from("booking_service_categories")
      .delete()
      .eq("store_id", store.id)
      .eq("id", id);
    if (error) throw new BookingApiError(error.message, 400);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
