"use client";

import React, { useEffect, useState } from "react";
import "./visitor-bookings.css";
import type { AvailabilityResult, AvailabilitySlot } from "@/lib/bookings/availability";
import { formatMoneyMinor } from "@/lib/bookings/rules";
import { addDaysToDateKey, getLocalDateParts, pad2 } from "@/lib/bookings/timezone";

interface ManagePayload {
  website: { name: string; subdomain: string };
  booking: {
    id: string;
    reference: string;
    status: string;
    payment_status: string;
    starts_at: string;
    ends_at: string;
    timezone_snapshot: string;
    service_id: string | null;
    staff_id: string;
    service_name_snapshot: string;
    service_duration_mins_snapshot: number;
    staff_name_snapshot: string;
    client_name_snapshot: string;
    currency: string;
    total_price_minor: number;
    paid_amount_minor: number;
    refunded_amount_minor: number;
  };
  cancelPolicy: {
    canClientCancel: boolean;
    refundEligible: boolean;
    refundAmountMinor: number;
    reason: string;
  };
  reschedulePolicy: {
    canReschedule: boolean;
    reason: string;
  };
}

function formatLocalWhen(iso: string, tz: string): string {
  const p = getLocalDateParts(Date.parse(iso), tz);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day)).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${d} at ${pad2(p.hour)}:${pad2(p.minute)} (${tz})`;
}

export function ManageBookingView({ subdomain, token }: { subdomain: string; token: string }) {
  const [data, setData] = useState<ManagePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<"view" | "cancel" | "reschedule">("view");
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const [weekStart, setWeekStart] = useState("");
  const [availability, setAvailability] = useState<AvailabilityResult | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/public/bookings/${encodeURIComponent(subdomain)}/manage/${encodeURIComponent(token)}`,
        { cache: "no-store" }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not load your booking.");
      setData(body as ManagePayload);
      const today = getLocalDateParts(Date.now(), body.booking.timezone_snapshot).dateKey;
      setWeekStart(today);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load booking.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subdomain, token]);

  useEffect(() => {
    if (mode !== "reschedule" || !data?.booking.service_id || !weekStart) return;
    const toDate = addDaysToDateKey(weekStart, 6);
    const qs = new URLSearchParams({
      serviceId: data.booking.service_id,
      staffId: data.booking.staff_id,
      from: weekStart,
      to: toDate,
      excludeBookingId: data.booking.id,
    });
    fetch(`/api/public/bookings/${encodeURIComponent(subdomain)}/availability?${qs.toString()}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((res: AvailabilityResult) => {
        setAvailability(res);
        const firstFree = res.days?.find((d) => d.reason === "available");
        setSelectedDate(firstFree?.date ?? res.days?.[0]?.date ?? null);
        setSelectedSlot(null);
      })
      .catch(() => {});
  }, [mode, data, weekStart, subdomain]);

  async function handleConfirmCancel() {
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch(
        `/api/public/bookings/${encodeURIComponent(subdomain)}/manage/${encodeURIComponent(token)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not cancel booking.");
      setMode("view");
      setActionMessage(
        body.refundWarning
          ? body.refundWarning
          : body.refundedMinor > 0
            ? `Booking cancelled. A refund of ${formatMoneyMinor(body.refundedMinor, data?.booking.currency)} has been issued.`
            : "Your booking has been cancelled."
      );
      await refresh();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Cancellation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReschedule() {
    if (!selectedSlot) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch(
        `/api/public/bookings/${encodeURIComponent(subdomain)}/manage/${encodeURIComponent(token)}/reschedule`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ startsAtIso: selectedSlot.startsAtIso }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not move booking.");
      setMode("view");
      setActionMessage("Your appointment has been moved. An updated calendar file has been emailed to you.");
      await refresh();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Could not move booking.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="bk-page">
        <div className="bk-wrap" style={{ padding: "64px 0" }}>
          <p className="bk-eyebrow">Loading booking</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bk-page">
        <div className="bk-wrap" style={{ padding: "64px 0" }}>
          <div className="bk-error-box">{error || "Booking not found."}</div>
        </div>
      </div>
    );
  }

  const { booking, cancelPolicy, reschedulePolicy, website } = data;
  const icsUrl = `/api/public/bookings/${encodeURIComponent(subdomain)}/manage/${encodeURIComponent(token)}/ics`;

  return (
    <div className="bk-page">
      <header className="bk-masthead">
        <div className="bk-wrap bk-mast-inner">
          <div className="bk-identity">
            <a href={`/store/${subdomain}`} className="bk-wordmark">
              {website.name}
            </a>
            <span className="bk-studio">Manage booking</span>
          </div>
        </div>
      </header>

      <main className="bk-wrap" style={{ padding: "32px 0 64px", maxWidth: 760 }}>
        <p className="bk-eyebrow" style={{ marginBottom: 8 }}>
          Reference {booking.reference} · {booking.status.replace("_", " ")}
        </p>
        <h1 className="bk-h1" style={{ marginBottom: 24 }}>
          {booking.service_name_snapshot}
        </h1>

        {actionMessage && (
          <div className="bk-info-box" style={{ marginBottom: 20 }}>
            {actionMessage}
          </div>
        )}

        <div className="bk-summary" style={{ position: "static", marginBottom: 24 }}>
          <dl>
            <div>
              <dt>Client</dt>
              <dd>{booking.client_name_snapshot}</dd>
            </div>
            <div>
              <dt>With</dt>
              <dd>{booking.staff_name_snapshot}</dd>
            </div>
            <div>
              <dt>When</dt>
              <dd>{formatLocalWhen(booking.starts_at, booking.timezone_snapshot)}</dd>
            </div>
            <div>
              <dt>Total price</dt>
              <dd>{formatMoneyMinor(booking.total_price_minor, booking.currency)}</dd>
            </div>
            {booking.paid_amount_minor > 0 && (
              <div>
                <dt>Deposit paid</dt>
                <dd>
                  {formatMoneyMinor(booking.paid_amount_minor, booking.currency)}
                  {booking.refunded_amount_minor > 0 &&
                    ` (${formatMoneyMinor(booking.refunded_amount_minor, booking.currency)} refunded)`}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {mode === "view" && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {booking.status !== "cancelled" && booking.status !== "expired" && (
              <a href={icsUrl} className="bk-secondary-btn">
                Add to calendar (.ics)
              </a>
            )}
            {reschedulePolicy.canReschedule && (
              <button type="button" className="bk-continue" style={{ width: "auto" }} onClick={() => setMode("reschedule")}>
                <span>Move appointment</span>
              </button>
            )}
            {cancelPolicy.canClientCancel && (
              <button type="button" className="bk-secondary-btn" onClick={() => setMode("cancel")}>
                Cancel booking
              </button>
            )}
          </div>
        )}

        {mode === "cancel" && (
          <div className="bk-form">
            <h2 className="bk-h2">Cancel this booking?</h2>
            <div className="bk-info-box">
              <p style={{ margin: 0 }}>{cancelPolicy.reason}</p>
              {cancelPolicy.refundEligible && cancelPolicy.refundAmountMinor > 0 && (
                <p style={{ margin: "6px 0 0", fontWeight: 700 }}>
                  Refund amount: {formatMoneyMinor(cancelPolicy.refundAmountMinor, booking.currency)}
                </p>
              )}
            </div>
            <div className="bk-field">
              <label htmlFor="cancel-reason">Reason (optional)</label>
              <input
                id="cancel-reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Plans changed"
              />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="bk-continue" style={{ width: "auto" }} disabled={busy} onClick={handleConfirmCancel}>
                <span>{busy ? "Cancelling..." : "Confirm cancellation"}</span>
              </button>
              <button type="button" className="bk-secondary-btn" onClick={() => setMode("view")}>
                Keep booking
              </button>
            </div>
          </div>
        )}

        {mode === "reschedule" && (
          <div className="bk-form">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 className="bk-h2">Pick a new day and time</h2>
              <button type="button" className="bk-text-btn" onClick={() => setMode("view")}>
                Back
              </button>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="bk-secondary-btn" onClick={() => setWeekStart(addDaysToDateKey(weekStart, -7))}>
                Previous week
              </button>
              <button type="button" className="bk-secondary-btn" onClick={() => setWeekStart(addDaysToDateKey(weekStart, 7))}>
                Next week
              </button>
            </div>
            <div className="bk-dates">
              {(availability?.days ?? []).map((d) => (
                <button
                  key={d.date}
                  type="button"
                  disabled={d.reason !== "available"}
                  aria-pressed={selectedDate === d.date}
                  className={`bk-day ${d.reason === "available" ? "is-free" : d.reason === "full" ? "is-full" : "is-closed"}`}
                  onClick={() => {
                    setSelectedDate(d.date);
                    setSelectedSlot(null);
                  }}
                >
                  <span className="bk-weekday">{d.date.slice(5)}</span>
                  <span className="bk-num">{Number(d.date.split("-")[2])}</span>
                </button>
              ))}
            </div>
            {selectedDate && (
              <div className="bk-slots">
                {(availability?.slotsByDate[selectedDate] ?? []).map((slot) => (
                  <button
                    key={slot.startsAtIso}
                    type="button"
                    className="bk-slot"
                    aria-pressed={selectedSlot?.startsAtIso === slot.startsAtIso}
                    onClick={() => setSelectedSlot(slot)}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="bk-continue"
              style={{ width: "auto" }}
              disabled={!selectedSlot || busy}
              onClick={handleConfirmReschedule}
            >
              <span>{busy ? "Moving..." : "Confirm new time"}</span>
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
