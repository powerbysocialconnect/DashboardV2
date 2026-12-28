"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSheetHost } from "@/components/stalls/sheetHost";
import { buildDateTime as build, parseDateTime as parse, startingTime, type DateTimeParts as Parts } from "@/lib/stalls/dateTimeValue";

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function label(p: Parts): string {
  return `${p.d} ${SHORT_MONTHS[p.m]} ${p.y}, ${pad(p.h)}:${pad(p.min)}`;
}

/** Monday-first weeks for a month, as day numbers with leading and trailing blanks. */
function monthCells(y: number, m: number): Array<number | null> {
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells: Array<number | null> = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/**
 * Our own date and time field for the stall dashboard, in place of the browser's. The value is the
 * same local "YYYY-MM-DDTHH:mm" text a datetime-local field uses, or "" for none.
 */
export function StallDateTime({
  value: given,
  onChange: emit,
  labelledBy,
  dateOnly = false,
  optional = false,
  placeholder = "Choose a date and time",
  compact = false,
  defaultTime = "12:00",
}: {
  value: string;
  onChange: (value: string) => void;
  labelledBy: string;
  /** A day without a time: the value is "YYYY-MM-DD", like a date field. */
  dateOnly?: boolean;
  optional?: boolean;
  placeholder?: string;
  /** Owner dashboard: a chevron on the field, both month arrows on the right, and the picker has no Done button. */
  compact?: boolean;
  /** "HH:mm" used when a day is picked and no date was set before. A saved time is never changed. */
  defaultTime?: string;
}) {
  const host = useSheetHost();
  const value = dateOnly && given ? `${given}T00:00` : given;
  const onChange = (next: string) => emit(dateOnly ? next.slice(0, 10) : next);
  const parts = useMemo(() => parse(value), [value]);
  const [open, setOpen] = useState(false);
  const today = new Date();
  const [view, setView] = useState({ y: parts?.y ?? today.getFullYear(), m: parts?.m ?? today.getMonth() });
  const [hour, setHour] = useState(startingTime(value, defaultTime).hour);
  const [minute, setMinute] = useState(startingTime(value, defaultTime).minute);

  // Open on the chosen day's month, with its time in the boxes.
  useEffect(() => {
    if (!open) return;
    const p = parse(value);
    const now = new Date();
    setView({ y: p?.y ?? now.getFullYear(), m: p?.m ?? now.getMonth() });
    const start = startingTime(value, defaultTime);
    setHour(start.hour);
    setMinute(start.minute);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens
  }, [open]);

  const time = (): { h: number; min: number } => ({
    h: Math.min(23, Math.max(0, parseInt(hour, 10) || 0)),
    min: Math.min(59, Math.max(0, parseInt(minute, 10) || 0)),
  });

  function pick(day: number) {
    const t = time();
    onChange(build({ y: view.y, m: view.m, d: day, h: t.h, min: t.min }));
    if (dateOnly) setOpen(false);
  }

  function commitTime(nextHour: string, nextMinute: string) {
    if (!parts) return;
    const h = Math.min(23, Math.max(0, parseInt(nextHour, 10) || 0));
    const min = Math.min(59, Math.max(0, parseInt(nextMinute, 10) || 0));
    onChange(build({ ...parts, h, min }));
  }

  function step(delta: number) {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  }

  const cells = monthCells(view.y, view.m);
  const previous = (
    <button type="button" className="pc-sd-picker-nav" aria-label="Previous month" onClick={() => step(-1)}>
      {compact ? (
        <ArrowLeft size={16} strokeWidth={1.6} aria-hidden="true" />
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="m14.5 6-6 6 6 6" />
        </svg>
      )}
    </button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="pc-sd-select pc-sd-datetime" aria-labelledby={labelledBy} aria-haspopup="dialog">
          <span className={parts ? undefined : "is-empty"}>{parts ? (dateOnly ? `${parts.d} ${SHORT_MONTHS[parts.m]} ${parts.y}` : label(parts)) : placeholder}</span>
          {compact ? (
            <ChevronDown size={14} strokeWidth={1.6} aria-hidden="true" />
          ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="pc-sd-picker" container={host} align="start" collisionPadding={12}>
        <div className="pc-sd-picker-head">
          {compact ? null : previous}
          <strong aria-live="polite">
            {MONTHS[view.m]} {view.y}
          </strong>
          {compact ? previous : null}
          <button type="button" className="pc-sd-picker-nav" aria-label="Next month" onClick={() => step(1)}>
            {compact ? (
              <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="m9.5 6 6 6-6 6" />
              </svg>
            )}
          </button>
        </div>
        <div className="pc-sd-picker-grid" role="grid" aria-label={`${MONTHS[view.m]} ${view.y}`}>
          {WEEKDAYS.map((w) => (
            <span key={w} className="pc-sd-picker-dow" role="columnheader" aria-label={w}>
              {compact ? w[0] : w}
            </span>
          ))}
          {cells.map((day, i) =>
            day === null ? (
              <span key={`b${i}`} />
            ) : (
              <button
                key={day}
                type="button"
                role="gridcell"
                className="pc-sd-picker-day"
                aria-selected={Boolean(parts && parts.y === view.y && parts.m === view.m && parts.d === day)}
                data-today={today.getFullYear() === view.y && today.getMonth() === view.m && today.getDate() === day ? "true" : undefined}
                onClick={() => pick(day)}
              >
                {day}
              </button>
            )
          )}
        </div>
        {dateOnly ? null : (
        <div className="pc-sd-picker-time">
          <span id={`${labelledBy}-time`}>Time</span>
          <div className="pc-sd-picker-time-boxes" role="group" aria-labelledby={`${labelledBy}-time`}>
            <input
              inputMode="numeric"
              aria-label="Hour"
              maxLength={2}
              value={hour}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                setHour(v);
                commitTime(v, minute);
              }}
              onBlur={() => setHour(pad(time().h))}
            />
            <b aria-hidden="true">:</b>
            <input
              inputMode="numeric"
              aria-label="Minute"
              maxLength={2}
              value={minute}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                setMinute(v);
                commitTime(hour, v);
              }}
              onBlur={() => setMinute(pad(time().min))}
            />
          </div>
        </div>
        )}
        {(compact || dateOnly) && !(optional && value) ? null : (
        <div className="pc-sd-picker-foot">
          {optional && value ? (
            <button
              type="button"
              className="pc-sd-picker-link"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Clear
            </button>
          ) : (
            <span />
          )}
          {compact || dateOnly ? null : (
            <button type="button" className="pc-sd-btn is-primary pc-sd-picker-done" onClick={() => setOpen(false)}>
              Done
            </button>
          )}
        </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
