import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";
import { findOrCreateClientSafe, getOrCreateBookingSettings } from "@/lib/bookings/db";
import { calculateBookingPriceAndDeposit } from "@/lib/bookings/rules";
import { deriveManageToken, generateBookingReference, hashManageToken } from "@/lib/bookings/rules.server";
import { sendBookingEmailOnce } from "@/lib/bookings/emails";
import type { BookingRecord } from "@/lib/bookings/types";

export const dynamic = "force-dynamic";

const CreateOwnerBookingSchema = z.object({
  service_id: z.string().uuid(),
  addon_ids: z.array(z.string().uuid()).optional().default([]),
  staff_id: z.string().uuid(),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime().optional(),
  source: z.enum(["phone", "walk_in"]).default("phone"),
  client_name: z.string().trim().min(1).max(120),
  client_email: z.string().email().nullable().optional().or(z.literal("")),
  client_phone: z.string().max(40).optional().default(""),
  client_notes: z.string().max(1000).optional().default(""),
  private_notes: z.string().max(2000).optional().default(""),
});

export async function GET(request: NextRequest) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const staffId = searchParams.get("staffId");
    const status = searchParams.get("status");

    let q = admin.from("bookings").select("*").eq("store_id", store.id).order("starts_at", { ascending: true });
    if (from) q = q.gte("ends_at", from);
    if (to) q = q.lte("starts_at", to);
    if (staffId) q = q.eq("staff_id", staffId);
    if (status) q = q.eq("status", status);

    const { data, error } = await q.limit(500);
    if (error) throw new BookingApiError(error.message, 400);
    return NextResponse.json({ bookings: data ?? [] });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, store, admin } = await requireBookingDashboardStore({ needsAddon: true });
    const body = await request.json().catch(() => null);
    const parsed = CreateOwnerBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid booking details.", 400);
    }
    const data = parsed.data;
    const settings = await getOrCreateBookingSettings(store.id, admin);

    const [svcRes, staffRes, staffSvcRes, addonsRes] = await Promise.all([
      admin.from("booking_services").select("*").eq("store_id", store.id).eq("id", data.service_id).maybeSingle(),
      admin.from("booking_staff").select("*").eq("store_id", store.id).eq("id", data.staff_id).maybeSingle(),
      admin.from("booking_staff_services").select("*").eq("store_id", store.id).eq("staff_id", data.staff_id).eq("service_id", data.service_id).maybeSingle(),
      data.addon_ids.length > 0
        ? admin.from("booking_service_addons").select("*").eq("store_id", store.id).eq("service_id", data.service_id).in("id", data.addon_ids)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (!svcRes.data) throw new BookingApiError("Service not found.", 404);
    if (!staffRes.data) throw new BookingApiError("Team member not found.", 404);

    const addons = addonsRes.data ?? [];
    const baseDuration = staffSvcRes.data?.duration_mins_override ?? svcRes.data.duration_mins;
    const totalDurationMins = baseDuration + addons.reduce((acc: number, a: any) => acc + (a.extra_duration_mins ?? 0), 0);

    const startsAtMs = Date.parse(data.starts_at);
    const endsAtMs = data.ends_at ? Date.parse(data.ends_at) : startsAtMs + totalDurationMins * 60_000;
    if (!(endsAtMs > startsAtMs)) throw new BookingApiError("End time must be after start time.", 400);

    const price = calculateBookingPriceAndDeposit({
      priceType: svcRes.data.price_type,
      basePriceMinor: svcRes.data.price_minor,
      staffPriceOverrideMinor: staffSvcRes.data?.price_minor_override ?? null,
      addonsPriceMinor: addons.map((a: any) => a.extra_price_minor ?? 0),
      depositType: "none", // Manual phone / walk-in bookings are confirmed immediately without Stripe hold
      depositValue: 0,
      currency: settings.currency,
    });

    const clientId = await findOrCreateClientSafe({
      storeId: store.id,
      email: data.client_email || null,
      name: data.client_name,
      phone: data.client_phone,
      admin,
    });

    const bookingId = crypto.randomUUID();
    const manageToken = deriveManageToken(bookingId, 1);
    const manageHash = hashManageToken(manageToken);

    const { data: created, error } = await admin.rpc("create_booking_atomic", {
      p_id: bookingId,
      p_store_id: store.id,
      p_reference: generateBookingReference(),
      p_client_id: clientId,
      p_staff_id: staffRes.data.id,
      p_service_id: svcRes.data.id,
      p_requested_any_staff: false,
      p_source: data.source,
      p_starts_at: new Date(startsAtMs).toISOString(),
      p_ends_at: new Date(endsAtMs).toISOString(),
      p_buffer_before_mins: svcRes.data.buffer_before_mins,
      p_buffer_after_mins: svcRes.data.buffer_after_mins,
      p_timezone_snapshot: settings.timezone,
      p_service_name_snapshot: svcRes.data.name,
      p_service_price_type_snapshot: svcRes.data.price_type,
      p_service_price_minor_snapshot: staffSvcRes.data?.price_minor_override ?? svcRes.data.price_minor,
      p_service_duration_mins_snapshot: baseDuration,
      p_addons_snapshot: addons.map((a: any) => ({
        id: a.id,
        name: a.name,
        extra_duration_mins: a.extra_duration_mins,
        extra_price_minor: a.extra_price_minor,
      })),
      p_staff_name_snapshot: staffRes.data.name,
      p_client_name_snapshot: data.client_name,
      p_client_email_snapshot: data.client_email ? data.client_email.trim().toLowerCase() : null,
      p_client_phone_snapshot: data.client_phone,
      p_policy_snapshot: {
        cancel_cutoff_hours: settings.cancel_cutoff_hours,
        reschedule_cutoff_hours: settings.reschedule_cutoff_hours,
        deposit_type: settings.deposit_type,
        deposit_value: settings.deposit_value,
        policy_text: settings.policy_text,
      },
      p_currency: settings.currency,
      p_total_price_minor: price.totalPriceMinor,
      p_deposit_amount_minor: 0,
      p_status: "confirmed",
      p_payment_status: "none",
      p_hold_expires_at: null,
      p_approval_expires_at: null,
      p_created_ip_hash: null,
      p_client_notes: data.client_notes,
      p_private_notes: data.private_notes,
      p_manage_token_hash: manageHash,
      p_manage_token_expires_at: new Date(endsAtMs + 30 * 86400_000).toISOString(),
      p_actor_type: "owner",
      p_actor_id: user.id,
      p_check_time_blocks: true,
      p_enforce_hold_caps: false,
    });

    if (error) {
      if (error.code === "23P01" || error.message.includes("SLOT_TAKEN")) {
        throw new BookingApiError("That time overlaps another appointment or blocked time.", 409, "SLOT_TAKEN");
      }
      throw new BookingApiError(error.message, 400);
    }

    const booking = created as BookingRecord;
    if (booking.client_email_snapshot) {
      const origin = `${(process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "")}/store/${store.subdomain}`;
      await sendBookingEmailOnce({
        supabase: admin,
        booking,
        websiteName: store.name,
        siteOrigin: origin,
        type: "client_confirmed",
        recipient: booking.client_email_snapshot,
        dedupKey: `booked:${booking.id}`,
      });
    }

    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
