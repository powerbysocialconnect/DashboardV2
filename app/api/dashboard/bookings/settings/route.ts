import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, requireBookingDashboardStore } from "@/lib/bookings/serverAuth";
import { getOrCreateBookingSettings } from "@/lib/bookings/db";
import { getLocalDateParts, isValidIanaTimezone } from "@/lib/bookings/timezone";
import { sweepPendingBookingWork } from "@/lib/bookings/payments";

async function findAffectedBookingsForClosures(
  admin: any,
  storeId: string,
  closureDates: string[],
  timezone: string
) {
  if (closureDates.length === 0) return {};
  const sorted = [...closureDates].sort();
  const minIso = new Date(Date.parse(`${sorted[0]}T00:00:00Z`) - 24 * 3600_000).toISOString();
  const maxIso = new Date(Date.parse(`${sorted[sorted.length - 1]}T23:59:59Z`) + 24 * 3600_000).toISOString();

  const { data } = await admin
    .from("bookings")
    .select("id, reference, starts_at, client_name_snapshot, service_name_snapshot, staff_name_snapshot, status")
    .eq("store_id", storeId)
    .in("status", ["held", "pending_approval", "confirmed", "arrived"])
    .gte("starts_at", minIso)
    .lte("starts_at", maxIso)
    .order("starts_at", { ascending: true });

  const dateSet = new Set(closureDates);
  const byDate: Record<string, any[]> = {};
  for (const b of data ?? []) {
    const dk = getLocalDateParts(Date.parse(b.starts_at), timezone).dateKey;
    if (dateSet.has(dk)) {
      byDate[dk] = byDate[dk] ?? [];
      byDate[dk].push(b);
    }
  }
  return byDate;
}

export const dynamic = "force-dynamic";

const BusinessHourSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  is_closed: z.boolean(),
  open_minute: z.number().int().min(0).max(1439).nullable(),
  close_minute: z.number().int().min(1).max(1440).nullable(),
});

const ClosureSchema = z.object({
  closure_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(160).optional().default(""),
});

const UpdateSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  timezone: z.string().min(3).max(80).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  min_notice_mins: z.number().int().min(0).max(43200).optional(),
  max_advance_days: z.number().int().min(1).max(365).optional(),
  slot_step_mins: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20), z.literal(30), z.literal(60)]).optional(),
  approval_mode: z.enum(["instant", "manual"]).optional(),
  approval_expiry_hours: z.number().int().min(1).max(168).optional(),
  cancel_cutoff_hours: z.number().int().min(0).max(720).optional(),
  reschedule_cutoff_hours: z.number().int().min(0).max(720).optional(),
  deposit_type: z.enum(["none", "fixed", "percent", "full"]).optional(),
  deposit_value: z.number().int().min(0).max(1000000).optional(),
  hold_duration_mins: z.number().int().min(35).max(60).optional(),
  policy_text: z.string().max(2000).optional(),
  booking_page_intro: z.string().max(500).optional(),
  business_hours: z.array(BusinessHourSchema).optional(),
  closures: z.array(ClosureSchema).optional(),
});

export async function GET() {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    // Best-effort sweeper after response so stranded retryable refunds recover automatically without blocking
    after(() =>
      sweepPendingBookingWork(admin).catch((err) => {
        console.error("[bookings/settings] sweeper error:", err);
      })
    );

    const settings = await getOrCreateBookingSettings(store.id, admin);
    const [hoursRes, closuresRes] = await Promise.all([
      admin.from("booking_business_hours").select("*").eq("store_id", store.id).order("day_of_week"),
      admin.from("booking_business_closures").select("*").eq("store_id", store.id).order("closure_date"),
    ]);
    const closuresList = closuresRes.data ?? [];
    const affectedByClosure = await findAffectedBookingsForClosures(
      admin,
      store.id,
      closuresList.map((c: any) => c.closure_date),
      settings.timezone
    );
    return NextResponse.json({
      store: {
        id: store.id,
        name: store.name,
        subdomain: store.subdomain,
        stripeConnected: Boolean(store.stripe_account_id),
      },
      settings,
      business_hours: hoursRes.data ?? [],
      closures: closuresList,
      affectedByClosure,
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { store, admin } = await requireBookingDashboardStore();
    const body = await request.json().catch(() => null);
    const parsed = UpdateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Invalid settings payload.", 400);
    }
    const data = parsed.data;
    const current = await getOrCreateBookingSettings(store.id, admin);

    if (data.timezone && !isValidIanaTimezone(data.timezone)) {
      throw new BookingApiError("Please select a valid IANA time zone (for example, Europe/London).", 400);
    }

    const cancelCutoff = data.cancel_cutoff_hours ?? current.cancel_cutoff_hours;
    const rescheduleCutoff = data.reschedule_cutoff_hours ?? current.reschedule_cutoff_hours;
    if (rescheduleCutoff < cancelCutoff) {
      throw new BookingApiError("Move cutoff must be at least as long as the cancellation cutoff.", 400);
    }

    const depositType = data.deposit_type ?? current.deposit_type;
    let depositValue = data.deposit_value ?? current.deposit_value;
    if (depositType === "none" || depositType === "full") depositValue = 0;
    if (depositType === "fixed" && depositValue < 50) {
      throw new BookingApiError("Fixed deposit must be at least 50p (0.50).", 400);
    }
    if (depositType === "percent" && (depositValue < 1 || depositValue > 100)) {
      throw new BookingApiError("Percentage deposit must be between 1% and 100%.", 400);
    }

    // Validate business_hours BEFORE mutating anything to prevent partial saves
    if (data.business_hours) {
      for (const h of data.business_hours) {
        if (!h.is_closed && (h.open_minute === null || h.close_minute === null || h.close_minute <= h.open_minute)) {
          throw new BookingApiError("Closing time must be after opening time.", 400);
        }
      }
    }

    const patch: Record<string, unknown> = {
      enabled: data.enabled ?? current.enabled,
      timezone: data.timezone ?? current.timezone,
      currency: data.currency ?? current.currency,
      min_notice_mins: data.min_notice_mins ?? current.min_notice_mins,
      max_advance_days: data.max_advance_days ?? current.max_advance_days,
      slot_step_mins: data.slot_step_mins ?? current.slot_step_mins,
      approval_mode: data.approval_mode ?? current.approval_mode,
      approval_expiry_hours: data.approval_expiry_hours ?? current.approval_expiry_hours,
      cancel_cutoff_hours: cancelCutoff,
      reschedule_cutoff_hours: rescheduleCutoff,
      deposit_type: depositType,
      deposit_value: depositValue,
      hold_duration_mins: data.hold_duration_mins ?? current.hold_duration_mins,
      policy_text: data.policy_text ?? current.policy_text,
      booking_page_intro: data.booking_page_intro ?? current.booking_page_intro,
      updated_at: new Date().toISOString(),
    };

    const { data: updated, error: updErr } = await admin
      .from("booking_settings")
      .update(patch)
      .eq("store_id", store.id)
      .select("*")
      .single();
    if (updErr) throw new BookingApiError(updErr.message, 400);

    if (data.business_hours) {
      const { error: bhErr } = await admin.from("booking_business_hours").upsert(
        data.business_hours.map((h) => ({
          store_id: store.id,
          day_of_week: h.day_of_week,
          is_closed: h.is_closed,
          open_minute: h.is_closed ? null : h.open_minute,
          close_minute: h.is_closed ? null : h.close_minute,
        })),
        { onConflict: "store_id,day_of_week" }
      );
      if (bhErr) throw new BookingApiError(bhErr.message, 400);
    }

    if (data.closures) {
      const uniqueClosures = Array.from(
        new Map(data.closures.map((c) => [c.closure_date, c])).values()
      );
      const { error: delClErr } = await admin
        .from("booking_business_closures")
        .delete()
        .eq("store_id", store.id);
      if (delClErr) throw new BookingApiError(delClErr.message, 400);

      if (uniqueClosures.length > 0) {
        const { error: clErr } = await admin.from("booking_business_closures").insert(
          uniqueClosures.map((c) => ({
            store_id: store.id,
            closure_date: c.closure_date,
            reason: c.reason ?? "",
          }))
        );
        if (clErr) throw new BookingApiError(clErr.message, 400);
      }
    }

    const [hoursRes, closuresRes] = await Promise.all([
      admin.from("booking_business_hours").select("*").eq("store_id", store.id).order("day_of_week"),
      admin.from("booking_business_closures").select("*").eq("store_id", store.id).order("closure_date"),
    ]);
    const freshClosures = closuresRes.data ?? [];
    const affectedByClosure = await findAffectedBookingsForClosures(
      admin,
      store.id,
      freshClosures.map((c: any) => c.closure_date),
      updated.timezone
    );

    return NextResponse.json({
      settings: updated,
      business_hours: hoursRes.data ?? [],
      closures: freshClosures,
      affectedByClosure,
    });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
