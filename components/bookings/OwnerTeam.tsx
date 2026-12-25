"use client";

import React, { useState } from "react";
import { addDaysToDateKey } from "@/lib/bookings/timezone";
import { OwnerDatePicker, OwnerMenuSelect, OwnerPhotoUpload, OwnerRowMenu } from "./OwnerControls";
import {
  countLabel,
  minuteLabel,
  ObIcon,
  OwnerAvatar,
  OwnerPageHead,
  OwnerSearch,
  plainDate,
  quarterHourOptions,
  shortDate,
  zoneLabel,
} from "./OwnerBookingParts";
import type { ServiceWithMeta, StaffEditorDraft, StaffWithSchedule } from "./OwnerBookingsWorkspace";

type Shift = { start_minute: number; end_minute: number };
type Override = StaffEditorDraft["overrides"][number];

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_DAYS = DAY_NAMES.map((d) => d.slice(0, 3));

/** Shifts are stored back to back; owners think in one working day with breaks. */
function toWorkingDay(shifts: Shift[]): { start: number; end: number; breaks: Shift[] } | null {
  if (shifts.length === 0) return null;
  const sorted = [...shifts].sort((a, b) => a.start_minute - b.start_minute);
  const breaks: Shift[] = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start_minute > sorted[i - 1].end_minute) {
      breaks.push({ start_minute: sorted[i - 1].end_minute, end_minute: sorted[i].start_minute });
    }
  }
  return { start: sorted[0].start_minute, end: Math.max(...sorted.map((s) => s.end_minute)), breaks };
}

function toShifts(start: number, end: number, breaks: Shift[]): Shift[] {
  const shifts: Shift[] = [];
  let from = start;
  for (const b of [...breaks].sort((x, y) => x.start_minute - y.start_minute)) {
    if (b.start_minute <= from || b.end_minute >= end) continue;
    shifts.push({ start_minute: from, end_minute: b.start_minute });
    from = b.end_minute;
  }
  shifts.push({ start_minute: from, end_minute: end });
  return shifts;
}

function workingDays(member: StaffWithSchedule): string {
  const on = DAY_ORDER.map((d) => (member.hours ?? []).some((h) => h.day_of_week === d));
  const runs: string[] = [];
  for (let i = 0; i < 7; i++) {
    if (!on[i]) continue;
    let j = i;
    while (j < 6 && on[j + 1]) j++;
    const first = SHORT_DAYS[DAY_ORDER[i]];
    const last = SHORT_DAYS[DAY_ORDER[j]];
    runs.push(j === i ? first : j === i + 1 ? `${first}, ${last}` : `${first}–${last}`);
    i = j;
  }
  return runs.join(", ") || "No hours set";
}

export function OwnerTeamList({
  staff,
  site,
  onEdit,
  onSetActive,
}: {
  staff: StaffWithSchedule[];
  site: string;
  onEdit: (member: StaffWithSchedule | null) => void;
  onSetActive: (member: StaffWithSchedule, isActive: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const q = query.trim().toLowerCase();
  const shown = staff.filter(
    (m) =>
      (!q || m.name.toLowerCase().includes(q) || (m.role ?? "").toLowerCase().includes(q)) &&
      (status === "all" || m.is_active === (status === "active"))
  );
  const activeCount = staff.filter((m) => m.is_active).length;

  return (
    <>
      <OwnerPageHead title="Team" intro="People, services and availability." site={site}>
        <button type="button" className="ob-btn" onClick={() => onEdit(null)}>
          <ObIcon name="plus" />
          Add team member
        </button>
      </OwnerPageHead>
      {activeCount === 1 && (
        <div className="ob-notice">
          Working alone? Clients skip the team step while only one person is active.
        </div>
      )}
      <section className="ob-list">
        <div className="ob-list-toolbar">
          <OwnerSearch value={query} onChange={setQuery} label="Search team" />
          <div className="ob-list-filters">
            <OwnerMenuSelect
              value={status}
              options={[
                { value: "all", label: "All statuses" },
                { value: "active", label: "Active" },
                { value: "hidden", label: "Hidden" },
              ]}
              onChange={setStatus}
              ariaLabel="Status"
            />
          </div>
        </div>
        {shown.length === 0 ? (
          <div className="ob-empty">
            <strong>{staff.length === 0 ? "No team members yet" : "No matching team members"}</strong>
            <p>{staff.length === 0 ? "Add yourself first, then set your working hours." : "Try another search or filter."}</p>
          </div>
        ) : (
          <>
            <div className="ob-row is-head">
              <div>Team member</div>
              <div>Services</div>
              <div>Working days</div>
              <div>Status</div>
              <div>Action</div>
            </div>
            {shown.map((m) => (
              <div key={m.id} className="ob-row">
                <div className="ob-person">
                  <OwnerAvatar name={m.name} src={m.avatar_url} index={staff.indexOf(m)} />
                  <button type="button" className="ob-row-title" onClick={() => onEdit(m)}>
                    <strong>{m.name}</strong>
                    {m.role && <small>{m.role}</small>}
                  </button>
                </div>
                <div>
                  <span className="ob-caption">Services</span>
                  {countLabel(m.services?.length ?? 0, "service")}
                </div>
                <div>
                  <span className="ob-caption">Working days</span>
                  {workingDays(m)}
                </div>
                <div>
                  <span className="ob-caption">Status</span>
                  <span className={`ob-tag${m.is_active ? " is-green" : ""}`}>{m.is_active ? "Active" : "Hidden"}</span>
                </div>
                <OwnerRowMenu
                  label={`Actions for ${m.name}`}
                  items={[
                    { label: "Edit", onSelect: () => onEdit(m) },
                    { label: m.is_active ? "Hide" : "Show", onSelect: () => onSetActive(m, !m.is_active) },
                  ]}
                />
              </div>
            ))}
          </>
        )}
        {staff.length > 0 && (
          <div className="ob-list-foot">
            {shown.length === staff.length
              ? countLabel(staff.length, "team member")
              : `${shown.length} of ${countLabel(staff.length, "team member")}`}
          </div>
        )}
      </section>
    </>
  );
}

function describeOverride(ov: Override): string {
  const time =
    ov.kind === "day_off"
      ? "Day off"
      : `Extra hours, ${minuteLabel(ov.start_minute ?? 0)}–${minuteLabel(ov.end_minute ?? 0)}`;
  return ov.note ? `${time} · ${ov.note}` : time;
}

export function OwnerTeamEditor({
  draft,
  onDraft,
  services,
  tz,
  today,
  storeId,
  onSubmit,
  onDiscard,
  onError,
}: {
  draft: StaffEditorDraft;
  onDraft: (draft: StaffEditorDraft) => void;
  services: ServiceWithMeta[];
  tz: string;
  today: string;
  storeId?: string;
  onSubmit: (e: React.FormEvent) => void;
  onDiscard: () => void;
  onError: (message: string | null) => void;
}) {
  const [breakForm, setBreakForm] = useState<{ day: number; start: number; end: number; error?: string } | null>(null);
  const [overrideForm, setOverrideForm] = useState<
    { index: number | null; kind: Override["kind"]; date: string; start: number; end: number; note: string; error?: string } | null
  >(null);

  const set = (patch: Partial<StaffEditorDraft>) => onDraft({ ...draft, ...patch });
  const setShifts = (day: number, shifts: Shift[]) => set({ shiftsByDay: { ...draft.shiftsByDay, [day]: shifts } });
  const days = DAY_ORDER.map((day) => ({ day, work: toWorkingDay(draft.shiftsByDay[day] ?? []) }));
  const workDays = days.filter((d) => d.work);
  const breaks = days.flatMap(({ day, work }) => (work?.breaks ?? []).map((b, index) => ({ day, index, ...b })));

  function addBreak() {
    if (!breakForm) return;
    const work = toWorkingDay(draft.shiftsByDay[breakForm.day] ?? []);
    const fail = (error: string) => setBreakForm({ ...breakForm, error });
    if (!work) return fail("This person isn't working that day.");
    if (breakForm.end <= breakForm.start) return fail("The break must end after it starts.");
    if (breakForm.start <= work.start || breakForm.end >= work.end) {
      return fail(`Choose a break between ${minuteLabel(work.start)} and ${minuteLabel(work.end)}.`);
    }
    if (work.breaks.some((b) => breakForm.start <= b.end_minute && breakForm.end >= b.start_minute)) {
      return fail("This overlaps another break.");
    }
    setShifts(
      breakForm.day,
      toShifts(work.start, work.end, [...work.breaks, { start_minute: breakForm.start, end_minute: breakForm.end }])
    );
    setBreakForm(null);
  }

  function saveOverride() {
    if (!overrideForm) return;
    const { index, kind, date, start, end, note } = overrideForm;
    if (kind === "extra_hours" && end <= start) {
      setOverrideForm({ ...overrideForm, error: "The end time must be after the start time." });
      return;
    }
    const clash = draft.overrides.some(
      (o, i) => i !== index && o.override_date === date && (kind === "day_off" || o.kind === "day_off")
    );
    if (clash) {
      setOverrideForm({ ...overrideForm, error: "This date already has a day off or extra hours. Remove that first." });
      return;
    }
    const entry: Override = {
      ...(index === null ? {} : draft.overrides[index]),
      override_date: date,
      kind,
      start_minute: kind === "day_off" ? null : start,
      end_minute: kind === "day_off" ? null : end,
      note: note.trim(),
    };
    const next = index === null ? [...draft.overrides, entry] : draft.overrides.map((o, i) => (i === index ? entry : o));
    set({ overrides: next.sort((a, b) => a.override_date.localeCompare(b.override_date)) });
    setOverrideForm(null);
  }

  function submit(e: React.FormEvent) {
    if (breakForm || overrideForm) {
      e.preventDefault();
      onError(breakForm ? "Add or cancel the open break first." : "Add or cancel the open day first.");
      window.scrollTo({ top: 0 });
      return;
    }
    onSubmit(e);
  }

  return (
    <form onSubmit={submit}>
      <OwnerPageHead
        title={draft.id ? "Edit team member" : "Add team member"}
        intro="Control which appointments this person can take."
        back={{ label: "Team", onClick: onDiscard }}
      >
        <button type="button" className="ob-btn-secondary" onClick={onDiscard}>
          Discard
        </button>
        <button type="submit" className="ob-btn">
          Save team member
        </button>
      </OwnerPageHead>

      <div className="ob-editor">
        <div className="ob-stack">
          <section className="ob-card ob-stack">
            <h2>Profile</h2>
            <div className="ob-form-grid">
              <label className="ob-field">
                <span>Name</span>
                <input className="ob-input" required value={draft.name} onChange={(e) => set({ name: e.target.value })} />
              </label>
              <label className="ob-field">
                <span>Role</span>
                <input
                  className="ob-input"
                  value={draft.role}
                  placeholder="Senior stylist"
                  onChange={(e) => set({ role: e.target.value })}
                />
              </label>
              <label className="ob-field ob-full">
                <span>Short bio</span>
                <textarea className="ob-textarea" value={draft.bio} onChange={(e) => set({ bio: e.target.value })} />
              </label>
              <label className="ob-field ob-full">
                <span>Email (optional)</span>
                <input
                  className="ob-input"
                  type="email"
                  value={draft.email}
                  onChange={(e) => set({ email: e.target.value })}
                />
              </label>
              <div className="ob-field ob-full">
                <span>Profile photo</span>
                <OwnerPhotoUpload
                  value={draft.avatar_url}
                  onChange={(avatar_url) => set({ avatar_url })}
                  recommendedSize="600 × 600 px · 1:1"
                  safeZone="Keep the face inside the centre 80%. PNG, JPG or WEBP up to 5 MB."
                  alt={draft.name || "Team member photo"}
                  aspect="square"
                  storeId={storeId}
                />
              </div>
            </div>
          </section>

          <section className="ob-card">
            <h2>Weekly hours</h2>
            <p className="ob-section-lead">Times are in {zoneLabel(tz).long}.</p>
            <div className="ob-hours-row is-wide is-head">
              <span>Day</span>
              <span>Start</span>
              <span>End</span>
            </div>
            {days.map(({ day, work }) => (
              <div key={day} className="ob-hours-row is-wide">
                <strong>{DAY_NAMES[day]}</strong>
                <OwnerMenuSelect
                  value={work ? String(work.start) : "off"}
                  options={[{ value: "off", label: "Not working" }, ...quarterHourOptions(0, 1425, work?.start)]}
                  onChange={(v) => {
                    if (v === "off") return setShifts(day, []);
                    const start = Number(v);
                    const end = work && work.end > start ? work.end : work ? Math.min(1440, start + 60) : Math.max(1020, Math.min(1440, start + 60));
                    setShifts(day, toShifts(start, end, work?.breaks ?? []));
                  }}
                  ariaLabel={`${DAY_NAMES[day]} start`}
                />
                {work ? (
                  <OwnerMenuSelect
                    value={String(work.end)}
                    options={quarterHourOptions(work.start + 15, 1440, work.end)}
                    onChange={(v) => setShifts(day, toShifts(work.start, Number(v), work.breaks))}
                    ariaLabel={`${DAY_NAMES[day]} end`}
                  />
                ) : (
                  <span>—</span>
                )}
              </div>
            ))}
          </section>

          <section className="ob-card">
            <h2>Breaks</h2>
            <p className="ob-section-lead">Clients can&rsquo;t book during a break.</p>
            {breaks.map((b) => (
              <div key={`${b.day}-${b.start_minute}`} className="ob-entry">
                <span>
                  <strong>{DAY_NAMES[b.day]}</strong>
                  <small>
                    {minuteLabel(b.start_minute)}–{minuteLabel(b.end_minute)}
                  </small>
                </span>
                <button
                  type="button"
                  className="ob-btn-secondary ob-btn-small"
                  aria-label={`Remove ${DAY_NAMES[b.day]} break`}
                  onClick={() => {
                    const work = toWorkingDay(draft.shiftsByDay[b.day] ?? []);
                    if (work) setShifts(b.day, toShifts(work.start, work.end, work.breaks.filter((_, i) => i !== b.index)));
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
            {breakForm ? (
              <div className="ob-inline-form">
                <div className="ob-form-grid is-three">
                  <div className="ob-field">
                    <span>Day</span>
                    <OwnerMenuSelect
                      value={String(breakForm.day)}
                      options={workDays.map((d) => ({ value: String(d.day), label: DAY_NAMES[d.day] }))}
                      onChange={(v) => setBreakForm({ ...breakForm, day: Number(v), error: undefined })}
                      ariaLabel="Break day"
                    />
                  </div>
                  <div className="ob-field">
                    <span>From</span>
                    <OwnerMenuSelect
                      value={String(breakForm.start)}
                      options={quarterHourOptions(0, 1425, breakForm.start)}
                      onChange={(v) => setBreakForm({ ...breakForm, start: Number(v), error: undefined })}
                      ariaLabel="Break start"
                    />
                  </div>
                  <div className="ob-field">
                    <span>To</span>
                    <OwnerMenuSelect
                      value={String(breakForm.end)}
                      options={quarterHourOptions(15, 1440, breakForm.end)}
                      onChange={(v) => setBreakForm({ ...breakForm, end: Number(v), error: undefined })}
                      ariaLabel="Break end"
                    />
                  </div>
                </div>
                {breakForm.error && <span className="ob-field-error">{breakForm.error}</span>}
                <div className="ob-actions">
                  <button type="button" className="ob-btn" onClick={addBreak}>
                    Add break
                  </button>
                  <button type="button" className="ob-btn-secondary" onClick={() => setBreakForm(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="ob-btn-secondary ob-entry-button"
                disabled={workDays.length === 0}
                onClick={() => setBreakForm({ day: workDays[0].day, start: 780, end: 840 })}
              >
                <ObIcon name="plus" size={14} />
                Add a break
              </button>
            )}
          </section>

          <section className="ob-card">
            <h2>Days off and extra hours</h2>
            <p className="ob-section-lead">These dates replace the weekly hours above.</p>
            {draft.overrides.map((ov, index) =>
              overrideForm?.index === index ? null : (
                <div key={`${ov.override_date}-${index}`} className="ob-entry">
                  <span>
                    <strong>{plainDate(ov.override_date)}</strong>
                    <small>{describeOverride(ov)}</small>
                  </span>
                  <span className="ob-entry-actions">
                    <button
                      type="button"
                      className="ob-btn-secondary ob-btn-small"
                      onClick={() =>
                        setOverrideForm({
                          index,
                          kind: ov.kind,
                          date: ov.override_date,
                          start: ov.start_minute ?? 540,
                          end: ov.end_minute ?? 1020,
                          note: ov.note ?? "",
                        })
                      }
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="ob-btn-secondary ob-btn-small"
                      aria-label={`Remove ${shortDate(ov.override_date)}`}
                      onClick={() => {
                        set({ overrides: draft.overrides.filter((_, i) => i !== index) });
                        setOverrideForm(null);
                      }}
                    >
                      Remove
                    </button>
                  </span>
                </div>
              )
            )}
            {overrideForm ? (
              <div className="ob-inline-form">
                <strong>{overrideForm.kind === "day_off" ? "Day off" : "Extra hours"}</strong>
                <div className="ob-form-grid">
                  <div className="ob-field">
                    <span>Date</span>
                    <OwnerDatePicker
                      value={overrideForm.date}
                      onChange={(date) => setOverrideForm({ ...overrideForm, date, error: undefined })}
                      ariaLabel="Date"
                    />
                  </div>
                  <label className="ob-field">
                    <span>Reason (optional)</span>
                    <input
                      className="ob-input"
                      value={overrideForm.note}
                      placeholder={overrideForm.kind === "day_off" ? "Annual leave" : "Late opening"}
                      onChange={(e) => setOverrideForm({ ...overrideForm, note: e.target.value })}
                    />
                  </label>
                  {overrideForm.kind === "extra_hours" && (
                    <>
                      <div className="ob-field">
                        <span>From</span>
                        <OwnerMenuSelect
                          value={String(overrideForm.start)}
                          options={quarterHourOptions(0, 1425, overrideForm.start)}
                          onChange={(v) => setOverrideForm({ ...overrideForm, start: Number(v), error: undefined })}
                          ariaLabel="Extra hours start"
                        />
                      </div>
                      <div className="ob-field">
                        <span>To</span>
                        <OwnerMenuSelect
                          value={String(overrideForm.end)}
                          options={quarterHourOptions(15, 1440, overrideForm.end)}
                          onChange={(v) => setOverrideForm({ ...overrideForm, end: Number(v), error: undefined })}
                          ariaLabel="Extra hours end"
                        />
                      </div>
                    </>
                  )}
                </div>
                {overrideForm.error && <span className="ob-field-error">{overrideForm.error}</span>}
                <div className="ob-actions">
                  <button type="button" className="ob-btn" onClick={saveOverride}>
                    {overrideForm.index !== null ? "Update" : overrideForm.kind === "day_off" ? "Add day off" : "Add extra hours"}
                  </button>
                  <button type="button" className="ob-btn-secondary" onClick={() => setOverrideForm(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="ob-actions ob-entry-button">
                <button
                  type="button"
                  className="ob-btn-secondary"
                  onClick={() =>
                    setOverrideForm({ index: null, kind: "day_off", date: addDaysToDateKey(today, 1), start: 540, end: 1020, note: "" })
                  }
                >
                  <ObIcon name="plus" size={14} />
                  Add day off
                </button>
                <button
                  type="button"
                  className="ob-btn-secondary"
                  onClick={() =>
                    setOverrideForm({ index: null, kind: "extra_hours", date: addDaysToDateKey(today, 1), start: 1020, end: 1140, note: "" })
                  }
                >
                  <ObIcon name="plus" size={14} />
                  Add extra hours
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="ob-stack">
          <section className="ob-card ob-stack">
            <div>
              <h2>Availability</h2>
              <p className="ob-section-lead">Select services this person can deliver.</p>
            </div>
            <div className="ob-field">
              <span>Profile status</span>
              <OwnerMenuSelect
                value={draft.is_active ? "active" : "hidden"}
                options={[
                  { value: "active", label: "Active" },
                  { value: "hidden", label: "Hidden" },
                ]}
                onChange={(v) => set({ is_active: v === "active" })}
                ariaLabel="Profile status"
              />
            </div>
            <div>
              {services.length === 0 && <p className="ob-section-lead">Add a service first, then choose it here.</p>}
              {services.map((s) => (
                <label key={s.id} className="ob-check">
                  <input
                    type="checkbox"
                    checked={draft.service_ids.includes(s.id)}
                    onChange={(e) =>
                      set({
                        service_ids: e.target.checked
                          ? [...draft.service_ids, s.id]
                          : draft.service_ids.filter((x) => x !== s.id),
                      })
                    }
                  />
                  <span>
                    {s.name}
                    {!s.is_active && <small> (hidden)</small>}
                  </span>
                </label>
              ))}
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
