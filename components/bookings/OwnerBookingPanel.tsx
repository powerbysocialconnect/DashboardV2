"use client";

import React, { useState } from "react";
import type { BookingEventRecord, BookingRecord, BookingRefundRecord, BookingTimeBlock } from "@/lib/bookings/types";
import { formatMoneyMinor, shouldShowRefundOwedBanner } from "@/lib/bookings/rules";
import { getLocalDateParts, localDateMinuteToUtcMs } from "@/lib/bookings/timezone";
import { OwnerDatePicker, OwnerMenuSelect, type MenuOption } from "./OwnerControls";
import {
  dateTimeLabel,
  durationLabel,
  eventActor,
  eventTitle,
  minuteLabel,
  ObIcon,
  OwnerAvatar,
  OwnerSidePanel,
  quarterHourOptions,
  refundReason,
  shortDate,
  sourceLabel,
  StatusTag,
  timeRange,
} from "./OwnerBookingParts";

type ConfirmRequest = {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
};

const OPEN_STATUSES = ["pending_approval", "confirmed", "arrived"];

function depositLine(booking: BookingRecord): string {
  const money = (minor: number) => formatMoneyMinor(minor, booking.currency);
  if (booking.paid_amount_minor <= 0) {
    return booking.deposit_amount_minor > 0 ? `${money(booking.deposit_amount_minor)} not paid` : "None taken";
  }
  if (booking.refunded_amount_minor >= booking.paid_amount_minor) return `${money(booking.paid_amount_minor)} refunded`;
  if (booking.refunded_amount_minor > 0) {
    return `${money(booking.paid_amount_minor)} paid, ${money(booking.refunded_amount_minor)} refunded`;
  }
  return `${money(booking.paid_amount_minor)} paid`;
}

export function OwnerBookingPanel({
  booking,
  events,
  refunds,
  tz,
  staffOptions,
  solo,
  busy,
  error,
  notes,
  onNotes,
  onAction,
  onConfirm,
  onClose,
}: {
  booking: BookingRecord;
  events: BookingEventRecord[];
  refunds: BookingRefundRecord[];
  tz: string;
  staffOptions: MenuOption[];
  solo: boolean;
  busy: boolean;
  error: string | null;
  notes: string;
  onNotes: (value: string) => void;
  onAction: (payload: Record<string, unknown>) => Promise<boolean>;
  onConfirm: (request: ConfirmRequest) => void;
  onClose: () => void;
}) {
  const startMs = Date.parse(booking.starts_at);
  const start = getLocalDateParts(startMs, tz);
  const lengthMins = Math.round((Date.parse(booking.ends_at) - startMs) / 60_000);

  const [mode, setMode] = useState<"move" | "length" | null>(null);
  const [move, setMove] = useState({ date: start.dateKey, minute: start.minuteOfDay, staffId: booking.staff_id });
  const [newLength, setNewLength] = useState(lengthMins);

  const money = (minor: number) => formatMoneyMinor(minor, booking.currency);
  const unrefunded = Math.max(0, booking.paid_amount_minor - booking.refunded_amount_minor);
  const isOpen = OPEN_STATUSES.includes(booking.status);
  const refundOwed = shouldShowRefundOwedBanner({
    paidAmountMinor: booking.paid_amount_minor,
    refundedAmountMinor: booking.refunded_amount_minor,
    refunds,
    events,
  });

  function toggleMode(next: "move" | "length") {
    setMove({ date: start.dateKey, minute: start.minuteOfDay, staffId: booking.staff_id });
    setNewLength(lengthMins);
    setMode(mode === next ? null : next);
  }

  async function reschedule(staffId: string, fromMs: number, minutes: number) {
    const saved = await onAction({
      action: "reschedule",
      staff_id: staffId,
      starts_at: new Date(fromMs).toISOString(),
      ends_at: new Date(fromMs + minutes * 60_000).toISOString(),
    });
    if (saved) setMode(null);
  }

  const lengthOptions = [...new Set([...Array.from({ length: 32 }, (_, i) => (i + 1) * 15), lengthMins])]
    .sort((a, b) => a - b)
    .map((m) => ({ value: String(m), label: durationLabel(m) }));
  const movePeople = staffOptions.some((o) => o.value === booking.staff_id)
    ? staffOptions
    : [{ value: booking.staff_id, label: booking.staff_name_snapshot }, ...staffOptions];

  return (
    <OwnerSidePanel title={booking.client_name_snapshot} subtitle={`Booking ${booking.reference}`} onClose={onClose}>
      <StatusTag status={booking.status} />
      {error && (
        <div className="ob-error" role="alert">
          {error}
        </div>
      )}

      <dl className="ob-dl">
        <div>
          <dt>Service</dt>
          <dd>{booking.service_name_snapshot}</dd>
        </div>
        {!solo && (
          <div>
            <dt>With</dt>
            <dd>{booking.staff_name_snapshot}</dd>
          </div>
        )}
        <div>
          <dt>Day</dt>
          <dd>{shortDate(start.dateKey)}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{timeRange(booking.starts_at, booking.ends_at, tz)}</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{sourceLabel(booking.source)}</dd>
        </div>
        <div>
          <dt>Price</dt>
          <dd>{money(booking.total_price_minor)}</dd>
        </div>
        <div>
          <dt>Deposit</dt>
          <dd>{depositLine(booking)}</dd>
        </div>
      </dl>

      {refundOwed && (
        <div className="ob-error ob-refund-owed">
          <strong>Refund owed: {money(unrefunded)}</strong>
          <p>This appointment was cancelled, but the deposit refund has not been completed yet.</p>
          <button
            type="button"
            className="ob-btn"
            disabled={busy}
            onClick={() =>
              onConfirm({
                title: "Refund this deposit?",
                description: `This refunds ${money(unrefunded)} to ${booking.client_name_snapshot} through Stripe.`,
                confirmLabel: "Start refund",
                danger: true,
                onConfirm: async () => {
                  await onAction({
                    action: "manual_refund",
                    amount_minor: unrefunded,
                    reason: "Refund owed after cancellation",
                  });
                },
              })
            }
          >
            Start refund
          </button>
        </div>
      )}

      <div className="ob-panel-section is-first">
        <h3>Client</h3>
        <div className="ob-person">
          <OwnerAvatar name={booking.client_name_snapshot} />
          <span>
            <strong>{booking.client_name_snapshot}</strong>
            <small>
              {[booking.client_email_snapshot, booking.client_phone_snapshot].filter(Boolean).join(" · ") ||
                "No contact details"}
            </small>
          </span>
        </div>
        {booking.client_notes && <p className="ob-client-note">{booking.client_notes}</p>}
      </div>

      {(isOpen || ["held", "completed", "no_show"].includes(booking.status)) && (
        <div className="ob-panel-section">
          <h3>Actions</h3>
          <div className="ob-actions">
            {booking.status === "pending_approval" && (
              <>
                <button type="button" className="ob-btn" disabled={busy} onClick={() => onAction({ action: "approve" })}>
                  <ObIcon name="check" />
                  Approve
                </button>
                <button
                  type="button"
                  className="ob-btn-secondary ob-btn-danger"
                  disabled={busy}
                  onClick={() =>
                    onConfirm({
                      title: "Decline this booking request?",
                      description:
                        unrefunded > 0
                          ? `This cancels the request and refunds ${money(unrefunded)} to the client.`
                          : "This declines the request and emails the client.",
                      confirmLabel: "Decline request",
                      danger: true,
                      onConfirm: async () => {
                        await onAction({ action: "decline", reason: "Unable to accommodate" });
                      },
                    })
                  }
                >
                  {unrefunded > 0 ? "Decline & refund" : "Decline"}
                </button>
              </>
            )}
            {booking.status === "confirmed" && (
              <button type="button" className="ob-btn" disabled={busy} onClick={() => onAction({ action: "mark_arrived" })}>
                <ObIcon name="check" />
                Mark arrived
              </button>
            )}
            {(booking.status === "confirmed" || booking.status === "arrived") && (
              <>
                <button
                  type="button"
                  className={booking.status === "arrived" ? "ob-btn" : "ob-btn-secondary"}
                  disabled={busy}
                  onClick={() => onAction({ action: "mark_completed" })}
                >
                  {booking.status === "arrived" && <ObIcon name="check" />}
                  Mark done
                </button>
                <button
                  type="button"
                  className="ob-btn-secondary"
                  disabled={busy}
                  onClick={() => onAction({ action: "mark_no_show" })}
                >
                  No-show
                </button>
              </>
            )}
            {(booking.status === "completed" || booking.status === "no_show") && (
              <button type="button" className="ob-btn-secondary" disabled={busy} onClick={() => onAction({ action: "reopen" })}>
                Reopen appointment
              </button>
            )}
            {isOpen && (
              <>
                <button
                  type="button"
                  className={`ob-btn-secondary${mode === "move" ? " is-active" : ""}`}
                  aria-expanded={mode === "move"}
                  disabled={busy}
                  onClick={() => toggleMode("move")}
                >
                  Move
                </button>
                <button
                  type="button"
                  className={`ob-btn-secondary${mode === "length" ? " is-active" : ""}`}
                  aria-expanded={mode === "length"}
                  disabled={busy}
                  onClick={() => toggleMode("length")}
                >
                  Change length
                </button>
              </>
            )}
            {(isOpen || booking.status === "held") && (
              <button
                type="button"
                className="ob-btn-secondary ob-btn-danger"
                disabled={busy}
                onClick={() =>
                  onConfirm({
                    title: "Cancel this appointment?",
                    description:
                      unrefunded > 0
                        ? `This cancels the appointment and refunds the ${money(unrefunded)} deposit to the client.`
                        : "This cancels the appointment and emails the client.",
                    confirmLabel: "Cancel appointment",
                    danger: true,
                    onConfirm: async () => {
                      await onAction({ action: "cancel", refund_deposit: true, reason: "Cancelled by website owner" });
                    },
                  })
                }
              >
                Cancel
              </button>
            )}
          </div>

          {mode === "move" && (
            <div className="ob-inline-form">
              <strong>Move appointment</strong>
              <div className="ob-form-grid">
                <div className="ob-field">
                  <span>Day</span>
                  <OwnerDatePicker value={move.date} onChange={(date) => setMove({ ...move, date })} ariaLabel="New appointment date" />
                </div>
                <div className="ob-field">
                  <span>Start time</span>
                  <OwnerMenuSelect
                    value={String(move.minute)}
                    options={quarterHourOptions(0, 1425, start.minuteOfDay)}
                    onChange={(v) => setMove({ ...move, minute: Number(v) })}
                    ariaLabel="New start time"
                  />
                </div>
                {!solo && (
                  <div className="ob-field ob-full">
                    <span>With</span>
                    <OwnerMenuSelect
                      value={move.staffId}
                      options={movePeople}
                      onChange={(staffId) => setMove({ ...move, staffId })}
                      ariaLabel="New team member"
                    />
                  </div>
                )}
              </div>
              <div className="ob-actions">
                <button
                  type="button"
                  className="ob-btn"
                  disabled={busy}
                  onClick={() => reschedule(move.staffId, localDateMinuteToUtcMs(move.date, move.minute, tz).utcMs, lengthMins)}
                >
                  Save new time
                </button>
                <button type="button" className="ob-btn-secondary" onClick={() => setMode(null)}>
                  Keep current time
                </button>
              </div>
            </div>
          )}

          {mode === "length" && (
            <div className="ob-inline-form">
              <strong>Change length</strong>
              <div className="ob-field">
                <span>Appointment length</span>
                <OwnerMenuSelect
                  value={String(newLength)}
                  options={lengthOptions}
                  onChange={(v) => setNewLength(Number(v))}
                  ariaLabel="Appointment length"
                />
              </div>
              <p className="ob-section-lead">
                New end time: {minuteLabel(getLocalDateParts(startMs + newLength * 60_000, tz).minuteOfDay)}
              </p>
              <div className="ob-actions">
                <button
                  type="button"
                  className="ob-btn"
                  disabled={busy || newLength === lengthMins}
                  onClick={() => reschedule(booking.staff_id, startMs, newLength)}
                >
                  Save length
                </button>
                <button type="button" className="ob-btn-secondary" onClick={() => setMode(null)}>
                  Keep current length
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {refunds.length > 0 && (
        <div className="ob-panel-section">
          <h3>Refunds</h3>
          {refunds.map((r) => (
            <div key={r.id} className="ob-entry">
              <span>
                <strong>
                  {money(r.amount_minor)}{" "}
                  {r.status === "pending" ? "refund initiated" : r.status === "succeeded" ? "refunded" : "refund failed"}
                </strong>
                <small>
                  {refundReason(r.kind)} · {dateTimeLabel(r.created_at, tz)}
                </small>
              </span>
              {r.status === "failed" && r.retryable && (
                <button
                  type="button"
                  className="ob-btn-secondary ob-btn-small"
                  disabled={busy}
                  onClick={() => onAction({ action: "retry_refund", refund_id: r.id })}
                >
                  Retry refund
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="ob-panel-section">
        <h3>Private notes</h3>
        <label className="ob-field">
          <span>Visible to your team</span>
          <textarea className="ob-textarea" rows={3} value={notes} onChange={(e) => onNotes(e.target.value)} />
        </label>
        <button
          type="button"
          className="ob-btn-secondary"
          disabled={busy}
          onClick={() => onAction({ action: "update_notes", private_notes: notes })}
        >
          Save note
        </button>
      </div>

      <div className="ob-panel-section">
        <h3>History</h3>
        {events.map((ev) => (
          <div key={ev.id} className="ob-entry">
            <span>
              <strong>{eventTitle(ev)}</strong>
              <small>
                {eventActor(ev)} · {dateTimeLabel(ev.created_at, tz)}
              </small>
            </span>
          </div>
        ))}
      </div>
    </OwnerSidePanel>
  );
}

export type NewBookingForm = {
  service_id: string;
  staff_id: string;
  date: string;
  start_minute: string;
  source: "phone" | "walk_in";
  client_name: string;
  client_email: string;
  client_phone: string;
  private_notes: string;
};

export function OwnerAddBookingPanel({
  form,
  onForm,
  serviceOptions,
  staffOptions,
  solo,
  error,
  onSubmit,
  onClose,
}: {
  form: NewBookingForm;
  onForm: (form: NewBookingForm) => void;
  serviceOptions: MenuOption[];
  staffOptions: MenuOption[];
  solo: boolean;
  error: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  return (
    <OwnerSidePanel title="Add booking" subtitle="For phone calls and walk-ins" onClose={onClose}>
      <form onSubmit={onSubmit}>
        {error && (
          <div className="ob-error" role="alert">
            {error}
          </div>
        )}
        <div className="ob-form-grid">
          <div className="ob-field ob-full">
            <span>Service</span>
            <OwnerMenuSelect
              value={form.service_id}
              options={serviceOptions}
              onChange={(service_id) => onForm({ ...form, service_id })}
              ariaLabel="Service"
            />
          </div>
          <div className={`ob-field${solo ? " ob-full" : ""}`}>
            <span>Source</span>
            <OwnerMenuSelect
              value={form.source}
              options={[
                { value: "phone", label: "Phone" },
                { value: "walk_in", label: "Walk-in" },
              ]}
              onChange={(v) => onForm({ ...form, source: v as NewBookingForm["source"] })}
              ariaLabel="Booking source"
            />
          </div>
          {!solo && (
            <div className="ob-field">
              <span>With</span>
              <OwnerMenuSelect
                value={form.staff_id}
                options={staffOptions}
                onChange={(staff_id) => onForm({ ...form, staff_id })}
                ariaLabel="Team member"
              />
            </div>
          )}
          <div className="ob-field">
            <span>Day</span>
            <OwnerDatePicker value={form.date} onChange={(date) => onForm({ ...form, date })} ariaLabel="Appointment date" />
          </div>
          <div className="ob-field">
            <span>Start time</span>
            <OwnerMenuSelect
              value={form.start_minute}
              options={quarterHourOptions(0, 1425)}
              onChange={(start_minute) => onForm({ ...form, start_minute })}
              ariaLabel="Start time"
            />
          </div>
        </div>
        <div className="ob-panel-section">
          <h3>Client</h3>
          <div className="ob-form-grid">
            <label className="ob-field ob-full">
              <span>Name</span>
              <input
                className="ob-input"
                required
                value={form.client_name}
                onChange={(e) => onForm({ ...form, client_name: e.target.value })}
              />
            </label>
            <label className="ob-field">
              <span>Email (optional)</span>
              <input
                className="ob-input"
                type="email"
                value={form.client_email}
                onChange={(e) => onForm({ ...form, client_email: e.target.value })}
              />
            </label>
            <label className="ob-field">
              <span>Phone (optional)</span>
              <input
                className="ob-input"
                type="tel"
                value={form.client_phone}
                onChange={(e) => onForm({ ...form, client_phone: e.target.value })}
              />
            </label>
            <label className="ob-field ob-full">
              <span>Private note (optional)</span>
              <textarea
                className="ob-textarea"
                rows={2}
                value={form.private_notes}
                onChange={(e) => onForm({ ...form, private_notes: e.target.value })}
              />
            </label>
          </div>
        </div>
        <div className="ob-actions ob-panel-foot">
          <button type="button" className="ob-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ob-btn">
            Add booking
          </button>
        </div>
      </form>
    </OwnerSidePanel>
  );
}

export type NewBlockForm = { staff_id: string; date: string; start_minute: string; end_minute: string; title: string };

export function OwnerBlockPanel({
  form,
  onForm,
  staffOptions,
  solo,
  error,
  onSubmit,
  onClose,
}: {
  form: NewBlockForm;
  onForm: (form: NewBlockForm) => void;
  staffOptions: MenuOption[];
  solo: boolean;
  error: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  return (
    <OwnerSidePanel title="Block time" subtitle={shortDate(form.date)} onClose={onClose}>
      <form onSubmit={onSubmit}>
        {error && (
          <div className="ob-error" role="alert">
            {error}
          </div>
        )}
        <div className="ob-form-grid">
          {!solo && (
            <div className="ob-field">
              <span>Team member</span>
              <OwnerMenuSelect
                value={form.staff_id}
                options={staffOptions}
                onChange={(staff_id) => onForm({ ...form, staff_id })}
                ariaLabel="Team member"
              />
            </div>
          )}
          <div className={`ob-field${solo ? " ob-full" : ""}`}>
            <span>Day</span>
            <OwnerDatePicker value={form.date} onChange={(date) => onForm({ ...form, date })} ariaLabel="Block date" />
          </div>
          <div className="ob-field">
            <span>From</span>
            <OwnerMenuSelect
              value={form.start_minute}
              options={quarterHourOptions(0, 1425)}
              onChange={(start_minute) => onForm({ ...form, start_minute })}
              ariaLabel="Block start time"
            />
          </div>
          <div className="ob-field">
            <span>To</span>
            <OwnerMenuSelect
              value={form.end_minute}
              options={quarterHourOptions(15, 1440)}
              onChange={(end_minute) => onForm({ ...form, end_minute })}
              ariaLabel="Block end time"
            />
          </div>
          <label className="ob-field ob-full">
            <span>Reason (optional)</span>
            <input
              className="ob-input"
              value={form.title}
              placeholder="Lunch, training or personal time"
              onChange={(e) => onForm({ ...form, title: e.target.value })}
            />
          </label>
        </div>
        <div className="ob-panel-section">
          <h3>Availability</h3>
          <p className="ob-section-lead">Clients can&apos;t book during this block.</p>
        </div>
        <div className="ob-actions ob-panel-foot">
          <button type="button" className="ob-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ob-btn">
            Block time
          </button>
        </div>
      </form>
    </OwnerSidePanel>
  );
}

export function OwnerBlockDetailsPanel({
  block,
  staffName,
  tz,
  error,
  onRemove,
  onClose,
}: {
  block: BookingTimeBlock;
  staffName: string;
  tz: string;
  error: string | null;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <OwnerSidePanel title={block.title || "Blocked time"} subtitle="Blocked time" onClose={onClose}>
      <StatusTag status="blocked" />
      {error && (
        <div className="ob-error" role="alert">
          {error}
        </div>
      )}
      <dl className="ob-dl">
        <div>
          <dt>Team member</dt>
          <dd>{staffName}</dd>
        </div>
        <div>
          <dt>Day</dt>
          <dd>{shortDate(getLocalDateParts(Date.parse(block.starts_at), tz).dateKey)}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{timeRange(block.starts_at, block.ends_at, tz)}</dd>
        </div>
      </dl>
      <div className="ob-actions ob-panel-foot">
        <button type="button" className="ob-btn-secondary ob-btn-danger" onClick={onRemove}>
          Remove blocked time
        </button>
      </div>
    </OwnerSidePanel>
  );
}
