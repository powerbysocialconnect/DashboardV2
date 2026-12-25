import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import type {
  BookingBusinessClosure,
  BookingBusinessHour,
  BookingRecord,
  BookingService,
  BookingServiceAddon,
  BookingSettings,
  BookingStaff,
  BookingStaffHour,
  BookingStaffOverride,
  BookingStaffService,
  BookingTimeBlock,
} from "./types";
import { computeAvailability, rankStaffForSlot, type AvailabilityResult } from "./availability";
import { addDaysToDateKey, getLocalDateParts } from "./timezone";

export const DEFAULT_BOOKING_SETTINGS: Omit<BookingSettings, "store_id"> = {
  enabled: false,
  timezone: "Europe/London",
  currency: "GBP",
  min_notice_mins: 120,
  max_advance_days: 60,
  slot_step_mins: 15,
  approval_mode: "instant",
  approval_expiry_hours: 48,
  cancel_cutoff_hours: 24,
  reschedule_cutoff_hours: 24,
  deposit_type: "none",
  deposit_value: 0,
  hold_duration_mins: 35,
  reminder_hours_before: null,
  policy_text: "",
  booking_page_intro: "",
};

export const DEFAULT_BUSINESS_HOURS: Array<Omit<BookingBusinessHour, "id" | "store_id">> = [
  { day_of_week: 0, is_closed: true, open_minute: null, close_minute: null },
  { day_of_week: 1, is_closed: false, open_minute: 540, close_minute: 1080 },
  { day_of_week: 2, is_closed: false, open_minute: 540, close_minute: 1080 },
  { day_of_week: 3, is_closed: false, open_minute: 540, close_minute: 1080 },
  { day_of_week: 4, is_closed: false, open_minute: 540, close_minute: 1080 },
  { day_of_week: 5, is_closed: false, open_minute: 540, close_minute: 1080 },
  { day_of_week: 6, is_closed: false, open_minute: 540, close_minute: 1020 },
];

export async function getOrCreateBookingSettings(
  storeId: string,
  admin?: SupabaseClient
): Promise<BookingSettings> {
  const db = admin ?? createAdminClient();
  const { data } = await db
    .from("booking_settings")
    .select("*")
    .eq("store_id", storeId)
    .maybeSingle();

  if (data) return data as BookingSettings;

  const { error } = await db
    .from("booking_settings")
    .upsert({ store_id: storeId, ...DEFAULT_BOOKING_SETTINGS }, { onConflict: "store_id", ignoreDuplicates: true });
  if (error) throw new Error(`Failed to initialize booking_settings: ${error.message}`);

  const { data: created, error: readErr } = await db
    .from("booking_settings")
    .select("*")
    .eq("store_id", storeId)
    .single();
  if (readErr || !created) throw new Error(`Failed to read booking_settings: ${readErr?.message ?? "not found"}`);

  // Seed default Mon-Sat opening hours if none exist
  const { count } = await db
    .from("booking_business_hours")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId);

  if (!count) {
    await db.from("booking_business_hours").upsert(
      DEFAULT_BUSINESS_HOURS.map((h) => ({ store_id: storeId, ...h })),
      { onConflict: "store_id,day_of_week", ignoreDuplicates: true }
    );
  }

  return created as BookingSettings;
}

export async function loadStoreAvailabilityData(opts: {
  storeId: string;
  serviceId: string;
  addonIds?: string[];
  requestedStaffId: string | "any";
  fromDate: string;
  toDate: string;
  excludeBookingId?: string;
  nowMs?: number;
  admin?: SupabaseClient;
}): Promise<{
  settings: BookingSettings;
  service: BookingService;
  addons: BookingServiceAddon[];
  eligibleStaff: Array<BookingStaff & { price_minor_override: number | null; duration_mins_override: number | null }>;
  availability: AvailabilityResult;
}> {
  const db = opts.admin ?? createAdminClient();
  const nowMs = opts.nowMs ?? Date.now();
  const settings = await getOrCreateBookingSettings(opts.storeId, db);

  const [
    svcRes,
    addonsRes,
    staffRes,
    staffSvcRes,
    bizHoursRes,
    closuresRes,
    staffHoursRes,
    overridesRes,
  ] = await Promise.all([
    db.from("booking_services").select("*").eq("store_id", opts.storeId).eq("id", opts.serviceId).eq("is_active", true).maybeSingle(),
    db.from("booking_service_addons").select("*").eq("store_id", opts.storeId).eq("service_id", opts.serviceId).eq("is_active", true).order("sort_order"),
    db.from("booking_staff").select("*").eq("store_id", opts.storeId).eq("is_active", true).order("sort_order"),
    db.from("booking_staff_services").select("*").eq("store_id", opts.storeId).eq("service_id", opts.serviceId),
    db.from("booking_business_hours").select("*").eq("store_id", opts.storeId).order("day_of_week"),
    db.from("booking_business_closures").select("*").eq("store_id", opts.storeId).gte("closure_date", addDaysToDateKey(opts.fromDate, -1)).lte("closure_date", addDaysToDateKey(opts.toDate, 1)),
    db.from("booking_staff_hours").select("*").eq("store_id", opts.storeId),
    db.from("booking_staff_overrides").select("*").eq("store_id", opts.storeId).gte("override_date", addDaysToDateKey(opts.fromDate, -1)).lte("override_date", addDaysToDateKey(opts.toDate, 1)),
  ]);

  for (const [label, res] of [
    ["booking_services", svcRes],
    ["booking_service_addons", addonsRes],
    ["booking_staff", staffRes],
    ["booking_staff_services", staffSvcRes],
    ["booking_business_hours", bizHoursRes],
    ["booking_business_closures", closuresRes],
    ["booking_staff_hours", staffHoursRes],
    ["booking_staff_overrides", overridesRes],
  ] as const) {
    if (res.error) throw new Error(`Availability read failed (${label}): ${res.error.message}`);
  }

  if (!svcRes.data) {
    throw new Error("SERVICE_NOT_FOUND");
  }
  const service = svcRes.data as BookingService;
  const allAddons = (addonsRes.data ?? []) as BookingServiceAddon[];
  const selectedAddonIds = new Set(opts.addonIds ?? []);
  const selectedAddons = allAddons.filter((a) => selectedAddonIds.has(a.id));

  const staffSvcMap = new Map<string, BookingStaffService>();
  for (const ss of (staffSvcRes.data ?? []) as BookingStaffService[]) {
    staffSvcMap.set(ss.staff_id, ss);
  }

  const allStaff = (staffRes.data ?? []) as BookingStaff[];
  const eligibleStaff = allStaff
    .filter((s) => staffSvcMap.has(s.id))
    .map((s) => {
      const ov = staffSvcMap.get(s.id)!;
      return {
        ...s,
        price_minor_override: ov.price_minor_override,
        duration_mins_override: ov.duration_mins_override,
      };
    });

  // Query overlapping bookings & time blocks with +/- 2 day UTC pad to safely cover any timezone
  const rangeStartIso = new Date(Date.parse(`${opts.fromDate}T00:00:00Z`) - 48 * 3600_000).toISOString();
  const rangeEndIso = new Date(Date.parse(`${opts.toDate}T23:59:59Z`) + 48 * 3600_000).toISOString();

  const staffIds = eligibleStaff.map((s) => s.id);
  const [bookingsRes, blocksRes] = staffIds.length
    ? await Promise.all([
        db
          .from("bookings")
          .select("id, staff_id, starts_at, ends_at, buffer_before_mins, buffer_after_mins, status, hold_expires_at")
          .eq("store_id", opts.storeId)
          .in("staff_id", staffIds)
          .in("status", ["held", "pending_approval", "confirmed", "arrived"])
          .lt("starts_at", rangeEndIso)
          .gt("ends_at", rangeStartIso),
        db
          .from("booking_time_blocks")
          .select("staff_id, starts_at, ends_at")
          .eq("store_id", opts.storeId)
          .in("staff_id", staffIds)
          .lt("starts_at", rangeEndIso)
          .gt("ends_at", rangeStartIso),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];

  if (bookingsRes.error) throw new Error(`Availability read failed (bookings): ${bookingsRes.error.message}`);
  if (blocksRes.error) throw new Error(`Availability read failed (booking_time_blocks): ${blocksRes.error.message}`);

  const availability = computeAvailability({
    settings: {
      timezone: settings.timezone,
      minNoticeMins: settings.min_notice_mins,
      maxAdvanceDays: settings.max_advance_days,
      slotStepMins: settings.slot_step_mins,
    },
    range: { fromDate: opts.fromDate, toDate: opts.toDate },
    nowMs,
    service: {
      durationMins: service.duration_mins,
      bufferBeforeMins: service.buffer_before_mins,
      bufferAfterMins: service.buffer_after_mins,
    },
    addons: selectedAddons.map((a) => ({ extraDurationMins: a.extra_duration_mins })),
    eligibleStaff: eligibleStaff.map((s) => ({
      id: s.id,
      name: s.name,
      sortOrder: s.sort_order,
      isActive: s.is_active,
      durationOverrideMins: s.duration_mins_override,
    })),
    requestedStaffId: opts.requestedStaffId,
    businessHours: (bizHoursRes.data ?? []) as BookingBusinessHour[],
    businessClosures: (closuresRes.data ?? []) as BookingBusinessClosure[],
    staffHours: (staffHoursRes.data ?? []) as BookingStaffHour[],
    staffOverrides: (overridesRes.data ?? []) as BookingStaffOverride[],
    busyBookings: ((bookingsRes.data ?? []) as Array<{
      id: string;
      staff_id: string;
      starts_at: string;
      ends_at: string;
      buffer_before_mins: number;
      buffer_after_mins: number;
      status: string;
      hold_expires_at: string | null;
    }>).map((b) => ({
      id: b.id,
      staffId: b.staff_id,
      startsAtMs: Date.parse(b.starts_at),
      endsAtMs: Date.parse(b.ends_at),
      bufferBeforeMins: b.buffer_before_mins,
      bufferAfterMins: b.buffer_after_mins,
      status: b.status,
      holdExpiresAtMs: b.hold_expires_at ? Date.parse(b.hold_expires_at) : null,
    })),
    timeBlocks: ((blocksRes.data ?? []) as BookingTimeBlock[]).map((tb) => ({
      staffId: tb.staff_id,
      startsAtMs: Date.parse(tb.starts_at),
      endsAtMs: Date.parse(tb.ends_at),
    })),
    excludeBookingId: opts.excludeBookingId,
  });

  return {
    settings,
    service,
    addons: selectedAddons,
    eligibleStaff,
    availability,
  };
}

/**
 * Ranks available staff for an "Anyone" slot by fewest bookings and fewest minutes on that local business date.
 */
export async function rankStaffForDate(opts: {
  storeId: string;
  dateKey: string;
  timezone: string;
  candidates: Array<{ id: string; sortOrder: number }>;
  admin?: SupabaseClient;
}): Promise<Array<{ id: string; sortOrder: number }>> {
  if (opts.candidates.length <= 1) return opts.candidates;
  const db = opts.admin ?? createAdminClient();
  const startIso = new Date(Date.parse(`${opts.dateKey}T00:00:00Z`) - 24 * 3600_000).toISOString();
  const endIso = new Date(Date.parse(`${opts.dateKey}T23:59:59Z`) + 24 * 3600_000).toISOString();

  const { data } = await db
    .from("bookings")
    .select("staff_id, starts_at, ends_at, status, hold_expires_at")
    .eq("store_id", opts.storeId)
    .in("staff_id", opts.candidates.map((c) => c.id))
    .in("status", ["held", "pending_approval", "confirmed", "arrived"])
    .gte("starts_at", startIso)
    .lte("starts_at", endIso);

  const countByStaff: Record<string, number> = {};
  const minsByStaff: Record<string, number> = {};
  const nowMs = Date.now();
  for (const row of data ?? []) {
    if (row.status === "held" && row.hold_expires_at && Date.parse(row.hold_expires_at) <= nowMs) {
      continue;
    }
    const localDate = getLocalDateParts(Date.parse(row.starts_at), opts.timezone).dateKey;
    if (localDate !== opts.dateKey) continue;
    countByStaff[row.staff_id] = (countByStaff[row.staff_id] ?? 0) + 1;
    const mins = Math.max(0, Math.round((Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 60000));
    minsByStaff[row.staff_id] = (minsByStaff[row.staff_id] ?? 0) + mins;
  }

  return rankStaffForSlot(opts.candidates, countByStaff, minsByStaff);
}

/**
 * Find or create a booking_clients row for public bookings WITHOUT overwriting existing PII
 * (so a stranger cannot overwrite a client's phone or notes by typing their email).
 */
export async function findOrCreateClientSafe(opts: {
  storeId: string;
  email: string | null;
  name: string;
  phone: string;
  admin?: SupabaseClient;
}): Promise<string> {
  const db = opts.admin ?? createAdminClient();
  const normEmail = opts.email?.trim().toLowerCase() || null;

  if (normEmail) {
    const { data: existing, error: findErr } = await db
      .from("booking_clients")
      .select("id")
      .eq("store_id", opts.storeId)
      .is("anonymised_at", null)
      .eq("email", normEmail)
      .maybeSingle();
    if (findErr) throw new Error(`Failed to lookup booking client: ${findErr.message}`);
    if (existing?.id) return existing.id as string;
  }

  const { data: inserted, error } = await db
    .from("booking_clients")
    .insert({
      store_id: opts.storeId,
      email: normEmail,
      name: opts.name.trim(),
      phone: opts.phone.trim(),
    })
    .select("id")
    .single();

  if (error) {
    // Handle concurrent unique index race on (store_id, lower(email))
    if (error.code === "23505" && normEmail) {
      const { data: existing, error: findErr } = await db
        .from("booking_clients")
        .select("id")
        .eq("store_id", opts.storeId)
        .is("anonymised_at", null)
        .eq("email", normEmail)
        .maybeSingle();
      if (findErr) throw new Error(`Failed to lookup booking client: ${findErr.message}`);
      if (existing?.id) return existing.id as string;
    }
    throw new Error(`Failed to create booking client: ${error.message}`);
  }

  return inserted.id as string;
}

export async function findNearestFreeSlots(opts: {
  storeId: string;
  serviceId: string;
  addonIds?: string[];
  requestedStaffId: string | "any";
  aroundDate: string;
  limit?: number;
  admin?: SupabaseClient;
}) {
  const toDate = addDaysToDateKey(opts.aroundDate, 6);
  const { availability } = await loadStoreAvailabilityData({
    storeId: opts.storeId,
    serviceId: opts.serviceId,
    addonIds: opts.addonIds,
    requestedStaffId: opts.requestedStaffId,
    fromDate: opts.aroundDate,
    toDate,
    admin: opts.admin,
  });

  const flat = availability.days.flatMap((d) => availability.slotsByDate[d.date] ?? []);
  return flat.slice(0, opts.limit ?? 6);
}

/**
 * Simple in-memory sliding-window rate limiter for public booking routes.
 */
const RATE_BUCKETS = new Map<string, number[]>();

export function checkBookingRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const arr = (RATE_BUCKETS.get(key) ?? []).filter((t) => t > cutoff);
  if (arr.length >= maxRequests) {
    RATE_BUCKETS.set(key, arr);
    return false;
  }
  arr.push(now);
  RATE_BUCKETS.set(key, arr);
  return true;
}

export type BookingRecordRow = BookingRecord;
