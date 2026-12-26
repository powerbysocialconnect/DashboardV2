"use client";

import React, { useState } from "react";
import type { BookingBusinessClosure, BookingBusinessHour, BookingRecord, BookingSettings } from "@/lib/bookings/types";
import { addDaysToDateKey } from "@/lib/bookings/timezone";
import { OwnerDatePicker, OwnerMenuSelect, type MenuOption } from "./OwnerControls";
import {
  countLabel,
  currencySymbol,
  durationLabel,
  ObIcon,
  OwnerPageHead,
  plainDate,
  quarterHourOptions,
  zoneLabel,
} from "./OwnerBookingParts";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TIMEZONES: MenuOption[] = [
  { value: "Europe/London", label: "Europe/London" },
  { value: "Europe/Dublin", label: "Europe/Dublin" },
  { value: "Europe/Warsaw", label: "Europe/Warsaw" },
  { value: "Europe/Paris", label: "Europe/Paris" },
  { value: "America/New_York", label: "America/New York" },
  { value: "America/Los_Angeles", label: "America/Los Angeles" },
  { value: "Australia/Sydney", label: "Australia/Sydney" },
];

/** Preset choices plus whatever is saved now, so a custom value is never lost. */
function presets(values: number[], current: number, label: (value: number) => string): MenuOption[] {
  return [...new Set([...values, current])]
    .sort((a, b) => a - b)
    .map((v) => ({ value: String(v), label: label(v) }));
}
const hoursLabel = (h: number) => (h === 0 ? "No notice needed" : countLabel(h, "hour"));
const noticeLabel = (m: number) => (m === 0 ? "No notice needed" : m < 60 ? `${m} minutes` : durationLabel(m));

export function OwnerRules({
  settings,
  onSettings,
  businessHours,
  onBusinessHours,
  closures,
  onClosures,
  affectedByClosure,
  site,
  today,
  onSubmit,
  onDiscard,
  onOpenBooking,
  onError,
  storeId,
  stripeConnected,
}: {
  storeId?: string;
  stripeConnected: boolean;
  settings: BookingSettings;
  onSettings: (settings: BookingSettings) => void;
  businessHours: BookingBusinessHour[];
  onBusinessHours: React.Dispatch<React.SetStateAction<BookingBusinessHour[]>>;
  closures: BookingBusinessClosure[];
  onClosures: React.Dispatch<React.SetStateAction<BookingBusinessClosure[]>>;
  affectedByClosure: Record<string, BookingRecord[]>;
  site: string;
  today: string;
  onSubmit: (e: React.FormEvent) => void;
  onDiscard: () => void;
  onOpenBooking: (id: string) => void;
  onError: (message: string | null) => void;
}) {
  const [view, setView] = useState<"rules" | "hours">("rules");
  const [closureForm, setClosureForm] = useState<{ original: string | null; date: string; reason: string } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const set = (patch: Partial<BookingSettings>) => onSettings({ ...settings, ...patch });
  const moveNoticeInvalid = settings.reschedule_cutoff_hours < settings.cancel_cutoff_hours;
  const symbol = currencySymbol(settings.currency);
  const policy = settings.policy_text || "";
  const saysNoDeposit = /\bno\s+deposit\b/i.test(policy);

  async function connectStripe() {
    setConnecting(true);
    onError(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/connect-stripe`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error("no link");
      window.location.assign(data.url);
    } catch {
      onError("Could not open Stripe. Please try again.");
      setConnecting(false);
    }
  }

  function submit(e: React.FormEvent) {
    if (closureForm) {
      e.preventDefault();
      onError("Add or cancel the open closed day first.");
      return;
    }
    onSubmit(e);
  }

  return (
    <form onSubmit={submit}>
      <OwnerPageHead
        title="Rules & opening hours"
        intro="Set when clients can book, change or cancel appointments."
        site={site}
      >
        <button
          type="button"
          className="ob-btn-secondary"
          onClick={() => {
            setClosureForm(null);
            onDiscard();
          }}
        >
          Discard
        </button>
        <button type="submit" className="ob-btn" disabled={moveNoticeInvalid}>
          {view === "rules" ? "Save rules" : "Save hours"}
        </button>
      </OwnerPageHead>

      <div className="ob-actions" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`ob-btn-secondary${view === "rules" ? " is-active" : ""}`}
          aria-pressed={view === "rules"}
          onClick={() => setView("rules")}
        >
          Booking rules
        </button>
        <button
          type="button"
          className={`ob-btn-secondary${view === "hours" ? " is-active" : ""}`}
          aria-pressed={view === "hours"}
          onClick={() => setView("hours")}
        >
          Opening hours
        </button>
      </div>

      {view === "rules" ? (
        <div className="ob-editor">
          <div className="ob-stack">
            <section className="ob-card">
              <h2>Booking window</h2>
              <p className="ob-section-lead" style={{ marginBottom: 14 }}>
                Choose how soon and how far ahead clients can book.
              </p>
              <div className="ob-form-grid is-three">
                <div className="ob-field">
                  <span>Minimum notice</span>
                  <OwnerMenuSelect
                    value={String(settings.min_notice_mins)}
                    options={presets([0, 30, 60, 120, 240, 720, 1440, 2880], settings.min_notice_mins, noticeLabel)}
                    onChange={(v) => set({ min_notice_mins: Number(v) })}
                    ariaLabel="Minimum notice"
                  />
                </div>
                <div className="ob-field">
                  <span>Book up to</span>
                  <OwnerMenuSelect
                    value={String(settings.max_advance_days)}
                    options={presets([7, 14, 30, 60, 90, 180, 365], settings.max_advance_days, (d) => countLabel(d, "day"))}
                    onChange={(v) => set({ max_advance_days: Number(v) })}
                    ariaLabel="Book up to"
                  />
                </div>
                <div className="ob-field">
                  <span>Time step</span>
                  <OwnerMenuSelect
                    value={String(settings.slot_step_mins)}
                    options={presets([5, 10, 15, 20, 30, 60], settings.slot_step_mins, (m) => `${m} minutes`)}
                    onChange={(v) => set({ slot_step_mins: Number(v) })}
                    ariaLabel="Time step"
                  />
                </div>
              </div>
            </section>

            <section className="ob-card ob-stack">
              <h2>Confirmation</h2>
              <label className="ob-check">
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={(e) => set({ enabled: e.target.checked })}
                />
                <span>Accept online bookings on your website</span>
              </label>
              <div className="ob-field">
                <span>New website bookings</span>
                <OwnerMenuSelect
                  value={settings.approval_mode}
                  options={[
                    { value: "instant", label: "Confirm instantly" },
                    { value: "manual", label: "Approve each request first" },
                  ]}
                  onChange={(v) => set({ approval_mode: v as BookingSettings["approval_mode"] })}
                  ariaLabel="New website bookings"
                />
                <small className="ob-section-lead">
                  {settings.approval_mode === "instant"
                    ? "Clients are booked in as soon as they finish."
                    : "Each booking waits for you to approve or decline it."}
                </small>
              </div>
            </section>

            <section className="ob-card">
              <h2>Move and cancel</h2>
              <p className="ob-section-lead" style={{ marginBottom: 14 }}>
                How much notice clients must give to change a booking online.
              </p>
              <div className="ob-form-grid">
                <div className="ob-field">
                  <span>Move notice</span>
                  <OwnerMenuSelect
                    value={String(settings.reschedule_cutoff_hours)}
                    options={presets([0, 2, 6, 12, 24, 48, 72], settings.reschedule_cutoff_hours, hoursLabel)}
                    onChange={(v) => set({ reschedule_cutoff_hours: Number(v) })}
                    ariaLabel="Move notice"
                  />
                  {moveNoticeInvalid && (
                    <span className="ob-field-error">
                      Move notice must be at least {countLabel(settings.cancel_cutoff_hours, "hour")}, the same as your free cancel notice.
                    </span>
                  )}
                </div>
                <div className="ob-field">
                  <span>Free cancel notice</span>
                  <OwnerMenuSelect
                    value={String(settings.cancel_cutoff_hours)}
                    options={presets([0, 2, 6, 12, 24, 48, 72], settings.cancel_cutoff_hours, hoursLabel)}
                    onChange={(v) => set({ cancel_cutoff_hours: Number(v) })}
                    ariaLabel="Free cancel notice"
                  />
                </div>
              </div>
            </section>

            <section className="ob-card ob-stack">
              <div>
                <h2>Client policy</h2>
                <p className="ob-section-lead">Clients see this before they book.</p>
              </div>
              <div className="ob-field">
                <textarea
                  className="ob-textarea"
                  aria-label="Client policy"
                  value={settings.policy_text}
                  onChange={(e) => set({ policy_text: e.target.value })}
                />
                {settings.deposit_type === "none" && /\bdeposit\b/i.test(policy) && !saysNoDeposit && (
                  <span className="ob-field-error">
                    This text mentions a deposit, but deposits are turned off. Update one of them so clients see the right terms.
                  </span>
                )}
                {settings.deposit_type !== "none" && saysNoDeposit && (
                  <span className="ob-field-error">
                    This text says &ldquo;no deposit&rdquo;, but a deposit is turned on. Update one of them so clients see the right terms.
                  </span>
                )}
              </div>
            </section>
          </div>

          <div className="ob-stack">
            <section className="ob-card ob-stack">
              <div>
                <h2>Deposit</h2>
                <p className="ob-section-lead">Take part of the price when clients book.</p>
              </div>
              <div className="ob-field">
                <span>Deposit type</span>
                <OwnerMenuSelect
                  value={settings.deposit_type}
                  options={[
                    { value: "none", label: "No deposit" },
                    { value: "fixed", label: "Fixed amount" },
                    { value: "percent", label: "Percentage of price" },
                    { value: "full", label: "Full payment" },
                  ]}
                  onChange={(v) =>
                    set({
                      deposit_type: v as BookingSettings["deposit_type"],
                      deposit_value: v === "fixed" ? 2000 : v === "percent" ? 25 : 0,
                    })
                  }
                  ariaLabel="Deposit type"
                />
              </div>
              {settings.deposit_type === "fixed" && (
                <label className="ob-field">
                  <span>Amount ({symbol})</span>
                  <input
                    className="ob-input"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={0.5}
                    max={10000}
                    aria-invalid={settings.deposit_value < 50}
                    value={Number((settings.deposit_value / 100).toFixed(2))}
                    onChange={(e) =>
                      set({ deposit_value: Math.max(0, Math.round(Number(e.target.value || "0") * 100)) })
                    }
                  />
                  {settings.deposit_value < 50 && (
                    <span className="ob-field-error">Enter {symbol}0.50 or more.</span>
                  )}
                </label>
              )}
              {settings.deposit_type === "percent" && (
                <label className="ob-field">
                  <span>Percentage (%)</span>
                  <input
                    className="ob-input"
                    type="number"
                    min={1}
                    max={100}
                    value={settings.deposit_value}
                    onChange={(e) => set({ deposit_value: Number(e.target.value) })}
                  />
                </label>
              )}
              {settings.deposit_type !== "none" && (
                <p className="ob-section-lead">
                  {settings.deposit_type === "full" ? "Nothing is left to pay in person." : "The balance is due in person."}
                </p>
              )}
              {settings.deposit_type !== "none" && !stripeConnected && (
                <>
                  <p className="ob-field-error">
                    Clients cannot pay yet. Save your rules, then connect the Stripe account that receives the money.
                  </p>
                  <button type="button" className="ob-btn-secondary ob-addon-button" disabled={connecting} onClick={connectStripe}>
                    {connecting ? "Opening Stripe…" : "Connect Stripe"}
                  </button>
                </>
              )}
            </section>

            <section className="ob-card ob-stack">
              <div>
                <h2>Time zone</h2>
                <p className="ob-section-lead">Appointment times follow this zone.</p>
              </div>
              <OwnerMenuSelect
                value={settings.timezone}
                options={
                  TIMEZONES.some((t) => t.value === settings.timezone)
                    ? TIMEZONES
                    : [{ value: settings.timezone, label: settings.timezone }, ...TIMEZONES]
                }
                onChange={(timezone) => set({ timezone })}
                ariaLabel="Time zone"
              />
            </section>

            <section className="ob-card">
              <h2>Reminders</h2>
              <p className="ob-section-lead">Reminder emails are not active yet, so clients are not promised one.</p>
            </section>
          </div>
        </div>
      ) : (
        <div className="ob-editor">
          <section className="ob-card">
            <h2>Regular opening hours</h2>
            <p className="ob-section-lead">
              {zoneLabel(settings.timezone).long} · {settings.timezone}
            </p>
            <div className="ob-hours-row is-wide is-head">
              <span>Day</span>
              <span>Open</span>
              <span>Close</span>
            </div>
            {DAY_ORDER.map((day) => {
              const row = businessHours.find((h) => h.day_of_week === day) ?? {
                day_of_week: day,
                is_closed: day === 0,
                open_minute: 540,
                close_minute: 1080,
              };
              const update = (patch: Partial<BookingBusinessHour>) =>
                onBusinessHours((prev) =>
                  prev.some((h) => h.day_of_week === day)
                    ? prev.map((h) => (h.day_of_week === day ? { ...h, ...patch } : h))
                    : [...prev, { ...row, ...patch }]
                );
              const open = row.open_minute ?? 540;
              const close = row.close_minute ?? 1080;
              return (
                <div key={day} className="ob-hours-row is-wide">
                  <strong>{DAY_NAMES[day]}</strong>
                  <OwnerMenuSelect
                    value={row.is_closed ? "closed" : String(open)}
                    options={[{ value: "closed", label: "Closed" }, ...quarterHourOptions(0, 1425, open)]}
                    onChange={(v) =>
                      v === "closed"
                        ? update({ is_closed: true, open_minute: null, close_minute: null })
                        : update({
                            is_closed: false,
                            open_minute: Number(v),
                            close_minute: close > Number(v) ? close : Math.min(1440, Number(v) + 60),
                          })
                    }
                    ariaLabel={`${DAY_NAMES[day]} opening time`}
                  />
                  {row.is_closed ? (
                    <span>—</span>
                  ) : (
                    <OwnerMenuSelect
                      value={String(close)}
                      options={quarterHourOptions(open + 15, 1440, close)}
                      onChange={(v) => update({ close_minute: Number(v) })}
                      ariaLabel={`${DAY_NAMES[day]} closing time`}
                    />
                  )}
                </div>
              );
            })}
          </section>

          <section className="ob-card">
            <h2>Closed days and holidays</h2>
            <p className="ob-section-lead">These dates replace your regular opening hours.</p>
            {closures.length === 0 && !closureForm && (
              <p className="ob-section-lead" style={{ marginTop: 12 }}>
                No closed days added.
              </p>
            )}
            {[...closures]
              .sort((a, b) => a.closure_date.localeCompare(b.closure_date))
              .filter((c) => c.closure_date !== closureForm?.original)
              .map((c) => {
                const affected = affectedByClosure[c.closure_date] ?? [];
                return (
                  <React.Fragment key={c.closure_date}>
                    <div className="ob-entry">
                      <span>
                        <strong>{plainDate(c.closure_date)}</strong>
                        <small>{c.reason || "Closed all day"}</small>
                      </span>
                      <span className="ob-entry-actions">
                        <button
                          type="button"
                          className="ob-btn-secondary ob-btn-small"
                          onClick={() =>
                            setClosureForm({ original: c.closure_date, date: c.closure_date, reason: c.reason ?? "" })
                          }
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="ob-btn-secondary ob-btn-small"
                          onClick={() => onClosures((prev) => prev.filter((x) => x.closure_date !== c.closure_date))}
                        >
                          Remove
                        </button>
                      </span>
                    </div>
                    {affected.length > 0 && (
                      <div className="ob-notice" style={{ margin: "8px 0" }}>
                        <strong>{countLabel(affected.length, "booking")} on this date</strong>
                        <p style={{ margin: "2px 0 8px" }}>They stay booked until you move or cancel them.</p>
                        <div className="ob-actions">
                          {affected.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              className="ob-btn-secondary ob-btn-small"
                              onClick={() => onOpenBooking(b.id)}
                            >
                              {b.client_name_snapshot}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            {closureForm ? (
              <div className="ob-inline-form">
                <div className="ob-field">
                  <span>Date</span>
                  <OwnerDatePicker
                    value={closureForm.date}
                    onChange={(date) => setClosureForm({ ...closureForm, date })}
                    ariaLabel="Closed date"
                  />
                </div>
                <label className="ob-field">
                  <span>Reason (optional)</span>
                  <input
                    className="ob-input"
                    value={closureForm.reason}
                    placeholder="Bank holiday"
                    onChange={(e) => setClosureForm({ ...closureForm, reason: e.target.value })}
                  />
                </label>
                <div className="ob-actions">
                  <button
                    type="button"
                    className="ob-btn"
                    onClick={() => {
                      onClosures((prev) => [
                        ...prev.filter(
                          (c) => c.closure_date !== closureForm.original && c.closure_date !== closureForm.date
                        ),
                        { closure_date: closureForm.date, reason: closureForm.reason.trim() },
                      ]);
                      setClosureForm(null);
                    }}
                  >
                    {closureForm.original ? "Update closed day" : "Add closed day"}
                  </button>
                  <button type="button" className="ob-btn-secondary" onClick={() => setClosureForm(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="ob-btn-secondary ob-entry-button"
                onClick={() => setClosureForm({ original: null, date: addDaysToDateKey(today, 1), reason: "" })}
              >
                <ObIcon name="plus" size={14} />
                Add closed day
              </button>
            )}
          </section>
        </div>
      )}
    </form>
  );
}
