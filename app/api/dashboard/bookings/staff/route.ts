import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const StaffHourSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_minute: z.number().int().min(0).max(1439),
  end_minute: z.number().int().min(1).max(1440),
});

const StaffServiceSchema = z.object({
  service_id: z.string().uuid(),
  price_minor_override: z.number().int().min(0).nullable().optional(),
  duration_mins_override: z.number().int().min(5).max(720).nullable().optional(),
});

const StaffOverrideSchema = z.object({
  override_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(["day_off", "extra_hours"]),
  start_minute: z.number().int().min(0).max(1439).nullable().optional(),
  end_minute: z.number().int().min(1).max(1440).nullable().optional(),
  note: z.string().max(200).optional().default(""),
});

const CreateStaffSchema = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().max(120).optional().default(""),
  bio: z.string().max(500).optional().default(""),
  avatar_url: z.string().max(500).nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  is_active: z.boolean().optional().default(true),
  sort_order: z.number().int().optional().default(0),
  services: z.array(StaffServiceSchema).optional().default([]),
  hours: z.array(StaffHourSchema).optional().default([]),
  overrides: z.array(StaffOverrideSchema).optional().default([]),
});

export async function GET() {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const [staffRes, svcMapRes, hoursRes, overridesRes] = await Promise.all([
      admin.from("booking_staff").select("*").eq("store_id", store.id).order("sort_order").order("name"),
      admin.from("booking_staff_services").select("*").eq("store_id", store.id),
      admin.from("booking_staff_hours").select("*").eq("store_id", store.id).order("day_of_week").order("start_minute"),
      admin.from("booking_staff_overrides").select("*").eq("store_id", store.id).order("override_date"),
    ]);

    const servicesByStaff = new Map<string, any[]>();
    for (const r of svcMapRes.data ?? []) {
      const arr = servicesByStaff.get(r.staff_id) ?? [];
      arr.push(r);
      servicesByStaff.set(r.staff_id, arr);
    }
    const hoursByStaff = new Map<string, any[]>();
    for (const h of hoursRes.data ?? []) {
      const arr = hoursByStaff.get(h.staff_id) ?? [];
      arr.push(h);
      hoursByStaff.set(h.staff_id, arr);
    }
    const overridesByStaff = new Map<string, any[]>();
    for (const o of overridesRes.data ?? []) {
      const arr = overridesByStaff.get(o.staff_id) ?? [];
      arr.push(o);
      overridesByStaff.set(o.staff_id, arr);
    }

    const staff = ((staffRes.data ?? []) as any[]).map((s: any) => ({
      ...s,
      services: servicesByStaff.get(s.id) ?? [],
      hours: hoursByStaff.get(s.id) ?? [],
      overrides: overridesByStaff.get(s.id) ?? [],
    }));

    return NextResponse.json({ staff });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const body = await request.json().catch(() => null);
    const parsed = CreateStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid team member data.", 400);
    }
    const data = parsed.data;

    const { data: created, error } = await admin
      .from("booking_staff")
      .insert({
        store_id: store.id,
        name: data.name,
        role: data.role,
        bio: data.bio,
        avatar_url: data.avatar_url ?? null,
        email: data.email ? data.email.trim().toLowerCase() : null,
        is_active: data.is_active,
        sort_order: data.sort_order,
      })
      .select("*")
      .single();
    if (error) throw new BookingApiError(error.message, 400);

    if (data.services.length > 0) {
      const { error: ssErr } = await admin.from("booking_staff_services").insert(
        data.services.map((s) => ({
          store_id: store.id,
          staff_id: created.id,
          service_id: s.service_id,
          price_minor_override: s.price_minor_override ?? null,
          duration_mins_override: s.duration_mins_override ?? null,
        }))
      );
      if (ssErr) throw new BookingApiError(ssErr.message, 400);
    }

    if (data.hours.length > 0) {
      const { error: hErr } = await admin.from("booking_staff_hours").insert(
        data.hours.map((h) => ({
          store_id: store.id,
          staff_id: created.id,
          day_of_week: h.day_of_week,
          start_minute: h.start_minute,
          end_minute: h.end_minute,
        }))
      );
      if (hErr) throw new BookingApiError(hErr.message, 400);
    }

    if (data.overrides.length > 0) {
      const { error: oErr } = await admin.from("booking_staff_overrides").insert(
        data.overrides.map((o) => ({
          store_id: store.id,
          staff_id: created.id,
          override_date: o.override_date,
          kind: o.kind,
          start_minute: o.kind === "day_off" ? null : o.start_minute ?? null,
          end_minute: o.kind === "day_off" ? null : o.end_minute ?? null,
          note: o.note ?? "",
        }))
      );
      if (oErr) throw new BookingApiError(oErr.message, 400);
    }

    return NextResponse.json({ staff: created }, { status: 201 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
