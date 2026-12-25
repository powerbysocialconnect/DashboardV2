import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const UpdateStaffSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  role: z.string().max(120).optional(),
  bio: z.string().max(500).optional(),
  avatar_url: z.string().max(500).nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
  services: z
    .array(
      z.object({
        service_id: z.string().uuid(),
        price_minor_override: z.number().int().min(0).nullable().optional(),
        duration_mins_override: z.number().int().min(5).max(720).nullable().optional(),
      })
    )
    .optional(),
  hours: z
    .array(
      z.object({
        day_of_week: z.number().int().min(0).max(6),
        start_minute: z.number().int().min(0).max(1439),
        end_minute: z.number().int().min(1).max(1440),
      })
    )
    .optional(),
  overrides: z
    .array(
      z.object({
        override_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        kind: z.enum(["day_off", "extra_hours"]),
        start_minute: z.number().int().min(0).max(1439).nullable().optional(),
        end_minute: z.number().int().min(1).max(1440).nullable().optional(),
        note: z.string().max(200).optional().default(""),
      })
    )
    .optional(),
});

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { id } = await props.params;
    const body = await request.json().catch(() => null);
    const parsed = UpdateStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid update.", 400);
    }
    const { services, hours, overrides, ...fields } = parsed.data;
    const patch: Record<string, unknown> = { ...fields, updated_at: new Date().toISOString() };
    if ("email" in patch) {
      patch.email = typeof patch.email === "string" && patch.email.trim() ? patch.email.trim().toLowerCase() : null;
    }

    const { data: updated, error } = await admin
      .from("booking_staff")
      .update(patch)
      .eq("store_id", store.id)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new BookingApiError(error.message, 400);
    if (!updated) throw new BookingApiError("Team member not found.", 404, "NOT_FOUND");

    if (services) {
      await admin.from("booking_staff_services").delete().eq("store_id", store.id).eq("staff_id", id);
      if (services.length > 0) {
        const { error: ssErr } = await admin.from("booking_staff_services").insert(
          services.map((s) => ({
            store_id: store.id,
            staff_id: id,
            service_id: s.service_id,
            price_minor_override: s.price_minor_override ?? null,
            duration_mins_override: s.duration_mins_override ?? null,
          }))
        );
        if (ssErr) throw new BookingApiError(ssErr.message, 400);
      }
    }

    if (hours) {
      await admin.from("booking_staff_hours").delete().eq("store_id", store.id).eq("staff_id", id);
      if (hours.length > 0) {
        const { error: hErr } = await admin.from("booking_staff_hours").insert(
          hours.map((h) => ({
            store_id: store.id,
            staff_id: id,
            day_of_week: h.day_of_week,
            start_minute: h.start_minute,
            end_minute: h.end_minute,
          }))
        );
        if (hErr) throw new BookingApiError(hErr.message, 400);
      }
    }

    if (overrides) {
      await admin.from("booking_staff_overrides").delete().eq("store_id", store.id).eq("staff_id", id);
      if (overrides.length > 0) {
        const { error: oErr } = await admin.from("booking_staff_overrides").insert(
          overrides.map((o) => ({
            store_id: store.id,
            staff_id: id,
            override_date: o.override_date,
            kind: o.kind,
            start_minute: o.kind === "day_off" ? null : o.start_minute ?? null,
            end_minute: o.kind === "day_off" ? null : o.end_minute ?? null,
            note: o.note ?? "",
          }))
        );
        if (oErr) throw new BookingApiError(oErr.message, 400);
      }
    }

    // Count upcoming active bookings so owner is warned if deactivating or changing hours
    const { count: futureBookingsCount } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("store_id", store.id)
      .eq("staff_id", id)
      .in("status", ["held", "pending_approval", "confirmed", "arrived"])
      .gt("starts_at", new Date().toISOString());

    return NextResponse.json({
      staff: updated,
      affectedFutureBookings: futureBookingsCount ?? 0,
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
