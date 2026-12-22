/** The local "YYYY-MM-DDTHH:mm" text used by the stall dashboard's date and time field. */
export interface DateTimeParts {
  y: number;
  m: number; // 0-11
  d: number;
  h: number;
  min: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-21T18:30" (local time) as parts, or null. */
export function parseDateTime(value: string): DateTimeParts | null {
  const hit = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!hit) return null;
  return { y: +hit[1], m: +hit[2] - 1, d: +hit[3], h: +hit[4], min: +hit[5] };
}

export function buildDateTime(p: DateTimeParts): string {
  return `${p.y}-${pad(p.m + 1)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}

/** The time the picker opens with: the saved one when there is a date, otherwise the field's default. */
export function startingTime(value: string, defaultTime: string): { hour: string; minute: string } {
  const p = parseDateTime(value);
  if (p) return { hour: pad(p.h), minute: pad(p.min) };
  const [hour, minute] = defaultTime.split(":");
  return { hour, minute };
}
