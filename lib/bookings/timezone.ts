/**
 * Pure IANA timezone helpers using standard Intl.DateTimeFormat.
 * Handles UK March spring-forward, UK October fall-back, and non-UK zones.
 */

const FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();
const TZ_NAME_CACHE = new Map<string, Intl.DateTimeFormat>();

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || typeof tz !== "string" || tz.length > 80) return false;
  // Reject bare abbreviations like "gmt" or "bst" that are not canonical IANA areas (except UTC)
  if (tz !== "UTC" && !tz.includes("/")) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function getPartsFormatter(tz: string): Intl.DateTimeFormat {
  let fmt = FORMATTER_CACHE.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    FORMATTER_CACHE.set(tz, fmt);
  }
  return fmt;
}

function getTzShortFormatter(tz: string): Intl.DateTimeFormat {
  let fmt = TZ_NAME_CACHE.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      timeZoneName: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    TZ_NAME_CACHE.set(tz, fmt);
  }
  return fmt;
}

export interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  dateKey: string; // YYYY-MM-DD
  minuteOfDay: number; // 0..1439
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) throw new Error(`Invalid date key: ${dateKey}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function formatDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return formatDateKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function dayOfWeekForDateKey(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function compareDateKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function enumerateDateKeys(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  let cur = fromDate;
  let guard = 0;
  while (cur <= toDate && guard < 400) {
    out.push(cur);
    cur = addDaysToDateKey(cur, 1);
    guard += 1;
  }
  return out;
}

export function getLocalDateParts(utcMs: number, tz: string): LocalDateParts {
  const parts = getPartsFormatter(tz).formatToParts(new Date(utcMs));
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;
  for (const p of parts) {
    if (p.type === "year") year = Number(p.value);
    else if (p.type === "month") month = Number(p.value);
    else if (p.type === "day") day = Number(p.value);
    else if (p.type === "hour") hour = Number(p.value) % 24;
    else if (p.type === "minute") minute = Number(p.value);
    else if (p.type === "second") second = Number(p.value);
  }
  const dateKey = formatDateKey(year, month, day);
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayOfWeek: dayOfWeekForDateKey(dateKey),
    dateKey,
    minuteOfDay: hour * 60 + minute,
  };
}

/**
 * Returns (local wall clock - UTC) in minutes at the given UTC instant.
 * E.g. Europe/London BST => +60, GMT => 0, America/New_York EST => -300.
 */
export function getOffsetMinutesAtUtc(utcMs: number, tz: string): number {
  const p = getLocalDateParts(utcMs, tz);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  // Truncate sub-second difference from utcMs
  const flooredUtcMs = Math.floor(utcMs / 1000) * 1000;
  return Math.round((asUtcMs - flooredUtcMs) / 60000);
}

export function getTimezoneShortName(utcMs: number, tz: string): string {
  const parts = getTzShortFormatter(tz).formatToParts(new Date(utcMs));
  return parts.find((p) => p.type === "timeZoneName")?.value ?? tz;
}

/**
 * Converts a local (dateKey, minuteOfDay) in `tz` to a UTC timestamp (ms).
 * - `minuteOfDay === 1440` is treated as `00:00` of the following calendar day.
 * - On spring-forward non-existent times (e.g. 01:30 on UK March change), advances to the first valid instant after the gap and sets `skipped: true`.
 * - On fall-back repeated times (e.g. 01:30 on UK October change), anchors to the first (earlier UTC, e.g. BST) occurrence by default.
 */
export function localDateMinuteToUtcMs(
  dateKey: string,
  minuteOfDay: number,
  tz: string,
  prefer: "first" | "second" = "first"
): { utcMs: number; skipped: boolean } {
  let targetDateKey = dateKey;
  let targetMin = minuteOfDay;
  while (targetMin >= 1440) {
    targetDateKey = addDaysToDateKey(targetDateKey, 1);
    targetMin -= 1440;
  }
  while (targetMin < 0) {
    targetDateKey = addDaysToDateKey(targetDateKey, -1);
    targetMin += 1440;
  }

  const { year, month, day } = parseDateKey(targetDateKey);
  const hour = Math.floor(targetMin / 60);
  const minute = targetMin % 60;
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0);

  // Sample offsets around the target wall time to detect DST transitions reliably
  const offsets = new Set<number>([
    getOffsetMinutesAtUtc(naiveUtcMs - 3 * 3600000, tz),
    getOffsetMinutesAtUtc(naiveUtcMs, tz),
    getOffsetMinutesAtUtc(naiveUtcMs + 3 * 3600000, tz),
  ]);

  const matches: number[] = [];
  for (const off of offsets) {
    const candidateUtc = naiveUtcMs - off * 60000;
    const p = getLocalDateParts(candidateUtc, tz);
    if (p.dateKey === targetDateKey && p.minuteOfDay === targetMin) {
      matches.push(candidateUtc);
    }
  }

  if (matches.length > 0) {
    matches.sort((a, b) => a - b);
    return {
      utcMs: prefer === "second" ? matches[matches.length - 1] : matches[0],
      skipped: false,
    };
  }

  // Spring-forward gap: find the exact transition instant (binary search over [naiveUtc - maxOff, naiveUtc - minOff])
  const sortedOffsets = Array.from(offsets).sort((a, b) => a - b);
  const preOffset = sortedOffsets[0];
  const postOffset = sortedOffsets[sortedOffsets.length - 1];
  // First valid instant after the gap is where the offset switches to postOffset
  let lo = naiveUtcMs - postOffset * 60000 - 3600000;
  let hi = naiveUtcMs - preOffset * 60000 + 3600000;
  while (hi - lo > 60000) {
    const mid = Math.floor((lo + hi) / 2 / 60000) * 60000;
    if (getOffsetMinutesAtUtc(mid, tz) === postOffset) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return { utcMs: hi, skipped: true };
}

export function dayHasDstTransition(dateKey: string, tz: string): boolean {
  const start = localDateMinuteToUtcMs(dateKey, 0, tz, "first").utcMs;
  const end = localDateMinuteToUtcMs(addDaysToDateKey(dateKey, 1), 0, tz, "first").utcMs;
  return getOffsetMinutesAtUtc(start, tz) !== getOffsetMinutesAtUtc(end, tz);
}

export function formatSlotTimeLabel(utcMs: number, tz: string, includeTzAbbr: boolean): string {
  const p = getLocalDateParts(utcMs, tz);
  const hm = `${pad2(p.hour)}:${pad2(p.minute)}`;
  if (!includeTzAbbr) return hm;
  return `${hm} ${getTimezoneShortName(utcMs, tz)}`;
}
