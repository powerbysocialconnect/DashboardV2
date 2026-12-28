"use client";

import React from "react";
import type { BookingEventRecord, BookingRecord, BookingRefundRecord } from "@/lib/bookings/types";
import { getLocalDateParts, pad2, parseDateKey } from "@/lib/bookings/timezone";
import type { MenuOption } from "./OwnerControls";

const ICON_PATHS = {
  plus: <path d="M5 12h14m-7-7v14" />,
  left: <path d="m12 19l-7-7l7-7m7 7H5" />,
  right: <path d="M5 12h14m-7-7l7 7l-7 7" />,
  close: <path d="M18 6L6 18M6 6l12 12" />,
  check: <path d="M20 6L9 17l-5-5" />,
  search: (
    <>
      <path d="m21 21l-4.34-4.34" />
      <circle cx="11" cy="11" r="8" />
    </>
  ),
} as const;

export function ObIcon({ name, size = 16 }: { name: keyof typeof ICON_PATHS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

const STATUS_META: Record<string, { label: string; tone: string }> = {
  held: { label: "Awaiting payment", tone: "is-amber" },
  pending_approval: { label: "Awaiting approval", tone: "is-amber" },
  confirmed: { label: "Confirmed", tone: "is-green" },
  arrived: { label: "Arrived", tone: "is-blue" },
  completed: { label: "Completed", tone: "is-violet" },
  no_show: { label: "No-show", tone: "is-rose" },
  cancelled: { label: "Cancelled", tone: "is-red" },
  expired: { label: "Expired", tone: "" },
  blocked: { label: "Blocked", tone: "" },
};

export function statusLabel(status: string): string {
  return STATUS_META[status]?.label ?? status.replace(/_/g, " ");
}

export function StatusTag({ status }: { status: string }) {
  return <span className={`ob-tag ${STATUS_META[status]?.tone ?? ""}`}>{statusLabel(status)}</span>;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (parts[0][0] + last).toUpperCase();
}

const AVATAR_TONES = ["", "is-moss", "is-lilac", "is-blue"];

export function OwnerAvatar({ name, src, index = 0 }: { name: string; src?: string | null; index?: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="ob-avatar" src={src} alt="" />;
  }
  return (
    <span className={`ob-avatar ${AVATAR_TONES[index % AVATAR_TONES.length]}`} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}

function dateOf(dateKey: string): Date {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day));
}

function fmt(dateKey: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(dateOf(dateKey)).replace(",", "");
}

/** Thursday 21 January 2027 */
export const longDate = (key: string) => fmt(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** Thursday 21 January */
export const longDay = (key: string) => fmt(key, { weekday: "long", day: "numeric", month: "long" });
/** Thu 21 Jan 2027 */
export const shortDate = (key: string) => fmt(key, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
/** Mon 18 Jan */
export const shortDay = (key: string) => fmt(key, { weekday: "short", day: "numeric", month: "short" });
/** 21 Jan 2027 */
export const plainDate = (key: string) => fmt(key, { day: "numeric", month: "short", year: "numeric" });

/** 18–24 January 2027, 28 December 2026 – 3 January 2027 */
export function weekRangeLabel(startKey: string, endKey: string): string {
  const start = parseDateKey(startKey);
  const end = parseDateKey(endKey);
  const full = fmt(endKey, { day: "numeric", month: "long", year: "numeric" });
  if (start.year !== end.year) {
    return `${fmt(startKey, { day: "numeric", month: "long", year: "numeric" })} – ${full}`;
  }
  if (start.month !== end.month) return `${fmt(startKey, { day: "numeric", month: "long" })} – ${full}`;
  return `${start.day}–${full}`;
}

export function minuteLabel(minute: number): string {
  return `${pad2(Math.floor(minute / 60))}:${pad2(minute % 60)}`;
}

export function timeRange(startIso: string, endIso: string, tz: string): string {
  const start = getLocalDateParts(Date.parse(startIso), tz);
  const end = getLocalDateParts(Date.parse(endIso), tz);
  return `${minuteLabel(start.minuteOfDay)}–${minuteLabel(end.minuteOfDay)}`;
}

export function dateTimeLabel(iso: string, tz: string): string {
  const parts = getLocalDateParts(Date.parse(iso), tz);
  return `${plainDate(parts.dateKey)}, ${minuteLabel(parts.minuteOfDay)}`;
}

export function zoneLabel(tz: string): { short: string; long: string } {
  if (tz === "Europe/London") return { short: "UK time", long: "UK local time" };
  const city = (tz.split("/").pop() ?? tz).replace(/_/g, " ");
  return { short: "Local time", long: `${city} local time` };
}

export function durationLabel(mins: number): string {
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** Quarter-hour times, plus the current value when it sits between them. */
export function quarterHourOptions(from: number, to: number, current?: number): MenuOption[] {
  const minutes = new Set<number>();
  for (let m = from; m <= to; m += 15) minutes.add(m);
  if (current !== undefined && Number.isFinite(current)) minutes.add(current);
  return [...minutes].sort((a, b) => a - b).map((m) => ({ value: String(m), label: minuteLabel(m) }));
}

export function sourceLabel(source: BookingRecord["source"]): string {
  return source === "online" ? "Website" : source === "walk_in" ? "Walk-in" : "Phone";
}

const EVENT_TITLES: Record<string, string> = {
  created: "Booking made",
  rescheduled: "Appointment moved",
  reopened: "Appointment reopened",
  notes_updated: "Private note saved",
  payment_confirmed: "Deposit received",
  hold_expired: "Payment not finished in time",
  checkout_expired: "Payment page expired",
  approval_expired: "Request expired without an answer",
  checkout_creation_failed: "Payment page could not open",
  refund_not_started: "Refund not started",
  refund_succeeded: "Refund completed",
  refund_retryable_failure: "Refund did not go through",
  refund_permanent_rejection: "Refund rejected by Stripe",
  duplicate_payment_received: "Second payment received",
  duplicate_payment_refunded: "Second payment refunded",
  late_payment_rebooked: "Late payment received, time kept",
  late_payment_slot_taken: "Late payment received, time already taken",
  late_payment_on_cancelled: "Payment received after cancellation",
};

const STATUS_EVENT_TITLES: Record<string, string> = {
  held: "Waiting for payment",
  pending_approval: "Booking requested",
  confirmed: "Booking confirmed",
  arrived: "Client arrived",
  completed: "Appointment completed",
  no_show: "Marked as a no-show",
  cancelled: "Booking cancelled",
  expired: "Booking expired",
};

export function eventTitle(event: BookingEventRecord): string {
  if (EVENT_TITLES[event.event_type] && !(event.event_type === "created" && event.to_status)) {
    return EVENT_TITLES[event.event_type];
  }
  if (event.to_status && STATUS_EVENT_TITLES[event.to_status]) return STATUS_EVENT_TITLES[event.to_status];
  const text = event.event_type.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function eventActor(event: BookingEventRecord): string {
  return { visitor: "Website", owner: "Your team", system: "Automatic", stripe: "Payment" }[event.actor_type] ?? "Automatic";
}

const REFUND_REASONS: Record<BookingRefundRecord["kind"], string> = {
  client_cancel: "Client cancelled",
  owner_cancel: "You cancelled",
  owner_decline: "Request declined",
  approval_expired: "Request expired",
  late_payment_auto: "Late payment",
  duplicate_payment_auto: "Second payment",
  owner_manual: "Refund you started",
};

export function refundReason(kind: BookingRefundRecord["kind"]): string {
  return REFUND_REASONS[kind] ?? "Refund";
}

export function OwnerSidePanel({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <aside className="ob-panel" aria-label={title}>
      <div className="ob-panel-head">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <button type="button" className="ob-btn-secondary ob-btn-square" aria-label="Close" onClick={onClose}>
          <ObIcon name="close" />
        </button>
      </div>
      {children}
    </aside>
  );
}

export function OwnerPageHead({
  title,
  intro,
  site,
  back,
  actionsBeside = false,
  children,
}: {
  title: string;
  intro: string;
  site?: string;
  back?: { label: string; onClick: () => void };
  /** Keep several buttons beside the title on phones instead of under it. */
  actionsBeside?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={`ob-header${actionsBeside ? " is-beside" : ""}`}>
      <div>
        {back && (
          <button type="button" className="ob-back" data-own-back onClick={back.onClick}>
            <ObIcon name="left" />
            {back.label}
          </button>
        )}
        <h1 className="ob-title">{title}</h1>
        <p className="ob-subtitle">{intro}</p>
        {site && <small className="ob-site">{site}</small>}
      </div>
      {children && <div className="ob-header-actions">{children}</div>}
    </div>
  );
}

export function OwnerSearch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="ob-search">
      <input
        className="ob-input"
        type="text"
        role="searchbox"
        value={value}
        placeholder={label}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      />
      <ObIcon name="search" size={15} />
    </div>
  );
}

export function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat("en-GB", { style: "currency", currency }).formatToParts(0);
    return parts.find((p) => p.type === "currency")?.value ?? currency;
  } catch {
    return currency;
  }
}

export function countLabel(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
