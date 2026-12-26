import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

const CreateClientSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().email().nullable().optional().or(z.literal("")),
  phone: z.string().max(40).optional().default(""),
  private_notes: z.string().max(2000).optional().default(""),
});

export async function GET(request: NextRequest) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const search = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();

    const [clientsRes, bookingsRes] = await Promise.all([
      admin
        .from("booking_clients")
        .select("*")
        .eq("store_id", store.id)
        .is("anonymised_at", null)
        .order("updated_at", { ascending: false }),
      admin
        .from("bookings")
        .select("client_id, status, starts_at")
        .eq("store_id", store.id)
        .not("client_id", "is", null),
    ]);

    const stats = new Map<string, { visits: number; noShows: number; upcoming: number; lastVisit: string | null }>();
    const nowMs = Date.now();
    for (const b of bookingsRes.data ?? []) {
      if (!b.client_id) continue;
      const s = stats.get(b.client_id) ?? { visits: 0, noShows: 0, upcoming: 0, lastVisit: null };
      if (b.status === "completed") {
        s.visits += 1;
        if (!s.lastVisit || b.starts_at > s.lastVisit) s.lastVisit = b.starts_at;
      } else if (b.status === "no_show") {
        s.noShows += 1;
      } else if (["confirmed", "pending_approval", "arrived"].includes(b.status) && Date.parse(b.starts_at) >= nowMs) {
        s.upcoming += 1;
      }
      stats.set(b.client_id, s);
    }

    let clients = ((clientsRes.data ?? []) as any[]).map((c: any) => ({
      ...c,
      ...(stats.get(c.id) ?? { visits: 0, noShows: 0, upcoming: 0, lastVisit: null }),
    }));

    if (search) {
      clients = clients.filter(
        (c: any) =>
          c.name.toLowerCase().includes(search) ||
          (c.email ?? "").toLowerCase().includes(search) ||
          (c.phone ?? "").toLowerCase().includes(search)
      );
    }

    return NextResponse.json({ clients });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const body = await request.json().catch(() => null);
    const parsed = CreateClientSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid client data.", 400);
    }
    const { data, error } = await admin
      .from("booking_clients")
      .insert({
        store_id: store.id,
        name: parsed.data.name,
        email: parsed.data.email ? parsed.data.email.trim().toLowerCase() : null,
        phone: parsed.data.phone,
        private_notes: parsed.data.private_notes,
      })
      .select("*")
      .single();
    if (error) throw new BookingApiError(error.message, 400);
    return NextResponse.json({ client: data }, { status: 201 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
