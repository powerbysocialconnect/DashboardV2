"use client";

import React from "react";
import type { BookingBusinessClosure, BookingBusinessHour, BookingRecord, BookingTimeBlock } from "@/lib/bookings/types";
import { addDaysToDateKey, dayOfWeekForDateKey, getLocalDateParts } from "@/lib/bookings/timezone";
import { OwnerMenuSelect } from "./OwnerControls";
import {
  longDate,
  longDay,
  minuteLabel,
  ObIcon,
  OwnerAvatar,
  shortDay,
  StatusTag,
  statusLabel,
  weekRangeLabel,
  zoneLabel,
} from "./OwnerBookingParts";

const HOUR_PX = 62;
const STATUS_KEY = ["confirmed", "pending_approval", "arrived", "completed", "no_show", "blocked"];

type CalendarStaff = { id: string; name: string; avatar_url: string | null; is_active: boolean };

type CalendarItem = {
  key: string;
  staffId: string;
  dayKey: string;
  start: number;
  end: number;
  status: string;
  title: string;
  detail: string;
  open: () => void;
};

export function mondayOf(dateKey: string): string {
  return addDaysToDateKey(dateKey, -((dayOfWeekForDateKey(dateKey) + 6) % 7));
}

/** Cancelled and expired bookings leave the calendar unless money is still owed back. */
function belongsOnCalendar(booking: BookingRecord): boolean {
  if (booking.status !== "cancelled" && booking.status !== "expired") return true;
  return booking.paid_amount_minor > booking.refunded_amount_minor;
}

/** Puts items that overlap side by side. */
function withTracks(items: CalendarItem[]) {
  const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end);
  const placed: { item: CalendarItem; track: number; tracks: number }[] = [];
  let group: { item: CalendarItem; track: number; tracks: number }[] = [];
  let groupEnd = -1;
  const closeGroup = () => {
    const tracks = Math.max(1, ...group.map((g) => g.track + 1));
    group.forEach((g) => (g.tracks = tracks));
    placed.push(...group);
    group = [];
  };
  for (const item of sorted) {
    if (group.length && item.start >= groupEnd) closeGroup();
    if (!group.length) groupEnd = -1;
    let track = 0;
    while (group.some((g) => g.track === track && g.item.end > item.start)) track += 1;
    group.push({ item, track, tracks: 1 });
    groupEnd = Math.max(groupEnd, item.end);
  }
  if (group.length) closeGroup();
  return placed;
}

export function OwnerCalendar({
  view,
  date,
  tz,
  staff,
  bookings,
  blocks,
  businessHours,
  closures,
  teamFilter,
  selectedId,
  compact,
  onView,
  onDate,
  onTeamFilter,
  onOpenBooking,
  onOpenBlock,
}: {
  view: "day" | "week";
  date: string;
  tz: string;
  staff: CalendarStaff[];
  bookings: BookingRecord[];
  blocks: BookingTimeBlock[];
  businessHours: BookingBusinessHour[];
  closures: BookingBusinessClosure[];
  teamFilter: string;
  selectedId: string | null;
  compact: boolean;
  onView: (view: "day" | "week") => void;
  onDate: (dateKey: string) => void;
  onTeamFilter: (staffId: string) => void;
  onOpenBooking: (bookingId: string) => void;
  onOpenBlock: (block: BookingTimeBlock) => void;
}) {
  const activeStaff = staff.filter((s) => s.is_active);
  const solo = activeStaff.length <= 1;
  const weekStart = mondayOf(date);
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDaysToDateKey(weekStart, i)) : [date];
  const zone = zoneLabel(tz);

  const toItem = (
    startsAt: string,
    endsAt: string,
    rest: Omit<CalendarItem, "dayKey" | "start" | "end">
  ): CalendarItem => {
    const start = getLocalDateParts(Date.parse(startsAt), tz);
    const end = getLocalDateParts(Date.parse(endsAt), tz);
    return {
      ...rest,
      dayKey: start.dateKey,
      start: start.minuteOfDay,
      end: end.dateKey === start.dateKey ? end.minuteOfDay : 1440,
    };
  };

  const items = [
    ...bookings.filter(belongsOnCalendar).map((b) =>
      toItem(b.starts_at, b.ends_at, {
        key: b.id,
        staffId: b.staff_id,
        status: b.status,
        title: b.client_name_snapshot,
        detail: b.service_name_snapshot,
        open: () => onOpenBooking(b.id),
      })
    ),
    ...blocks.map((bl) =>
      toItem(bl.starts_at, bl.ends_at, {
        key: bl.id,
        staffId: bl.staff_id,
        status: "blocked",
        title: bl.title || "Blocked",
        detail: "Blocked time",
        open: () => onOpenBlock(bl),
      })
    ),
  ]
    .filter((item) => days.includes(item.dayKey) && (teamFilter === "all" || item.staffId === teamFilter))
    .sort((a, b) => a.start - b.start);

  const hoursFor = (dayKey: string) => businessHours.find((h) => h.day_of_week === dayOfWeekForDateKey(dayKey));
  const isClosed = (dayKey: string) =>
    closures.some((c) => c.closure_date === dayKey) || Boolean(hoursFor(dayKey)?.is_closed);

  const openMinutes = days.filter((d) => !isClosed(d)).map((d) => hoursFor(d)?.open_minute ?? 540);
  const closeMinutes = days.filter((d) => !isClosed(d)).map((d) => hoursFor(d)?.close_minute ?? 1080);
  const firstHour = Math.floor(Math.min(...(openMinutes.length ? openMinutes : [540]), ...items.map((i) => i.start)) / 60);
  const lastHour = Math.ceil(Math.max(...(closeMinutes.length ? closeMinutes : [1020]), ...items.map((i) => i.end)) / 60);
  const hours = Array.from({ length: Math.max(1, lastHour - firstHour) }, (_, i) => firstHour + i);

  const shownStaff = staff.filter(
    (s) => (teamFilter === "all" || s.id === teamFilter) && (s.is_active || items.some((i) => i.staffId === s.id))
  );
  const isNarrowDay = (dayKey: string) => isClosed(dayKey) && !items.some((i) => i.dayKey === dayKey);

  const columns =
    view === "day"
      ? shownStaff.map((s, index) => ({
          key: s.id,
          closed: isClosed(date),
          head: solo ? (
            <span className="ob-cal-solo">
              <OwnerAvatar name={s.name} src={s.avatar_url} index={index} />
              {s.name}
            </span>
          ) : (
            s.name
          ),
          items: items.filter((i) => i.staffId === s.id),
        }))
      : days.map((d) => ({ key: d, closed: isClosed(d), head: shortDay(d), items: items.filter((i) => i.dayKey === d) }));

  const axis = view === "week" ? "52px" : compact ? "44px" : "62px";
  const template =
    view === "week"
      ? `${axis} ${days.map((d) => (isNarrowDay(d) ? "64px" : "minmax(0, 1fr)")).join(" ")}`
      : `${axis} repeat(${Math.max(1, columns.length)}, minmax(0, 1fr))`;

  const step = view === "week" ? 7 : 1;
  const staffName = (id: string) => staff.find((s) => s.id === id)?.name ?? "";

  return (
    <section className="ob-cal" aria-label="Calendar">
      <div className="ob-cal-toolbar">
        <div className="ob-cal-nav">
          <button
            type="button"
            className="ob-btn-secondary ob-btn-square"
            aria-label={view === "week" ? "Previous week" : "Previous day"}
            onClick={() => onDate(addDaysToDateKey(date, -step))}
          >
            <ObIcon name="left" />
          </button>
          <button
            type="button"
            className="ob-btn-secondary ob-btn-square"
            aria-label={view === "week" ? "Next week" : "Next day"}
            onClick={() => onDate(addDaysToDateKey(date, step))}
          >
            <ObIcon name="right" />
          </button>
          <button
            type="button"
            className="ob-btn-secondary"
            onClick={() => onDate(getLocalDateParts(Date.now(), tz).dateKey)}
          >
            Today
          </button>
          <strong className="ob-cal-date" aria-live="polite">
            {view === "week" ? weekRangeLabel(days[0], days[6]) : longDate(date)}
          </strong>
        </div>
        <div className="ob-cal-views">
          {(["day", "week"] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`ob-btn-secondary${view === v ? " is-active" : ""}`}
              aria-pressed={view === v}
              onClick={() => onView(v)}
            >
              {v === "day" ? "Day" : "Week"}
            </button>
          ))}
          {!solo && (
            <OwnerMenuSelect
              value={teamFilter}
              options={[{ value: "all", label: "All team" }, ...activeStaff.map((s) => ({ value: s.id, label: s.name }))]}
              onChange={onTeamFilter}
              ariaLabel="Team member"
              alignEnd
            />
          )}
        </div>
      </div>

      <div className={`ob-cal-grid is-${view}`} style={{ gridTemplateColumns: template }}>
        <div className="ob-cal-head is-axis">{zone.short}</div>
        {columns.map((c) => (
          <div key={c.key} className={`ob-cal-head${c.closed ? " is-closed" : ""}`}>
            {c.head}
          </div>
        ))}
        <div className="ob-cal-axis">
          {hours.map((h) => (
            <span key={h} style={{ height: HOUR_PX }}>
              {minuteLabel(h * 60)}
            </span>
          ))}
        </div>
        {columns.map((c) => (
          <div
            key={c.key}
            className={`ob-cal-lane${c.closed ? " is-closed" : ""}`}
            style={{ height: hours.length * HOUR_PX }}
          >
            {c.closed && <span className="ob-cal-closed">Closed</span>}
            {withTracks(c.items).map(({ item, track, tracks }) => {
              const length = item.end - item.start;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`ob-cal-item is-${item.status}${length <= 20 ? " is-short" : ""}${
                    selectedId === item.key ? " is-selected" : ""
                  }`}
                  style={
                    {
                      top: ((item.start - firstHour * 60) / 60) * HOUR_PX + 1,
                      height: Math.max(14, (length / 60) * HOUR_PX - 1),
                      "--track": track,
                      "--tracks": tracks,
                    } as React.CSSProperties
                  }
                  title={`${minuteLabel(item.start)}–${minuteLabel(item.end)} ${item.title}, ${item.detail}, ${staffName(item.staffId)}`}
                  aria-label={`${item.title}, ${item.detail}, ${minuteLabel(item.start)} to ${minuteLabel(item.end)}, ${statusLabel(item.status)}`}
                  onClick={item.open}
                >
                  <time>
                    {minuteLabel(item.start)}–{minuteLabel(item.end)}
                  </time>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="ob-agenda-list">
        {days.map((d) => {
          const dayItems = items.filter((i) => i.dayKey === d);
          return (
            <div key={d}>
              <h3>
                {longDay(d)}
                {isClosed(d) && " · Closed"}
              </h3>
              {dayItems.map((item) => (
                <button key={item.key} type="button" className="ob-agenda-row" onClick={item.open}>
                  <time>
                    {minuteLabel(item.start)}–{minuteLabel(item.end)}
                  </time>
                  <span>
                    <strong>{item.title}</strong>
                    <small>{solo ? item.detail : `${staffName(item.staffId)} · ${item.detail}`}</small>
                  </span>
                  <StatusTag status={item.status} />
                </button>
              ))}
              {dayItems.length === 0 && !isClosed(d) && <p>No appointments</p>}
            </div>
          );
        })}
      </div>

      <div className="ob-cal-foot">
        {STATUS_KEY.map((s) => (
          <StatusTag key={s} status={s} />
        ))}
        <span>{zone.long}</span>
      </div>
    </section>
  );
}
