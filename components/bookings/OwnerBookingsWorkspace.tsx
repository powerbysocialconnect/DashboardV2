"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./owner-bookings.css";
import type {
  BookingBusinessClosure,
  BookingBusinessHour,
  BookingEventRecord,
  BookingRecord,
  BookingRefundRecord,
  BookingService,
  BookingServiceCategory,
  BookingSettings,
  BookingStaff,
  BookingTimeBlock,
} from "@/lib/bookings/types";
import { formatMoneyMinor } from "@/lib/bookings/rules";
import { addDaysToDateKey, getLocalDateParts, pad2 } from "@/lib/bookings/timezone";

type TabKey = "calendar" | "services" | "team" | "clients" | "rules";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TIME_OPTIONS = Array.from({ length: 49 }, (_, i) => {
  const mins = i * 30;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return { value: mins, label: `${pad2(h)}:${pad2(m)}` };
});

function formatTimeRange(startIso: string, endIso: string, tz: string): string {
  const s = getLocalDateParts(Date.parse(startIso), tz);
  const e = getLocalDateParts(Date.parse(endIso), tz);
  return `${pad2(s.hour)}:${pad2(s.minute)} – ${pad2(e.hour)}:${pad2(e.minute)}`;
}

function formatDateHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function OwnerBookingsWorkspace() {
  const [tab, setTab] = useState<TabKey>("calendar");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [storeInfo, setStoreInfo] = useState<{ id: string; name: string; subdomain: string; stripeConnected: boolean } | null>(null);
  const [settings, setSettings] = useState<BookingSettings | null>(null);
  const [businessHours, setBusinessHours] = useState<BookingBusinessHour[]>([]);
  const [closures, setClosures] = useState<BookingBusinessClosure[]>([]);
  const [categories, setCategories] = useState<BookingServiceCategory[]>([]);
  const [services, setServices] = useState<BookingService[]>([]);
  const [staff, setStaff] = useState<Array<BookingStaff & { services?: any[]; hours?: any[]; overrides?: any[] }>>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [blocks, setBlocks] = useState<BookingTimeBlock[]>([]);
  const [clients, setClients] = useState<Array<any>>([]);
  const [clientQuery, setClientQuery] = useState("");

  // Calendar state
  const [calView, setCalView] = useState<"day" | "week">("day");
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<BookingEventRecord[]>([]);
  const [selectedRefunds, setSelectedRefunds] = useState<BookingRefundRecord[]>([]);
  const [drawerNotes, setDrawerNotes] = useState("");
  const [drawerBusy, setDrawerBusy] = useState(false);

  // Quick modals
  const [showAddBooking, setShowAddBooking] = useState(false);
  const [newBookingForm, setNewBookingForm] = useState({
    service_id: "",
    staff_id: "",
    date: "",
    start_time: "10:00",
    source: "phone" as "phone" | "walk_in",
    client_name: "",
    client_email: "",
    client_phone: "",
    private_notes: "",
  });
  const [showAddBlock, setShowAddBlock] = useState(false);
  const [newBlockForm, setNewBlockForm] = useState({
    staff_id: "",
    date: "",
    start_time: "12:00",
    end_time: "13:00",
    title: "Lunch break",
  });

  // Service form
  const [newService, setNewService] = useState({
    name: "",
    description: "",
    duration_mins: 60,
    price_type: "fixed" as "fixed" | "from" | "free",
    price_pounds: "45",
    buffer_after_mins: 10,
  });

  // Staff form
  const [newStaff, setNewStaff] = useState({
    name: "",
    role: "",
    bio: "",
    email: "",
  });

  // Closure form
  const [newClosure, setNewClosure] = useState({ closure_date: "", reason: "" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [setRes, svcRes, staffRes, clientRes] = await Promise.all([
        fetch("/api/dashboard/bookings/settings", { cache: "no-store" }),
        fetch("/api/dashboard/bookings/services", { cache: "no-store" }),
        fetch("/api/dashboard/bookings/staff", { cache: "no-store" }),
        fetch("/api/dashboard/bookings/clients", { cache: "no-store" }),
      ]);

      const setBody = await setRes.json().catch(() => ({}));
      if (!setRes.ok) {
        throw new Error(setBody.error || "Bookings are not available on this website plan.");
      }

      setStoreInfo(setBody.store);
      setSettings(setBody.settings);
      setBusinessHours(setBody.business_hours ?? []);
      setClosures(setBody.closures ?? []);

      const svcBody = await svcRes.json().catch(() => ({}));
      setCategories(svcBody.categories ?? []);
      setServices(svcBody.services ?? []);

      const staffBody = await staffRes.json().catch(() => ({}));
      setStaff(staffBody.staff ?? []);

      const clientBody = await clientRes.json().catch(() => ({}));
      setClients(clientBody.clients ?? []);

      const tz = setBody.settings?.timezone || "Europe/London";
      const todayKey = getLocalDateParts(Date.now(), tz).dateKey;
      setSelectedDate((prev) => prev || todayKey);
      setNewBookingForm((f) => ({
        ...f,
        date: f.date || todayKey,
        service_id: f.service_id || svcBody.services?.[0]?.id || "",
        staff_id: f.staff_id || staffBody.staff?.[0]?.id || "",
      }));
      setNewBlockForm((f) => ({
        ...f,
        date: f.date || todayKey,
        staff_id: f.staff_id || staffBody.staff?.[0]?.id || "",
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCalendarRange = useCallback(async () => {
    if (!selectedDate) return;
    const endKey = calView === "week" ? addDaysToDateKey(selectedDate, 6) : selectedDate;
    const fromIso = new Date(Date.parse(`${selectedDate}T00:00:00Z`) - 24 * 3600_000).toISOString();
    const toIso = new Date(Date.parse(`${endKey}T23:59:59Z`) + 24 * 3600_000).toISOString();
    const [bRes, blkRes] = await Promise.all([
      fetch(`/api/dashboard/bookings?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`, { cache: "no-store" }),
      fetch(`/api/dashboard/bookings/blocks?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`, { cache: "no-store" }),
    ]);
    if (bRes.ok) {
      const bBody = await bRes.json();
      setBookings(bBody.bookings ?? []);
    }
    if (blkRes.ok) {
      const blkBody = await blkRes.json();
      setBlocks(blkBody.blocks ?? []);
    }
  }, [selectedDate, calView]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!loading && !error) loadCalendarRange();
  }, [loading, error, loadCalendarRange]);

  async function openBookingDrawer(booking: BookingRecord) {
    setSelectedBooking(booking);
    setDrawerNotes(booking.private_notes ?? "");
    const res = await fetch(`/api/dashboard/bookings/${booking.id}`, { cache: "no-store" });
    if (res.ok) {
      const body = await res.json();
      setSelectedBooking(body.booking);
      setSelectedEvents(body.events ?? []);
      setSelectedRefunds(body.refunds ?? []);
      setDrawerNotes(body.booking.private_notes ?? "");
    }
  }

  async function runBookingAction(payload: Record<string, unknown>) {
    if (!selectedBooking) return;
    setDrawerBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard/bookings/${selectedBooking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Action failed.");
      await loadCalendarRange();
      await openBookingDrawer(body.booking ?? selectedBooking);
      setNotice("Booking updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setDrawerBusy(false);
    }
  }

  async function handleAddManualBooking(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const startsAtIso = new Date(`${newBookingForm.date}T${newBookingForm.start_time}:00Z`).toISOString();
    const res = await fetch("/api/dashboard/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: newBookingForm.service_id,
        staff_id: newBookingForm.staff_id,
        starts_at: startsAtIso,
        source: newBookingForm.source,
        client_name: newBookingForm.client_name,
        client_email: newBookingForm.client_email || null,
        client_phone: newBookingForm.client_phone,
        private_notes: newBookingForm.private_notes,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not add booking.");
      return;
    }
    setShowAddBooking(false);
    setNewBookingForm((f) => ({ ...f, client_name: "", client_email: "", client_phone: "", private_notes: "" }));
    setNotice("Appointment added to calendar.");
    await loadCalendarRange();
    await loadAll();
  }

  async function handleAddBlock(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/dashboard/bookings/blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staff_id: newBlockForm.staff_id,
        starts_at: new Date(`${newBlockForm.date}T${newBlockForm.start_time}:00Z`).toISOString(),
        ends_at: new Date(`${newBlockForm.date}T${newBlockForm.end_time}:00Z`).toISOString(),
        title: newBlockForm.title,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not block time.");
      return;
    }
    setShowAddBlock(false);
    setNotice("Time blocked.");
    await loadCalendarRange();
  }

  async function handleCreateService(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const priceMinor = newService.price_type === "free" ? 0 : Math.round(Number(newService.price_pounds || "0") * 100);
    const res = await fetch("/api/dashboard/bookings/services", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newService.name,
        description: newService.description,
        duration_mins: Number(newService.duration_mins),
        price_type: newService.price_type,
        price_minor: priceMinor,
        buffer_after_mins: Number(newService.buffer_after_mins),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not create service.");
      return;
    }
    setNewService({ name: "", description: "", duration_mins: 60, price_type: "fixed", price_pounds: "45", buffer_after_mins: 10 });
    setNotice("Service added.");
    await loadAll();
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const defaultHours = [1, 2, 3, 4, 5, 6].map((day_of_week) => ({
      day_of_week,
      start_minute: 540,
      end_minute: 1020,
    }));
    const res = await fetch("/api/dashboard/bookings/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newStaff.name,
        role: newStaff.role,
        bio: newStaff.bio,
        email: newStaff.email || null,
        services: services.map((s) => ({ service_id: s.id })),
        hours: defaultHours,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not add team member.");
      return;
    }
    setNewStaff({ name: "", role: "", bio: "", email: "" });
    setNotice("Team member added with default working hours.");
    await loadAll();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setError(null);
    setNotice(null);
    const res = await fetch("/api/dashboard/bookings/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...settings,
        business_hours: businessHours,
        closures,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not save rules and hours.");
      return;
    }
    setSettings(body.settings);
    setBusinessHours(body.business_hours ?? businessHours);
    setClosures(body.closures ?? closures);
    setNotice("Rules and opening hours saved.");
  }

  const activeStaff = useMemo(() => staff.filter((s) => s.is_active), [staff]);
  const tz = settings?.timezone || "Europe/London";
  const currency = settings?.currency || "GBP";

  const visibleDays = useMemo(
    () => (calView === "week" ? Array.from({ length: 7 }, (_, i) => addDaysToDateKey(selectedDate, i)) : [selectedDate]),
    [calView, selectedDate]
  );

  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q)
    );
  }, [clients, clientQuery]);

  if (loading) {
    return (
      <div className="ob-root" style={{ padding: 24 }}>
        <p style={{ color: "var(--ob-muted)" }}>Loading bookings...</p>
      </div>
    );
  }

  if (error && !settings) {
    return (
      <div className="ob-root" style={{ padding: 24 }}>
        <div className="ob-error">{error}</div>
      </div>
    );
  }

  return (
    <div className="ob-root">
      <div className="ob-header">
        <div>
          <h1 className="ob-title">Bookings</h1>
          <p className="ob-subtitle">
            {storeInfo?.name} · {tz} · {settings?.enabled ? "Online bookings live" : "Online bookings paused"}
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {storeInfo?.subdomain && (
            <a
              href={`/store/${storeInfo.subdomain}/book`}
              target="_blank"
              rel="noreferrer"
              className="ob-btn-secondary"
            >
              Open visitor booking page
            </a>
          )}
          <button type="button" className="ob-btn-secondary" onClick={() => setShowAddBlock(true)}>
            Block time
          </button>
          <button type="button" className="ob-btn" onClick={() => setShowAddBooking(true)}>
            Add booking
          </button>
        </div>
      </div>

      {notice && <div className="ob-notice">{notice}</div>}
      {error && <div className="ob-error" role="alert">{error}</div>}

      <div className="ob-tabs" role="tablist" aria-label="Bookings sections">
        {(
          [
            ["calendar", "Calendar"],
            ["services", `Services (${services.length})`],
            ["team", activeStaff.length <= 1 ? "Schedule & Team" : `Team (${activeStaff.length})`],
            ["clients", `Clients (${clients.length})`],
            ["rules", "Rules & hours"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            className="ob-tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: CALENDAR */}
      {tab === "calendar" && (
        <div>
          <div className="ob-toolbar">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                className="ob-btn-secondary"
                onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, calView === "week" ? -7 : -1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="ob-btn-secondary"
                onClick={() => setSelectedDate(getLocalDateParts(Date.now(), tz).dateKey)}
              >
                Today
              </button>
              <button
                type="button"
                className="ob-btn-secondary"
                onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, calView === "week" ? 7 : 1))}
              >
                Next
              </button>
              <strong style={{ marginLeft: 8 }}>
                {calView === "week"
                  ? `${formatDateHeading(selectedDate)} – ${formatDateHeading(addDaysToDateKey(selectedDate, 6))}`
                  : formatDateHeading(selectedDate)}
              </strong>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className={calView === "day" ? "ob-btn" : "ob-btn-secondary"}
                onClick={() => setCalView("day")}
              >
                Day
              </button>
              <button
                type="button"
                className={calView === "week" ? "ob-btn" : "ob-btn-secondary"}
                onClick={() => setCalView("week")}
              >
                Week
              </button>
            </div>
          </div>

          {activeStaff.length === 0 ? (
            <div className="ob-card">
              Add at least one person under <strong>Team</strong> to start taking appointments.
            </div>
          ) : (
            visibleDays.map((dayKey) => {
              const dayBookings = bookings.filter(
                (b) => getLocalDateParts(Date.parse(b.starts_at), tz).dateKey === dayKey
              );
              const dayBlocks = blocks.filter(
                (bl) => getLocalDateParts(Date.parse(bl.starts_at), tz).dateKey === dayKey
              );
              return (
                <div key={dayKey} style={{ marginBottom: 18 }}>
                  {calView === "week" && (
                    <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 8px", color: "var(--ob-muted)" }}>
                      {formatDateHeading(dayKey)}
                    </h3>
                  )}
                  <div
                    className="ob-calendar-grid"
                    style={{ gridTemplateColumns: `repeat(${Math.max(1, activeStaff.length)}, minmax(0, 1fr))` }}
                  >
                    {activeStaff.map((member) => {
                      const colBookings = dayBookings.filter((b) => b.staff_id === member.id);
                      const colBlocks = dayBlocks.filter((bl) => bl.staff_id === member.id);
                      return (
                        <div key={member.id} className="ob-staff-col">
                          <div className="ob-staff-head">
                            {member.name}
                            <small>{member.role || (activeStaff.length === 1 ? "Solo schedule" : "Team member")}</small>
                          </div>
                          <div className="ob-slot-list">
                            {colBookings.length === 0 && colBlocks.length === 0 && (
                              <p style={{ color: "var(--ob-muted)", fontSize: 12, margin: 0 }}>No appointments</p>
                            )}
                            {colBookings.map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                className={`ob-appt is-${b.status}`}
                                onClick={() => openBookingDrawer(b)}
                              >
                                <div style={{ fontWeight: 700, fontSize: 12 }}>
                                  {formatTimeRange(b.starts_at, b.ends_at, tz)} · {b.status.replace("_", " ")}
                                </div>
                                <div style={{ fontWeight: 600, marginTop: 2 }}>{b.client_name_snapshot}</div>
                                <div style={{ fontSize: 12, color: "var(--ob-muted)" }}>
                                  {b.service_name_snapshot} · {formatMoneyMinor(b.total_price_minor, b.currency)}
                                </div>
                              </button>
                            ))}
                            {colBlocks.map((bl) => (
                              <div key={bl.id} className="ob-block">
                                <span>
                                  {formatTimeRange(bl.starts_at, bl.ends_at, tz)} · {bl.title}
                                </span>
                                <button
                                  type="button"
                                  className="ob-btn-secondary"
                                  style={{ minHeight: 28, padding: "0 8px", fontSize: 11 }}
                                  onClick={async () => {
                                    await fetch(`/api/dashboard/bookings/blocks/${bl.id}`, { method: "DELETE" });
                                    await loadCalendarRange();
                                  }}
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: SERVICES */}
      {tab === "services" && (
        <div style={{ display: "grid", gap: 20 }}>
          <form className="ob-card" onSubmit={handleCreateService} style={{ display: "grid", gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Add a service</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Name</label>
                <input
                  className="ob-input"
                  required
                  value={newService.name}
                  onChange={(e) => setNewService({ ...newService, name: e.target.value })}
                  placeholder="Cut & Finish"
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Length (mins)</label>
                <input
                  className="ob-input"
                  type="number"
                  min={5}
                  max={720}
                  value={newService.duration_mins}
                  onChange={(e) => setNewService({ ...newService, duration_mins: Number(e.target.value) })}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Price type</label>
                <select
                  className="ob-select"
                  value={newService.price_type}
                  onChange={(e) => setNewService({ ...newService, price_type: e.target.value as any })}
                >
                  <option value="fixed">Fixed price</option>
                  <option value="from">From price</option>
                  <option value="free">Free</option>
                </select>
              </div>
              {newService.price_type !== "free" && (
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Price ({currency})</label>
                  <input
                    className="ob-input"
                    type="number"
                    step="0.5"
                    min={0}
                    value={newService.price_pounds}
                    onChange={(e) => setNewService({ ...newService, price_pounds: e.target.value })}
                  />
                </div>
              )}
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Clean-up after (mins)</label>
                <input
                  className="ob-input"
                  type="number"
                  min={0}
                  max={180}
                  value={newService.buffer_after_mins}
                  onChange={(e) => setNewService({ ...newService, buffer_after_mins: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <button type="submit" className="ob-btn">
                Save service
              </button>
            </div>
          </form>

          <div className="ob-table-wrap">
            <table className="ob-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Length</th>
                  <th>Price</th>
                  <th>Clean-up</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {services.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: "var(--ob-muted)" }}>
                      No services yet. Add your first service above.
                    </td>
                  </tr>
                ) : (
                  services.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.name}</strong>
                        {s.description && <div style={{ color: "var(--ob-muted)", fontSize: 12 }}>{s.description}</div>}
                        {s.addons && s.addons.length > 0 && (
                          <div style={{ color: "var(--ob-muted)", fontSize: 12 }}>
                            Add-ons: {s.addons.map((a) => a.name).join(", ")}
                          </div>
                        )}
                      </td>
                      <td>{s.duration_mins} min</td>
                      <td>
                        {s.price_type === "free"
                          ? "Free"
                          : `${s.price_type === "from" ? "From " : ""}${formatMoneyMinor(s.price_minor, currency)}`}
                      </td>
                      <td>
                        {s.buffer_before_mins > 0 ? `${s.buffer_before_mins}m before, ` : ""}
                        {s.buffer_after_mins}m after
                      </td>
                      <td>{s.is_active ? "Active" : "Hidden"}</td>
                      <td>
                        <button
                          type="button"
                          className="ob-btn-secondary"
                          style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
                          onClick={async () => {
                            await fetch(`/api/dashboard/bookings/services/${s.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ is_active: !s.is_active }),
                            });
                            await loadAll();
                          }}
                        >
                          {s.is_active ? "Hide" : "Show"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TEAM */}
      {tab === "team" && (
        <div style={{ display: "grid", gap: 20 }}>
          {activeStaff.length <= 1 && (
            <div className="ob-notice">
              Running solo? Visitors skip the team step automatically when only one person is active. Add a second person only when you want visitors to choose a stylist or barber.
            </div>
          )}

          <form className="ob-card" onSubmit={handleCreateStaff} style={{ display: "grid", gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Add a team member</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Name</label>
                <input
                  className="ob-input"
                  required
                  value={newStaff.name}
                  onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                  placeholder="Maya Patel"
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Role</label>
                <input
                  className="ob-input"
                  value={newStaff.role}
                  onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                  placeholder="Senior stylist"
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Email (optional)</label>
                <input
                  className="ob-input"
                  type="email"
                  value={newStaff.email}
                  onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                />
              </div>
            </div>
            <div>
              <button type="submit" className="ob-btn">
                Add team member
              </button>
            </div>
          </form>

          <div className="ob-table-wrap">
            <table className="ob-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Services assigned</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.name}</strong>
                      {m.bio && <div style={{ fontSize: 12, color: "var(--ob-muted)" }}>{m.bio}</div>}
                    </td>
                    <td>{m.role || "—"}</td>
                    <td>{m.services?.length ?? 0}</td>
                    <td>{m.is_active ? "Active" : "Archived"}</td>
                    <td>
                      <button
                        type="button"
                        className="ob-btn-secondary"
                        style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
                        onClick={async () => {
                          const res = await fetch(`/api/dashboard/bookings/staff/${m.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ is_active: !m.is_active }),
                          });
                          const body = await res.json().catch(() => ({}));
                          if (body.affectedFutureBookings > 0) {
                            setNotice(`Updated. Note: ${m.name} still has ${body.affectedFutureBookings} upcoming booking(s) on the calendar.`);
                          }
                          await loadAll();
                        }}
                      >
                        {m.is_active ? "Archive" : "Restore"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CLIENTS */}
      {tab === "clients" && (
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ maxWidth: 340 }}>
            <input
              className="ob-input"
              value={clientQuery}
              onChange={(e) => setClientQuery(e.target.value)}
              placeholder="Search clients by name, email, or phone"
            />
          </div>
          <div className="ob-table-wrap">
            <table className="ob-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Contact</th>
                  <th>Completed</th>
                  <th>No-shows</th>
                  <th>Upcoming</th>
                  <th>UK GDPR</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: "var(--ob-muted)" }}>
                      No clients recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                      </td>
                      <td>
                        <div>{c.email || "No email"}</div>
                        <div style={{ fontSize: 12, color: "var(--ob-muted)" }}>{c.phone || "—"}</div>
                      </td>
                      <td>{c.visits ?? 0}</td>
                      <td>{c.noShows ?? 0}</td>
                      <td>{c.upcoming ?? 0}</td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          <a
                            href={`/api/dashboard/bookings/clients/${c.id}/export`}
                            className="ob-btn-secondary"
                            style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
                          >
                            Export JSON
                          </a>
                          <button
                            type="button"
                            className="ob-btn-secondary ob-btn-danger"
                            style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
                            onClick={async () => {
                              setError(null);
                              const res = await fetch(`/api/dashboard/bookings/clients/${c.id}`, { method: "DELETE" });
                              const body = await res.json().catch(() => ({}));
                              if (!res.ok) {
                                setError(body.error || "Could not delete client.");
                                return;
                              }
                              setNotice(`Client data ${body.mode} (${body.scrubbedBookings} booking records scrubbed).`);
                              await loadAll();
                            }}
                          >
                            Delete data
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: RULES & HOURS */}
      {tab === "rules" && settings && (
        <form onSubmit={handleSaveSettings} style={{ display: "grid", gap: 20 }}>
          <div className="ob-card" style={{ display: "grid", gap: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Booking rules</h2>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
              />
              Accept online bookings on your website (/book)
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Time zone (IANA)</label>
                <select
                  className="ob-select"
                  value={settings.timezone}
                  onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                >
                  <option value="Europe/London">Europe/London (UK)</option>
                  <option value="Europe/Dublin">Europe/Dublin</option>
                  <option value="Europe/Warsaw">Europe/Warsaw</option>
                  <option value="Europe/Paris">Europe/Paris</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="America/Los_Angeles">America/Los_Angeles</option>
                  <option value="Australia/Sydney">Australia/Sydney</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Shortest notice (mins)</label>
                <input
                  className="ob-input"
                  type="number"
                  min={0}
                  value={settings.min_notice_mins}
                  onChange={(e) => setSettings({ ...settings, min_notice_mins: Number(e.target.value) })}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>How far ahead (days)</label>
                <input
                  className="ob-input"
                  type="number"
                  min={1}
                  max={365}
                  value={settings.max_advance_days}
                  onChange={(e) => setSettings({ ...settings, max_advance_days: Number(e.target.value) })}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Time steps (mins)</label>
                <select
                  className="ob-select"
                  value={settings.slot_step_mins}
                  onChange={(e) => setSettings({ ...settings, slot_step_mins: Number(e.target.value) })}
                >
                  {[5, 10, 15, 20, 30, 60].map((v) => (
                    <option key={v} value={v}>
                      Every {v} minutes
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Confirmation</label>
                <select
                  className="ob-select"
                  value={settings.approval_mode}
                  onChange={(e) => setSettings({ ...settings, approval_mode: e.target.value as any })}
                >
                  <option value="instant">Instant confirmation</option>
                  <option value="manual">Approve each request first</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Free cancel notice (hours)</label>
                <input
                  className="ob-input"
                  type="number"
                  min={0}
                  value={settings.cancel_cutoff_hours}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSettings({
                      ...settings,
                      cancel_cutoff_hours: v,
                      reschedule_cutoff_hours: Math.max(v, settings.reschedule_cutoff_hours),
                    });
                  }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Move notice (hours)</label>
                <input
                  className="ob-input"
                  type="number"
                  min={settings.cancel_cutoff_hours}
                  value={settings.reschedule_cutoff_hours}
                  onChange={(e) => setSettings({ ...settings, reschedule_cutoff_hours: Number(e.target.value) })}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Deposit</label>
                <select
                  className="ob-select"
                  value={settings.deposit_type}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deposit_type: e.target.value as any,
                      deposit_value:
                        e.target.value === "fixed" ? 2000 : e.target.value === "percent" ? 25 : 0,
                    })
                  }
                >
                  <option value="none">No deposit</option>
                  <option value="fixed">Fixed amount</option>
                  <option value="percent">Percentage</option>
                  <option value="full">Full payment upfront</option>
                </select>
              </div>
              {(settings.deposit_type === "fixed" || settings.deposit_type === "percent") && (
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    {settings.deposit_type === "fixed" ? `Deposit amount (pence/minor units)` : "Deposit percent (%)"}
                  </label>
                  <input
                    className="ob-input"
                    type="number"
                    min={settings.deposit_type === "fixed" ? 50 : 1}
                    max={settings.deposit_type === "percent" ? 100 : 1000000}
                    value={settings.deposit_value}
                    onChange={(e) => setSettings({ ...settings, deposit_value: Number(e.target.value) })}
                  />
                </div>
              )}
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Cancellation policy text</label>
              <textarea
                className="ob-textarea"
                rows={3}
                value={settings.policy_text}
                onChange={(e) => setSettings({ ...settings, policy_text: e.target.value })}
                placeholder="Please give at least 24 hours notice to move or cancel without losing your deposit."
              />
            </div>

            <div className="ob-notice" style={{ marginBottom: 0 }}>
              <strong>Automated reminders:</strong> Not active yet. Scheduled reminder emails will be switched on once the launch schedule is enabled.
            </div>
          </div>

          <div className="ob-card" style={{ display: "grid", gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Opening hours</h2>
            {DAY_NAMES.map((dayName, dow) => {
              const row = businessHours.find((h) => h.day_of_week === dow) ?? {
                day_of_week: dow,
                is_closed: dow === 0,
                open_minute: 540,
                close_minute: 1080,
              };
              const updateRow = (patch: Partial<BookingBusinessHour>) => {
                setBusinessHours((prev) => {
                  const exists = prev.some((h) => h.day_of_week === dow);
                  if (!exists) return [...prev, { ...row, ...patch }];
                  return prev.map((h) => (h.day_of_week === dow ? { ...h, ...patch } : h));
                });
              };
              return (
                <div
                  key={dow}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "120px 90px 1fr 1fr",
                    gap: 10,
                    alignItems: "center",
                    paddingBottom: 8,
                    borderBottom: "1px solid var(--ob-rule)",
                  }}
                >
                  <strong>{dayName}</strong>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={!row.is_closed}
                      onChange={(e) =>
                        updateRow({
                          is_closed: !e.target.checked,
                          open_minute: e.target.checked ? row.open_minute ?? 540 : null,
                          close_minute: e.target.checked ? row.close_minute ?? 1080 : null,
                        })
                      }
                    />
                    Open
                  </label>
                  <select
                    className="ob-select"
                    disabled={row.is_closed}
                    value={row.open_minute ?? 540}
                    onChange={(e) => updateRow({ open_minute: Number(e.target.value) })}
                  >
                    {TIME_OPTIONS.slice(0, 48).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="ob-select"
                    disabled={row.is_closed}
                    value={row.close_minute ?? 1080}
                    onChange={(e) => updateRow({ close_minute: Number(e.target.value) })}
                  >
                    {TIME_OPTIONS.slice(1).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}

            <h3 style={{ fontSize: 14, fontWeight: 600, margin: "8px 0 0" }}>Closed days &amp; holidays</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <input
                className="ob-input"
                style={{ width: 170 }}
                placeholder="YYYY-MM-DD"
                value={newClosure.closure_date}
                onChange={(e) => setNewClosure({ ...newClosure, closure_date: e.target.value })}
              />
              <input
                className="ob-input"
                style={{ width: 220 }}
                placeholder="Reason (e.g. Bank holiday)"
                value={newClosure.reason}
                onChange={(e) => setNewClosure({ ...newClosure, reason: e.target.value })}
              />
              <button
                type="button"
                className="ob-btn-secondary"
                onClick={() => {
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(newClosure.closure_date)) return;
                  setClosures((prev) => [...prev.filter((c) => c.closure_date !== newClosure.closure_date), newClosure]);
                  setNewClosure({ closure_date: "", reason: "" });
                }}
              >
                Add closed day
              </button>
            </div>
            {closures.length > 0 && (
              <div style={{ display: "grid", gap: 6 }}>
                {closures.map((c) => (
                  <div key={c.closure_date} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span>
                      <strong>{c.closure_date}</strong> {c.reason && `· ${c.reason}`}
                    </span>
                    <button
                      type="button"
                      className="ob-btn-secondary"
                      style={{ minHeight: 26, padding: "0 8px", fontSize: 11 }}
                      onClick={() => setClosures((prev) => prev.filter((x) => x.closure_date !== c.closure_date))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <button type="submit" className="ob-btn">
              Save rules &amp; opening hours
            </button>
          </div>
        </form>
      )}

      {/* BOOKING DETAILS DRAWER */}
      {selectedBooking && (
        <div className="ob-drawer-backdrop" onClick={() => setSelectedBooking(null)}>
          <div className="ob-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Booking details">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ob-muted)", fontWeight: 700 }}>
                  {selectedBooking.reference} · {selectedBooking.status.replace("_", " ")}
                </div>
                <h2 style={{ fontSize: 20, fontWeight: 600, margin: "4px 0 0" }}>
                  {selectedBooking.client_name_snapshot}
                </h2>
              </div>
              <button type="button" className="ob-btn-secondary" onClick={() => setSelectedBooking(null)}>
                Close
              </button>
            </div>

            <div style={{ display: "grid", gap: 6, padding: "12px 0", borderTop: "1px solid var(--ob-rule)", borderBottom: "1px solid var(--ob-rule)", marginBottom: 14 }}>
              <div><strong>Service:</strong> {selectedBooking.service_name_snapshot}</div>
              <div><strong>With:</strong> {selectedBooking.staff_name_snapshot}</div>
              <div><strong>When:</strong> {formatDateHeading(getLocalDateParts(Date.parse(selectedBooking.starts_at), tz).dateKey)} · {formatTimeRange(selectedBooking.starts_at, selectedBooking.ends_at, tz)}</div>
              <div><strong>Contact:</strong> {selectedBooking.client_email_snapshot || "No email"} {selectedBooking.client_phone_snapshot && `· ${selectedBooking.client_phone_snapshot}`}</div>
              <div>
                <strong>Payment:</strong> {formatMoneyMinor(selectedBooking.total_price_minor, selectedBooking.currency)}
                {selectedBooking.paid_amount_minor > 0 && ` (Paid ${formatMoneyMinor(selectedBooking.paid_amount_minor, selectedBooking.currency)}, refunded ${formatMoneyMinor(selectedBooking.refunded_amount_minor, selectedBooking.currency)})`}
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {selectedBooking.status === "pending_approval" && (
                <>
                  <button type="button" className="ob-btn" disabled={drawerBusy} onClick={() => runBookingAction({ action: "approve" })}>
                    Approve
                  </button>
                  <button type="button" className="ob-btn-secondary ob-btn-danger" disabled={drawerBusy} onClick={() => runBookingAction({ action: "decline", reason: "Unable to accommodate" })}>
                    Decline &amp; refund
                  </button>
                </>
              )}
              {selectedBooking.status === "confirmed" && (
                <button type="button" className="ob-btn" disabled={drawerBusy} onClick={() => runBookingAction({ action: "mark_arrived" })}>
                  Mark arrived
                </button>
              )}
              {(selectedBooking.status === "confirmed" || selectedBooking.status === "arrived") && (
                <>
                  <button type="button" className="ob-btn-secondary" disabled={drawerBusy} onClick={() => runBookingAction({ action: "mark_completed" })}>
                    Mark done
                  </button>
                  <button type="button" className="ob-btn-secondary" disabled={drawerBusy} onClick={() => runBookingAction({ action: "mark_no_show" })}>
                    No-show
                  </button>
                </>
              )}
              {(selectedBooking.status === "completed" || selectedBooking.status === "no_show") && (
                <button type="button" className="ob-btn-secondary" disabled={drawerBusy} onClick={() => runBookingAction({ action: "reopen" })}>
                  Undo (reopen)
                </button>
              )}
              {["held", "pending_approval", "confirmed", "arrived"].includes(selectedBooking.status) && (
                <button
                  type="button"
                  className="ob-btn-secondary ob-btn-danger"
                  disabled={drawerBusy}
                  onClick={() => runBookingAction({ action: "cancel", refund_deposit: true, reason: "Cancelled by website owner" })}
                >
                  Cancel booking
                </button>
              )}
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Private notes</label>
              <textarea
                className="ob-textarea"
                rows={3}
                value={drawerNotes}
                onChange={(e) => setDrawerNotes(e.target.value)}
              />
              <button
                type="button"
                className="ob-btn-secondary"
                style={{ marginTop: 8 }}
                disabled={drawerBusy}
                onClick={() => runBookingAction({ action: "update_notes", private_notes: drawerNotes })}
              >
                Save notes
              </button>
            </div>

            {selectedRefunds.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 6px" }}>Refunds</h3>
                {selectedRefunds.map((r) => (
                  <div key={r.id} style={{ fontSize: 12, padding: "6px 0", borderTop: "1px solid var(--ob-rule)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>
                      {formatMoneyMinor(r.amount_minor, selectedBooking.currency)} · {r.kind} · <strong>{r.status}</strong>
                    </span>
                    {r.status === "failed" && r.retryable && (
                      <button
                        type="button"
                        className="ob-btn-secondary"
                        style={{ minHeight: 26, padding: "0 8px", fontSize: 11 }}
                        onClick={() => runBookingAction({ action: "retry_refund", refund_id: r.id })}
                      >
                        Retry refund
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 6px" }}>History</h3>
              {selectedEvents.map((ev) => (
                <div key={ev.id} style={{ fontSize: 12, padding: "5px 0", borderTop: "1px solid var(--ob-rule)", color: "var(--ob-muted)" }}>
                  <strong style={{ color: "var(--ob-ink)" }}>{ev.event_type}</strong> ({ev.actor_type})
                  {ev.to_status && ` → ${ev.to_status}`} · {new Date(ev.created_at).toLocaleString("en-GB")}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ADD MANUAL BOOKING MODAL */}
      {showAddBooking && (
        <div className="ob-drawer-backdrop" onClick={() => setShowAddBooking(false)}>
          <form className="ob-drawer" onClick={(e) => e.stopPropagation()} onSubmit={handleAddManualBooking} style={{ display: "grid", gap: 12, alignContent: "start" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Add phone or walk-in booking</h2>
              <button type="button" className="ob-btn-secondary" onClick={() => setShowAddBooking(false)}>Close</button>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Source</label>
              <select className="ob-select" value={newBookingForm.source} onChange={(e) => setNewBookingForm({ ...newBookingForm, source: e.target.value as any })}>
                <option value="phone">Phone</option>
                <option value="walk_in">Walk-in</option>
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Service</label>
              <select className="ob-select" required value={newBookingForm.service_id} onChange={(e) => setNewBookingForm({ ...newBookingForm, service_id: e.target.value })}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.duration_mins}m)</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Person</label>
              <select className="ob-select" required value={newBookingForm.staff_id} onChange={(e) => setNewBookingForm({ ...newBookingForm, staff_id: e.target.value })}>
                {activeStaff.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Date (YYYY-MM-DD)</label>
                <input className="ob-input" required value={newBookingForm.date} onChange={(e) => setNewBookingForm({ ...newBookingForm, date: e.target.value })} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Start time</label>
                <select className="ob-select" value={newBookingForm.start_time} onChange={(e) => setNewBookingForm({ ...newBookingForm, start_time: e.target.value })}>
                  {TIME_OPTIONS.slice(0, 48).map((o) => (
                    <option key={o.label} value={o.label}>{o.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Client name</label>
              <input className="ob-input" required value={newBookingForm.client_name} onChange={(e) => setNewBookingForm({ ...newBookingForm, client_name: e.target.value })} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Client email (optional)</label>
              <input className="ob-input" type="email" value={newBookingForm.client_email} onChange={(e) => setNewBookingForm({ ...newBookingForm, client_email: e.target.value })} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Client phone (optional)</label>
              <input className="ob-input" value={newBookingForm.client_phone} onChange={(e) => setNewBookingForm({ ...newBookingForm, client_phone: e.target.value })} />
            </div>
            <button type="submit" className="ob-btn">Save booking</button>
          </form>
        </div>
      )}

      {/* ADD BLOCK TIME MODAL */}
      {showAddBlock && (
        <div className="ob-drawer-backdrop" onClick={() => setShowAddBlock(false)}>
          <form className="ob-drawer" onClick={(e) => e.stopPropagation()} onSubmit={handleAddBlock} style={{ display: "grid", gap: 12, alignContent: "start" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Block time</h2>
              <button type="button" className="ob-btn-secondary" onClick={() => setShowAddBlock(false)}>Close</button>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Person</label>
              <select className="ob-select" required value={newBlockForm.staff_id} onChange={(e) => setNewBlockForm({ ...newBlockForm, staff_id: e.target.value })}>
                {activeStaff.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Date (YYYY-MM-DD)</label>
              <input className="ob-input" required value={newBlockForm.date} onChange={(e) => setNewBlockForm({ ...newBlockForm, date: e.target.value })} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>From</label>
                <select className="ob-select" value={newBlockForm.start_time} onChange={(e) => setNewBlockForm({ ...newBlockForm, start_time: e.target.value })}>
                  {TIME_OPTIONS.slice(0, 48).map((o) => (
                    <option key={o.label} value={o.label}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>To</label>
                <select className="ob-select" value={newBlockForm.end_time} onChange={(e) => setNewBlockForm({ ...newBlockForm, end_time: e.target.value })}>
                  {TIME_OPTIONS.slice(1).map((o) => (
                    <option key={o.label} value={o.label}>{o.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Label</label>
              <input className="ob-input" value={newBlockForm.title} onChange={(e) => setNewBlockForm({ ...newBlockForm, title: e.target.value })} />
            </div>
            <button type="submit" className="ob-btn">Block time</button>
          </form>
        </div>
      )}
    </div>
  );
}
