import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const AddonInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  extra_duration_mins: z.number().int().min(0).max(360).default(0),
  extra_price_minor: z.number().int().min(0).max(1000000).default(0),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().default(0),
});

const CreateServiceSchema = z.object({
  kind: z.enum(["service", "category"]).optional().default("service"),
  name: z.string().trim().min(1).max(120),
  category_id: z.string().uuid().nullable().optional(),
  description: z.string().max(1000).optional().default(""),
  image_url: z.string().max(500).nullable().optional(),
  duration_mins: z.number().int().min(5).max(720).optional().default(60),
  price_type: z.enum(["fixed", "from", "free"]).optional().default("fixed"),
  price_minor: z.number().int().min(0).max(10000000).optional().default(0),
  buffer_before_mins: z.number().int().min(0).max(180).optional().default(0),
  buffer_after_mins: z.number().int().min(0).max(180).optional().default(0),
  is_active: z.boolean().optional().default(true),
  sort_order: z.number().int().optional().default(0),
  addons: z.array(AddonInputSchema).optional().default([]),
});

export async function GET() {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const [catsRes, svcsRes, addonsRes, staffMapRes] = await Promise.all([
      admin.from("booking_service_categories").select("*").eq("store_id", store.id).order("sort_order").order("name"),
      admin.from("booking_services").select("*").eq("store_id", store.id).order("sort_order").order("name"),
      admin.from("booking_service_addons").select("*").eq("store_id", store.id).order("sort_order").order("name"),
      admin.from("booking_staff_services").select("*").eq("store_id", store.id),
    ]);

    const addonsBySvc = new Map<string, any[]>();
    for (const a of addonsRes.data ?? []) {
      const list = addonsBySvc.get(a.service_id) ?? [];
      list.push(a);
      addonsBySvc.set(a.service_id, list);
    }

    const staffBySvc = new Map<string, any[]>();
    for (const m of staffMapRes.data ?? []) {
      const list = staffBySvc.get(m.service_id) ?? [];
      list.push(m);
      staffBySvc.set(m.service_id, list);
    }

    const services = ((svcsRes.data ?? []) as any[]).map((s: any) => ({
      ...s,
      addons: addonsBySvc.get(s.id) ?? [],
      staff_overrides: staffBySvc.get(s.id) ?? [],
    }));

    return NextResponse.json({
      categories: catsRes.data ?? [],
      services,
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const body = await request.json().catch(() => null);
    const parsed = CreateServiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid service data.", 400);
    }
    const data = parsed.data;

    if (data.kind === "category") {
      const { data: cat, error } = await admin
        .from("booking_service_categories")
        .insert({ store_id: store.id, name: data.name, sort_order: data.sort_order })
        .select("*")
        .single();
      if (error) throw new BookingApiError(error.message, 400);
      return NextResponse.json({ category: cat }, { status: 201 });
    }

    const priceMinor = data.price_type === "free" ? 0 : data.price_minor;
    const { data: svc, error } = await admin
      .from("booking_services")
      .insert({
        store_id: store.id,
        category_id: data.category_id ?? null,
        name: data.name,
        description: data.description,
        image_url: data.image_url ?? null,
        duration_mins: data.duration_mins,
        price_type: data.price_type,
        price_minor: priceMinor,
        buffer_before_mins: data.buffer_before_mins,
        buffer_after_mins: data.buffer_after_mins,
        is_active: data.is_active,
        sort_order: data.sort_order,
      })
      .select("*")
      .single();

    if (error) throw new BookingApiError(error.message, 400);

    // Auto-assign to default solo staff if there is only 1 active staff member
    const { data: staffRows } = await admin
      .from("booking_staff")
      .select("id")
      .eq("store_id", store.id)
      .eq("is_active", true);
    if (staffRows && staffRows.length === 1) {
      await admin.from("booking_staff_services").upsert(
        { store_id: store.id, staff_id: staffRows[0].id, service_id: svc.id },
        { onConflict: "staff_id,service_id", ignoreDuplicates: true }
      );
    }

    let addons: any[] = [];
    if (data.addons.length > 0) {
      const { data: insAddons, error: addonErr } = await admin
        .from("booking_service_addons")
        .insert(
          data.addons.map((a, idx) => ({
            store_id: store.id,
            service_id: svc.id,
            name: a.name,
            extra_duration_mins: a.extra_duration_mins,
            extra_price_minor: a.extra_price_minor,
            is_active: a.is_active,
            sort_order: idx,
          }))
        )
        .select("*");
      if (addonErr) throw new BookingApiError(addonErr.message, 400);
      addons = insAddons ?? [];
    }

    return NextResponse.json({ service: { ...svc, addons } }, { status: 201 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
