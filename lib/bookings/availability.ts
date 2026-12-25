import type {
  BookingBusinessClosure,
  BookingBusinessHour,
  BookingDayReason,
  BookingStaffHour,
  BookingStaffOverride,
} from "./types";
import {
  addDaysToDateKey,
  dayHasDstTransition,
  dayOfWeekForDateKey,
  enumerateDateKeys,
  formatSlotTimeLabel,
  getLocalDateParts,
  localDateMinuteToUtcMs,
} from "./timezone";

export interface AvailabilityStaffInput {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  durationOverrideMins?: number | null;
}

export interface AvailabilityBusyBooking {
  id?: string;
  staffId: string;
  startsAtMs: number;
  endsAtMs: number;
  bufferBeforeMins: number;
  bufferAfterMins: number;
  status: string;
  holdExpiresAtMs?: number | null;
}

export interface AvailabilityTimeBlock {
  staffId: string;
  startsAtMs: number;
  endsAtMs: number;
}

export interface AvailabilityInput {
  settings: {
    timezone: string;
    minNoticeMins: number;
    maxAdvanceDays: number;
    slotStepMins: number;
  };
  range: {
    fromDate: string; // YYYY-MM-DD in business timezone
    toDate: string; // YYYY-MM-DD inclusive
  };
  nowMs: number;
  service: {
    durationMins: number;
    bufferBeforeMins: number;
    bufferAfterMins: number;
  };
  addons: Array<{ extraDurationMins: number }>;
  eligibleStaff: AvailabilityStaffInput[];
  requestedStaffId: string | "any";
  businessHours: BookingBusinessHour[];
  businessClosures: BookingBusinessClosure[];
  staffHours: BookingStaffHour[];
  staffOverrides: BookingStaffOverride[];
  busyBookings: AvailabilityBusyBooking[];
  timeBlocks: AvailabilityTimeBlock[];
  excludeBookingId?: string;
}

export interface AvailabilitySlot {
  date: string; // YYYY-MM-DD in business timezone
  startsAtIso: string;
  endsAtIso: string;
  startsAtMs: number;
  endsAtMs: number;
  label: string; // "09:30" or "01:30 BST" on DST days
  period: "morning" | "afternoon" | "evening";
  availableStaffIds: string[];
}

export interface AvailabilityDaySummary {
  date: string;
  reason: BookingDayReason;
  slotCount: number;
  hasDstTransition: boolean;
}

export interface AvailabilityResult {
  timezone: string;
  days: AvailabilityDaySummary[];
  slotsByDate: Record<string, AvailabilitySlot[]>;
}

interface UtcInterval {
  startMs: number;
  endMs: number;
}

const ACTIVE_BOOKING_STATUSES = new Set(["pending_approval", "confirmed", "arrived"]);

function mergeIntervals(intervals: UtcInterval[]): UtcInterval[] {
  const valid = intervals
    .filter((i) => i.endMs > i.startMs)
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  if (valid.length === 0) return [];
  const merged: UtcInterval[] = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = valid[i];
    if (cur.startMs <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, cur.endMs);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function intersectIntervalLists(a: UtcInterval[], b: UtcInterval[]): UtcInterval[] {
  const out: UtcInterval[] = [];
  for (const ia of a) {
    for (const ib of b) {
      const startMs = Math.max(ia.startMs, ib.startMs);
      const endMs = Math.min(ia.endMs, ib.endMs);
      if (endMs > startMs) out.push({ startMs, endMs });
    }
  }
  return mergeIntervals(out);
}

function overlapsAny(range: UtcInterval, busy: UtcInterval[]): boolean {
  for (const b of busy) {
    if (range.startMs < b.endMs && b.startMs < range.endMs) return true;
  }
  return false;
}

function periodForHour(hour: number): "morning" | "afternoon" | "evening" {
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

function buildBusinessWindowsForDate(
  dateKey: string,
  tz: string,
  hoursByDow: Map<number, BookingBusinessHour>,
  closureSet: Set<string>
): UtcInterval[] {
  if (closureSet.has(dateKey)) return [];
  const dow = dayOfWeekForDateKey(dateKey);
  const bh = hoursByDow.get(dow);
  if (!bh || bh.is_closed || bh.open_minute === null || bh.close_minute === null) {
    return [];
  }
  const startMs = localDateMinuteToUtcMs(dateKey, bh.open_minute, tz, "first").utcMs;
  const endMs = localDateMinuteToUtcMs(dateKey, bh.close_minute, tz, "first").utcMs;
  return endMs > startMs ? [{ startMs, endMs }] : [];
}

function buildStaffWindowsForDate(
  staffId: string,
  dateKey: string,
  tz: string,
  businessWindows: UtcInterval[],
  closureSet: Set<string>,
  staffHours: BookingStaffHour[],
  staffOverrides: BookingStaffOverride[]
): UtcInterval[] {
  if (closureSet.has(dateKey)) return [];
  const dayOverrides = staffOverrides.filter(
    (o) => o.staff_id === staffId && o.override_date === dateKey
  );
  if (dayOverrides.some((o) => o.kind === "day_off")) {
    return [];
  }

  const dow = dayOfWeekForDateKey(dateKey);
  const weekly = staffHours
    .filter((h) => h.staff_id === staffId && h.day_of_week === dow)
    .map((h) => ({
      startMs: localDateMinuteToUtcMs(dateKey, h.start_minute, tz, "first").utcMs,
      endMs: localDateMinuteToUtcMs(dateKey, h.end_minute, tz, "first").utcMs,
    }))
    .filter((i) => i.endMs > i.startMs);

  const regularIntersected =
    businessWindows.length > 0 && weekly.length > 0
      ? intersectIntervalLists(weekly, businessWindows)
      : [];

  const extras = dayOverrides
    .filter((o) => o.kind === "extra_hours" && o.start_minute !== null && o.end_minute !== null)
    .map((o) => ({
      startMs: localDateMinuteToUtcMs(dateKey, o.start_minute!, tz, "first").utcMs,
      endMs: localDateMinuteToUtcMs(dateKey, o.end_minute!, tz, "first").utcMs,
    }))
    .filter((i) => i.endMs > i.startMs);

  return mergeIntervals([...regularIntersected, ...extras]);
}

/**
 * Single shared pure availability engine used by public /book, owner calendar, and rescheduling.
 */
export function computeAvailability(input: AvailabilityInput): AvailabilityResult {
  const { settings, range, nowMs, service, addons, requestedStaffId } = input;
  const tz = settings.timezone;
  const stepMs = Math.max(5, settings.slotStepMins) * 60000;
  const extraAddonMins = addons.reduce((acc, a) => acc + Math.max(0, a.extraDurationMins), 0);

  const staffList = input.eligibleStaff
    .filter((s) => s.isActive && (requestedStaffId === "any" || s.id === requestedStaffId))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  const hoursByDow = new Map<number, BookingBusinessHour>();
  for (const h of input.businessHours) hoursByDow.set(h.day_of_week, h);
  const closureSet = new Set(input.businessClosures.map((c) => c.closure_date));

  const requestedDates = enumerateDateKeys(range.fromDate, range.toDate);
  const paddedDates = enumerateDateKeys(
    addDaysToDateKey(range.fromDate, -1),
    addDaysToDateKey(range.toDate, 1)
  );

  // Build busy UTC intervals per staff member (bookings + live holds + time blocks)
  const busyByStaff = new Map<string, UtcInterval[]>();
  for (const s of staffList) busyByStaff.set(s.id, []);

  for (const b of input.busyBookings) {
    if (input.excludeBookingId && b.id === input.excludeBookingId) continue;
    const isLiveHold =
      b.status === "held" && (b.holdExpiresAtMs == null || b.holdExpiresAtMs > nowMs);
    if (!ACTIVE_BOOKING_STATUSES.has(b.status) && !isLiveHold) continue;
    const arr = busyByStaff.get(b.staffId);
    if (!arr) continue;
    arr.push({
      startMs: b.startsAtMs - Math.max(0, b.bufferBeforeMins) * 60000,
      endMs: b.endsAtMs + Math.max(0, b.bufferAfterMins) * 60000,
    });
  }
  for (const tb of input.timeBlocks) {
    const arr = busyByStaff.get(tb.staffId);
    if (!arr) continue;
    arr.push({ startMs: tb.startsAtMs, endMs: tb.endsAtMs });
  }
  for (const [sid, list] of busyByStaff.entries()) {
    busyByStaff.set(sid, mergeIntervals(list));
  }

  // Precompute business windows per padded date
  const bizByDate = new Map<string, UtcInterval[]>();
  for (const d of paddedDates) {
    bizByDate.set(d, buildBusinessWindowsForDate(d, tz, hoursByDow, closureSet));
  }

  // Precompute merged UTC working windows per staff member across paddedDates (handles midnight crossing)
  const staffMergedWindows = new Map<string, UtcInterval[]>();
  const staffHasWindowOnDate = new Map<string, Set<string>>();

  for (const s of staffList) {
    const all: UtcInterval[] = [];
    const openDates = new Set<string>();
    for (const d of paddedDates) {
      const wins = buildStaffWindowsForDate(
        s.id,
        d,
        tz,
        bizByDate.get(d) ?? [],
        closureSet,
        input.staffHours,
        input.staffOverrides
      );
      if (wins.length > 0) {
        openDates.add(d);
        all.push(...wins);
      }
    }
    staffMergedWindows.set(s.id, mergeIntervals(all));
    staffHasWindowOnDate.set(s.id, openDates);
  }

  const todayLocal = getLocalDateParts(nowMs, tz).dateKey;
  const maxDateKey = addDaysToDateKey(todayLocal, settings.maxAdvanceDays);
  const earliestAllowedMs = nowMs + Math.max(0, settings.minNoticeMins) * 60000;

  const requestedDateSet = new Set(requestedDates);
  const dstByDate = new Map<string, boolean>();
  for (const d of requestedDates) dstByDate.set(d, dayHasDstTransition(d, tz));

  // Collect slots keyed by (dateKey, startsAtMs, endsAtMs)
  const slotMapByDate = new Map<string, Map<string, AvailabilitySlot>>();
  for (const d of requestedDates) slotMapByDate.set(d, new Map());

  for (const s of staffList) {
    const windows = staffMergedWindows.get(s.id) ?? [];
    const busy = busyByStaff.get(s.id) ?? [];
    const durationMins = Math.max(
      5,
      (s.durationOverrideMins ?? service.durationMins) + extraAddonMins
    );
    const durationMs = durationMins * 60000;
    const bufBeforeMs = Math.max(0, service.bufferBeforeMins) * 60000;
    const bufAfterMs = Math.max(0, service.bufferAfterMins) * 60000;

    for (const win of windows) {
      for (let cursor = win.startMs; cursor + durationMs <= win.endMs; cursor += stepMs) {
        if (cursor < earliestAllowedMs) continue;
        const localStart = getLocalDateParts(cursor, tz);
        const d = localStart.dateKey;
        if (!requestedDateSet.has(d)) continue;
        if (d > maxDateKey) continue;

        const occupied: UtcInterval = {
          startMs: cursor - bufBeforeMs,
          endMs: cursor + durationMs + bufAfterMs,
        };
        if (overlapsAny(occupied, busy)) continue;

        const endsAtMs = cursor + durationMs;
        const dateSlots = slotMapByDate.get(d)!;
        // Key by startsAtMs (for "any" staff with different duration overrides, group by startsAtMs + endsAtMs)
        const slotKey = `${cursor}:${endsAtMs}`;
        const existing = dateSlots.get(slotKey);
        if (existing) {
          if (!existing.availableStaffIds.includes(s.id)) {
            existing.availableStaffIds.push(s.id);
          }
        } else {
          const isDstDay = dstByDate.get(d) ?? false;
          dateSlots.set(slotKey, {
            date: d,
            startsAtIso: new Date(cursor).toISOString(),
            endsAtIso: new Date(endsAtMs).toISOString(),
            startsAtMs: cursor,
            endsAtMs,
            label: formatSlotTimeLabel(cursor, tz, isDstDay),
            period: periodForHour(localStart.hour),
            availableStaffIds: [s.id],
          });
        }
      }
    }
  }

  const days: AvailabilityDaySummary[] = [];
  const slotsByDate: Record<string, AvailabilitySlot[]> = {};

  for (const d of requestedDates) {
    const slots = Array.from(slotMapByDate.get(d)!.values()).sort(
      (a, b) => a.startsAtMs - b.startsAtMs || a.endsAtMs - b.endsAtMs
    );
    slotsByDate[d] = slots;

    const anyStaffWorksDate = staffList.some((s) => staffHasWindowOnDate.get(s.id)?.has(d));
    let reason: BookingDayReason;
    if (slots.length > 0) {
      reason = "available";
    } else if (!anyStaffWorksDate || closureSet.has(d)) {
      reason = "closed";
    } else {
      reason = "full";
    }

    days.push({
      date: d,
      reason,
      slotCount: slots.length,
      hasDstTransition: dstByDate.get(d) ?? false,
    });
  }

  return { timezone: tz, days, slotsByDate };
}

/**
 * Fair "Anyone" staff ranking:
 * 1. Fewest active bookings on that local business date
 * 2. Fewest booked minutes on that local business date
 * 3. sortOrder ASC
 * 4. id ASC
 */
export function rankStaffForSlot(
  candidates: Array<{ id: string; sortOrder: number }>,
  activeCountByStaff: Record<string, number>,
  bookedMinsByStaff: Record<string, number>
): Array<{ id: string; sortOrder: number }> {
  return [...candidates].sort((a, b) => {
    const countDiff = (activeCountByStaff[a.id] ?? 0) - (activeCountByStaff[b.id] ?? 0);
    if (countDiff !== 0) return countDiff;
    const minsDiff = (bookedMinsByStaff[a.id] ?? 0) - (bookedMinsByStaff[b.id] ?? 0);
    if (minsDiff !== 0) return minsDiff;
    const orderDiff = a.sortOrder - b.sortOrder;
    if (orderDiff !== 0) return orderDiff;
    return a.id.localeCompare(b.id);
  });
}
