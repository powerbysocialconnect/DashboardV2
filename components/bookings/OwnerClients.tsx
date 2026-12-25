"use client";

import React, { useState } from "react";
import type { BookingRecord } from "@/lib/bookings/types";
import { getLocalDateParts } from "@/lib/bookings/timezone";
import { OwnerMenuSelect, OwnerRowMenu } from "./OwnerControls";
import {
  countLabel,
  OwnerAvatar,
  OwnerPageHead,
  OwnerSearch,
  plainDate,
  StatusTag,
  timeRange,
} from "./OwnerBookingParts";

export interface ClientContactForm {
  name: string;
  email: string;
  phone: string;
  private_notes: string;
}

export interface OwnerClient {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  private_notes?: string | null;
  visits?: number;
  noShows?: number;
  upcoming?: number;
  lastVisit?: string | null;
}

const exportUrl = (id: string) => `/api/dashboard/bookings/clients/${id}/export`;
const dayOf = (iso: string, tz: string) => plainDate(getLocalDateParts(Date.parse(iso), tz).dateKey);

export function OwnerClientList({
  clients,
  site,
  tz,
  onOpen,
}: {
  clients: OwnerClient[];
  site: string;
  tz: string;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const q = query.trim().toLowerCase();
  const shown = clients.filter(
    (c) =>
      (!q || [c.name, c.email, c.phone].some((v) => (v ?? "").toLowerCase().includes(q))) &&
      (filter === "all" ||
        (filter === "visited" && (c.visits ?? 0) > 0) ||
        (filter === "new" && !c.visits) ||
        (filter === "upcoming" && (c.upcoming ?? 0) > 0) ||
        (filter === "missed" && (c.noShows ?? 0) > 0))
  );

  return (
    <>
      <OwnerPageHead title="Clients" intro="Contact details and booking history." site={site} />
      <section className="ob-list">
        <div className="ob-list-toolbar">
          <OwnerSearch value={query} onChange={setQuery} label="Search clients" />
          <div className="ob-list-filters">
            <OwnerMenuSelect
              value={filter}
              options={[
                { value: "all", label: "All visits" },
                { value: "upcoming", label: "Upcoming booking" },
                { value: "visited", label: "Visited before" },
                { value: "new", label: "No visits yet" },
                { value: "missed", label: "Missed a visit" },
              ]}
              onChange={setFilter}
              ariaLabel="Visits"
            />
          </div>
        </div>
        {shown.length === 0 ? (
          <div className="ob-empty">
            <strong>{clients.length === 0 ? "No clients yet" : "No matching clients"}</strong>
            <p>
              {clients.length === 0
                ? "Clients appear here after their first booking."
                : "Try another search or filter."}
            </p>
          </div>
        ) : (
          <>
            <div className="ob-row is-head">
              <div>Client</div>
              <div>Visits</div>
              <div>No-shows</div>
              <div>Last visit</div>
              <div>Action</div>
            </div>
            {shown.map((c) => (
              <div key={c.id} className="ob-row">
                <div className="ob-person">
                  <OwnerAvatar name={c.name} index={clients.indexOf(c)} />
                  <button type="button" className="ob-row-title" onClick={() => onOpen(c.id)}>
                    <strong>{c.name}</strong>
                    <small>{c.email || c.phone || "No contact details"}</small>
                  </button>
                </div>
                <div>
                  <span className="ob-caption">Visits</span>
                  {c.visits ?? 0}
                </div>
                <div>
                  <span className="ob-caption">No-shows</span>
                  {c.noShows ?? 0}
                </div>
                <div>
                  <span className="ob-caption">Last visit</span>
                  {c.lastVisit ? dayOf(c.lastVisit, tz) : "—"}
                </div>
                <OwnerRowMenu
                  label={`Actions for ${c.name}`}
                  items={[
                    { label: "Open profile", onSelect: () => onOpen(c.id) },
                    { label: "Download data", onSelect: () => window.location.assign(exportUrl(c.id)) },
                  ]}
                />
              </div>
            ))}
          </>
        )}
        {clients.length > 0 && (
          <div className="ob-list-foot">
            {shown.length === clients.length
              ? countLabel(clients.length, "client")
              : `${shown.length} of ${countLabel(clients.length, "client")}`}
          </div>
        )}
      </section>
    </>
  );
}

export function OwnerClientProfile({
  client,
  bookings,
  form,
  onForm,
  tz,
  blockedBookings,
  onSave,
  onDelete,
  onOpenBooking,
  onBack,
}: {
  client: OwnerClient;
  bookings: BookingRecord[];
  form: ClientContactForm;
  onForm: (form: ClientContactForm) => void;
  tz: string;
  blockedBookings: BookingRecord[];
  onSave: (e: React.FormEvent) => Promise<boolean>;
  onDelete: () => void;
  onOpenBooking: (id: string) => void;
  onBack: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const visits = bookings.filter((b) => b.status === "completed").length;
  const missed = bookings.filter((b) => b.status === "no_show").length;

  return (
    <>
      <OwnerPageHead title={client.name} intro="Client profile" back={{ label: "Clients", onClick: onBack }}>
        <a href={exportUrl(client.id)} className="ob-btn-secondary">
          Download client data
        </a>
        <button type="button" className="ob-btn-secondary ob-btn-danger" onClick={onDelete}>
          Delete client
        </button>
      </OwnerPageHead>

      {blockedBookings.length > 0 && (
        <div className="ob-error">
          <strong>Cancel or move upcoming appointments first</strong>
          <p>Open each one, then come back to delete this client.</p>
          <div className="ob-actions">
            {blockedBookings.map((b) => (
              <button
                key={b.id}
                type="button"
                className="ob-btn-secondary ob-btn-small"
                onClick={() => onOpenBooking(b.id)}
              >
                {b.service_name_snapshot}, {dayOf(b.starts_at, tz)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="ob-editor">
        <div className="ob-stack">
          <section className="ob-card">
            <h2>Booking history</h2>
            {bookings.length === 0 && <p className="ob-section-lead">No appointments yet.</p>}
            {bookings.map((b) => (
              <button key={b.id} type="button" className="ob-entry ob-entry-link" onClick={() => onOpenBooking(b.id)}>
                <span>
                  <strong>{b.service_name_snapshot}</strong>
                  <small>
                    {dayOf(b.starts_at, tz)}, {timeRange(b.starts_at, b.ends_at, tz)} · {b.staff_name_snapshot}
                  </small>
                </span>
                <StatusTag status={b.status} />
              </button>
            ))}
          </section>

          <form className="ob-card ob-stack" onSubmit={onSave}>
            <div>
              <h2>Private notes</h2>
              <p className="ob-section-lead">Only you can see these.</p>
            </div>
            <textarea
              className="ob-textarea"
              aria-label="Private notes"
              value={form.private_notes}
              onChange={(e) => onForm({ ...form, private_notes: e.target.value })}
            />
            <div>
              <button type="submit" className="ob-btn">
                Save note
              </button>
            </div>
          </form>
        </div>

        <div className="ob-stack">
          <section className="ob-card">
            <h2>Contact and activity</h2>
            {editing ? (
              <form
                className="ob-stack"
                style={{ marginTop: 12 }}
                onSubmit={async (e) => {
                  if (await onSave(e)) setEditing(false);
                }}
              >
                <label className="ob-field">
                  <span>Name</span>
                  <input
                    className="ob-input"
                    required
                    value={form.name}
                    onChange={(e) => onForm({ ...form, name: e.target.value })}
                  />
                </label>
                <label className="ob-field">
                  <span>Email</span>
                  <input
                    className="ob-input"
                    type="email"
                    value={form.email}
                    onChange={(e) => onForm({ ...form, email: e.target.value })}
                  />
                </label>
                <label className="ob-field">
                  <span>Phone</span>
                  <input
                    className="ob-input"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => onForm({ ...form, phone: e.target.value })}
                  />
                </label>
                <div className="ob-actions">
                  <button type="submit" className="ob-btn">
                    Save details
                  </button>
                  <button
                    type="button"
                    className="ob-btn-secondary"
                    onClick={() => {
                      onForm({ ...form, name: client.name, email: client.email ?? "", phone: client.phone ?? "" });
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <dl className="ob-dl">
                  <div>
                    <dt>Email</dt>
                    <dd>{client.email || "Not given"}</dd>
                  </div>
                  <div>
                    <dt>Phone</dt>
                    <dd>{client.phone || "Not given"}</dd>
                  </div>
                  <div>
                    <dt>Completed visits</dt>
                    <dd>{visits}</dd>
                  </div>
                  <div>
                    <dt>No-shows</dt>
                    <dd>{missed}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  className="ob-btn-secondary ob-entry-button"
                  onClick={() => setEditing(true)}
                >
                  Edit contact details
                </button>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
