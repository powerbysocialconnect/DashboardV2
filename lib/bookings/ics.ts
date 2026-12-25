import type { BookingRecord } from "./types";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsUtc(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

export interface BuildIcsOptions {
  booking: Pick<
    BookingRecord,
    | "id"
    | "reference"
    | "starts_at"
    | "ends_at"
    | "ics_sequence"
    | "service_name_snapshot"
    | "staff_name_snapshot"
    | "timezone_snapshot"
  >;
  websiteName: string;
  method: "REQUEST" | "CANCEL";
  manageUrl?: string | null;
  nowMs?: number;
}

/**
 * Generates an RFC 5545 .ics calendar invite for a booking.
 * Uses a stable UID and monotonically increasing SEQUENCE so moves and cancellations update cleanly.
 */
export function buildBookingIcs(opts: BuildIcsOptions): string {
  const { booking, websiteName, method, manageUrl } = opts;
  const uid = `booking-${booking.id}@pixeocommerce.com`;
  const status = method === "CANCEL" ? "CANCELLED" : "CONFIRMED";
  const summary =
    method === "CANCEL"
      ? `Cancelled: ${booking.service_name_snapshot} — ${websiteName}`
      : `${booking.service_name_snapshot} — ${websiteName}`;

  const descLines = [
    `Reference: ${booking.reference}`,
    `Service: ${booking.service_name_snapshot}`,
    `With: ${booking.staff_name_snapshot}`,
    `Time zone: ${booking.timezone_snapshot}`,
  ];
  if (manageUrl && method !== "CANCEL") {
    descLines.push(`Manage booking: ${manageUrl}`);
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PixeoCommerce//Bookings//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `SEQUENCE:${Math.max(0, booking.ics_sequence)}`,
    `DTSTAMP:${formatIcsUtc(opts.nowMs ?? Date.now())}`,
    `DTSTART:${formatIcsUtc(booking.starts_at)}`,
    `DTEND:${formatIcsUtc(booking.ends_at)}`,
    `STATUS:${status}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descLines.join("\n"))}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];

  return lines.join("\r\n");
}
