import { NextRequest, NextResponse } from "next/server";
import { bookingErrorResponse, resolvePublicBookingStore } from "@/lib/bookings/serverAuth";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, props: { params: Promise<{ subdomain: string }> }) {
  try {
    const { subdomain } = await props.params;
    const { store, settings, admin } = await resolvePublicBookingStore(subdomain);

    const [catsRes, svcsRes, addonsRes, staffRes, staffSvcRes] = await Promise.all([
      admin.from("booking_service_categories").select("id, name, sort_order").eq("store_id", store.id).order("sort_order").order("name"),
      admin.from("booking_services").select("id, category_id, name, description, image_url, duration_mins, price_type, price_minor, buffer_before_mins, buffer_after_mins, sort_order").eq("store_id", store.id).eq("is_active", true).order("sort_order").order("name"),
      admin.from("booking_service_addons").select("id, service_id, name, extra_duration_mins, extra_price_minor, sort_order").eq("store_id", store.id).eq("is_active", true).order("sort_order"),
      admin.from("booking_staff").select("id, name, role, bio, avatar_url, is_default, sort_order").eq("store_id", store.id).eq("is_active", true).order("sort_order").order("name"),
      admin.from("booking_staff_services").select("staff_id, service_id, price_minor_override, duration_mins_override").eq("store_id", store.id),
    ]);

    const addonsBySvc = new Map<string, any[]>();
    for (const a of addonsRes.data ?? []) {
      const arr = addonsBySvc.get(a.service_id) ?? [];
      arr.push(a);
      addonsBySvc.set(a.service_id, arr);
    }

    const staffBySvc = new Map<string, Array<{ staff_id: string; price_minor_override: number | null; duration_mins_override: number | null }>>();
    for (const ss of staffSvcRes.data ?? []) {
      const arr = staffBySvc.get(ss.service_id) ?? [];
      arr.push(ss);
      staffBySvc.set(ss.service_id, arr);
    }

    const staff = (staffRes.data ?? []) as any[];
    const services = ((svcsRes.data ?? []) as any[]).map((s: any) => ({
      ...s,
      addons: addonsBySvc.get(s.id) ?? [],
      staffOptions: staffBySvc.get(s.id) ?? [],
    }));

    return NextResponse.json({
      website: {
        name: store.name,
        subdomain: store.subdomain,
        stripeConnected: Boolean((store as any).stripe_account_id),
      },
      settings: {
        timezone: settings.timezone,
        currency: settings.currency,
        min_notice_mins: settings.min_notice_mins,
        max_advance_days: settings.max_advance_days,
        slot_step_mins: settings.slot_step_mins,
        approval_mode: settings.approval_mode,
        cancel_cutoff_hours: settings.cancel_cutoff_hours,
        reschedule_cutoff_hours: settings.reschedule_cutoff_hours,
        deposit_type: settings.deposit_type,
        deposit_value: settings.deposit_value,
        hold_duration_mins: settings.hold_duration_mins,
        policy_text: settings.policy_text,
        booking_page_intro: settings.booking_page_intro,
      },
      soloMode: staff.length <= 1,
      categories: catsRes.data ?? [],
      services,
      staff,
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
