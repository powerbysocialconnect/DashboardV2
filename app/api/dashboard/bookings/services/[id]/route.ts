import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const UpdateServiceSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category_id: z.string().uuid().nullable().optional(),
  description: z.string().max(1000).optional(),
  image_url: z.string().max(500).nullable().optional(),
  duration_mins: z.number().int().min(5).max(720).optional(),
  price_type: z.enum(["fixed", "from", "free"]).optional(),
  price_minor: z.number().int().min(0).max(10000000).optional(),
  buffer_before_mins: z.number().int().min(0).max(180).optional(),
  buffer_after_mins: z.number().int().min(0).max(180).optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
  addons: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        extra_duration_mins: z.number().int().min(0).max(360).default(0),
        extra_price_minor: z.number().int().min(0).max(1000000).default(0),
        is_active: z.boolean().default(true),
      })
    )
    .optional(),
  staff_overrides: z
    .array(
      z.object({
        staff_id: z.string().uuid(),
        enabled: z.boolean(),
        price_minor_override: z.number().int().min(0).nullable().optional(),
        duration_mins_override: z.number().int().min(5).max(720).nullable().optional(),
      })
    )
    .optional(),
});

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const { id } = await props.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateServiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid update.", 400);
    }
    const { addons, staff_overrides, ...fields } = parsed.data;
    const patch: Record<string, unknown> = { ...fields, updated_at: new Date().toISOString() };
    if (patch.price_type === "free") patch.price_minor = 0;

    const { data: svc, error } = await admin
      .from("booking_services")
      .update(patch)
      .eq("store_id", store.id)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw new BookingApiError(error.message, 400);
    if (!svc) throw new BookingApiError("Service not found.", 404, "NOT_FOUND");

    if (addons) {
      const { error: addonsErr } = await admin.rpc("replace_booking_service_addons_atomic", {
        p_store_id: store.id,
        p_service_id: id,
        p_addons: addons.map((a, idx) => ({
          name: a.name,
          extra_duration_mins: a.extra_duration_mins,
          extra_price_minor: a.extra_price_minor,
          is_active: a.is_active,
          sort_order: idx,
        })),
      });
      if (addonsErr) throw new BookingApiError(`Failed to save extras: ${addonsErr.message}`, 400);
    }

    if (staff_overrides) {
      const { error: mapErr } = await admin.rpc("replace_booking_service_staff_overrides_atomic", {
        p_store_id: store.id,
        p_service_id: id,
        p_overrides: staff_overrides.map((o) => ({
          staff_id: o.staff_id,
          enabled: o.enabled,
          price_minor_override: o.price_minor_override ?? null,
          duration_mins_override: o.duration_mins_override ?? null,
        })),
      });
      if (mapErr) {
        const msg = mapErr.message?.includes("INVALID_STAFF_ID")
          ? "One or more selected team members do not belong to this website."
          : `Failed to save team overrides: ${mapErr.message}`;
        throw new BookingApiError(msg, 400);
      }
    }

    const [freshAddons, freshStaffMap] = await Promise.all([
      admin.from("booking_service_addons").select("*").eq("store_id", store.id).eq("service_id", id).order("sort_order"),
      admin.from("booking_staff_services").select("*").eq("store_id", store.id).eq("service_id", id),
    ]);

    return NextResponse.json({
      service: {
        ...svc,
        addons: freshAddons.data ?? [],
        staff_overrides: freshStaffMap.data ?? [],
      },
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const { id } = await props.params;
    const { error } = await admin
      .from("booking_services")
      .delete()
      .eq("store_id", store.id)
      .eq("id", id);
    if (error) throw new BookingApiError(error.message, 400);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
