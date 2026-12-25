"use client";

import React, { useEffect, useMemo, useState } from "react";
import "./visitor-bookings.css";
import type { AvailabilityResult, AvailabilitySlot } from "@/lib/bookings/availability";
import { calculateBookingPriceAndDeposit, formatMoneyMinor } from "@/lib/bookings/rules";
import { addDaysToDateKey, getLocalDateParts } from "@/lib/bookings/timezone";

interface PublicAddon {
  id: string;
  name: string;
  extra_duration_mins: number;
  extra_price_minor: number;
}

interface PublicStaffOption {
  staff_id: string;
  price_minor_override: number | null;
  duration_mins_override: number | null;
}

interface PublicService {
  id: string;
  category_id: string | null;
  name: string;
  description: string;
  duration_mins: number;
  price_type: "fixed" | "from" | "free";
  price_minor: number;
  addons: PublicAddon[];
  staffOptions: PublicStaffOption[];
}

interface PublicStaff {
  id: string;
  name: string;
  role: string;
  bio: string;
  is_default: boolean;
}

interface CatalogResponse {
  website: { name: string; subdomain: string; stripeConnected: boolean };
  settings: {
    timezone: string;
    currency: string;
    min_notice_mins: number;
    max_advance_days: number;
    slot_step_mins: number;
    approval_mode: "instant" | "manual";
    cancel_cutoff_hours: number;
    reschedule_cutoff_hours: number;
    deposit_type: "none" | "fixed" | "percent" | "full";
    deposit_value: number;
    hold_duration_mins: number;
    policy_text: string;
    booking_page_intro: string;
  };
  soloMode: boolean;
  categories: Array<{ id: string; name: string }>;
  services: PublicService[];
  staff: PublicStaff[];
}

function formatDateHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

function formatWeekRange(startKey: string): string {
  const endKey = addDaysToDateKey(startKey, 6);
  const [y1, m1, d1] = startKey.split("-").map(Number);
  const [y2, m2, d2] = endKey.split("-").map(Number);
  const a = new Date(Date.UTC(y1, m1 - 1, d1)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const b = new Date(Date.UTC(y2, m2 - 1, d2)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${a} – ${b}`;
}

function weekdayShort(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  });
}

export function VisitorBookingFlow({ subdomain }: { subdomain: string }) {
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [step, setStep] = useState<"service" | "datetime" | "details" | "outcome">("service");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>("any");

  const [weekStart, setWeekStart] = useState<string>("");
  const [availability, setAvailability] = useState<AvailabilityResult | null>(null);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null);

  // Step 3 details
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientNotes, setClientNotes] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [nearestSlots, setNearestSlots] = useState<AvailabilitySlot[]>([]);

  // Step 4 outcome
  const [outcome, setOutcome] = useState<{
    reference: string;
    status: string;
    starts_at: string;
    service_name_snapshot: string;
    staff_name_snapshot: string;
    manageUrl: string | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    fetch(`/api/public/bookings/${encodeURIComponent(subdomain)}/catalog`, { cache: "no-store" })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || "Could not load booking options.");
        return body as CatalogResponse;
      })
      .then((data) => {
        if (!active) return;
        setCatalog(data);
        const today = getLocalDateParts(Date.now(), data.settings.timezone).dateKey;
        setWeekStart(today);
        if (data.soloMode && data.staff.length === 1) {
          setSelectedStaffId(data.staff[0].id);
        }
      })
      .catch((err) => {
        if (active) setCatalogError(err instanceof Error ? err.message : "Could not load bookings.");
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [subdomain]);

  const selectedService = useMemo(
    () => catalog?.services.find((s) => s.id === selectedServiceId) ?? null,
    [catalog, selectedServiceId]
  );

  const eligibleStaff = useMemo(() => {
    if (!catalog || !selectedService) return [];
    const allowedIds = new Set(selectedService.staffOptions.map((o) => o.staff_id));
    return catalog.staff.filter((st) => allowedIds.has(st.id));
  }, [catalog, selectedService]);

  const selectedAddons = useMemo(() => {
    if (!selectedService) return [];
    return selectedService.addons.filter((a) => selectedAddonIds.includes(a.id));
  }, [selectedService, selectedAddonIds]);

  const pricing = useMemo(() => {
    if (!catalog || !selectedService) return null;
    const staffOverride =
      selectedStaffId !== "any"
        ? selectedService.staffOptions.find((o) => o.staff_id === selectedStaffId)
        : null;
    const baseDuration = staffOverride?.duration_mins_override ?? selectedService.duration_mins;
    const totalDuration =
      baseDuration + selectedAddons.reduce((acc, a) => acc + a.extra_duration_mins, 0);
    const calc = calculateBookingPriceAndDeposit({
      priceType: selectedService.price_type,
      basePriceMinor: selectedService.price_minor,
      staffPriceOverrideMinor: staffOverride?.price_minor_override ?? null,
      addonsPriceMinor: selectedAddons.map((a) => a.extra_price_minor),
      depositType: catalog.settings.deposit_type,
      depositValue: catalog.settings.deposit_value,
      currency: catalog.settings.currency,
    });
    return { ...calc, totalDuration };
  }, [catalog, selectedService, selectedStaffId, selectedAddons]);

  // Fetch availability whenever service, staff, addons, or weekStart changes in datetime step
  useEffect(() => {
    if (step !== "datetime" || !selectedServiceId || !weekStart) return;
    let active = true;
    setLoadingAvail(true);
    setAvailError(null);
    const toDate = addDaysToDateKey(weekStart, 6);
    const qs = new URLSearchParams({
      serviceId: selectedServiceId,
      staffId: selectedStaffId,
      from: weekStart,
      to: toDate,
    });
    if (selectedAddonIds.length > 0) qs.set("addonIds", selectedAddonIds.join(","));

    fetch(`/api/public/bookings/${encodeURIComponent(subdomain)}/availability?${qs.toString()}`, {
      cache: "no-store",
    })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || "Could not load available times.");
        return body as AvailabilityResult;
      })
      .then((res) => {
        if (!active) return;
        setAvailability(res);
        setSelectedSlot(null);
        const firstFree = res.days.find((d) => d.reason === "available");
        setSelectedDate((prev) => {
          if (prev && res.days.some((d) => d.date === prev && d.reason === "available")) {
            return prev;
          }
          return firstFree?.date ?? res.days[0]?.date ?? null;
        });
      })
      .catch((err) => {
        if (active) setAvailError(err instanceof Error ? err.message : "Could not load availability.");
      })
      .finally(() => {
        if (active) setLoadingAvail(false);
      });

    return () => {
      active = false;
    };
  }, [step, subdomain, selectedServiceId, selectedStaffId, selectedAddonIds, weekStart]);

  const todayKey = catalog ? getLocalDateParts(Date.now(), catalog.settings.timezone).dateKey : "";
  const canGoPrevWeek = Boolean(weekStart && todayKey && weekStart > todayKey);

  const groupedSlots = useMemo(() => {
    const slots = selectedDate && availability ? availability.slotsByDate[selectedDate] ?? [] : [];
    return {
      morning: slots.filter((s) => s.period === "morning"),
      afternoon: slots.filter((s) => s.period === "afternoon"),
      evening: slots.filter((s) => s.period === "evening"),
    };
  }, [availability, selectedDate]);

  async function handleBookSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedService || !selectedSlot || !catalog) return;
    setSubmitting(true);
    setSubmitError(null);
    setNearestSlots([]);

    try {
      const res = await fetch(`/api/public/bookings/${encodeURIComponent(subdomain)}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: selectedService.id,
          addonIds: selectedAddonIds,
          staffId: selectedStaffId,
          startsAtIso: selectedSlot.startsAtIso,
          clientName,
          clientEmail,
          clientPhone,
          clientNotes,
          pc_hp: honeypot,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409 && body.code === "SLOT_TAKEN") {
        setSubmitError(body.error || "That time was just taken. Pick one of the nearest free times below.");
        setNearestSlots(Array.isArray(body.nearestSlots) ? body.nearestSlots : []);
        return;
      }
      if (!res.ok) {
        setSubmitError(body.error || "Could not complete your booking. Please try again.");
        return;
      }
      if (body.checkoutUrl) {
        window.location.assign(body.checkoutUrl);
        return;
      }
      setOutcome({
        reference: body.booking.reference,
        status: body.booking.status,
        starts_at: body.booking.starts_at,
        service_name_snapshot: body.booking.service_name_snapshot,
        staff_name_snapshot: body.booking.staff_name_snapshot,
        manageUrl: body.manageUrl ?? null,
      });
      setStep("outcome");
    } catch {
      setSubmitError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingCatalog) {
    return (
      <div className="bk-page">
        <div className="bk-wrap" style={{ padding: "64px 0" }}>
          <p className="bk-eyebrow">Loading appointments</p>
        </div>
      </div>
    );
  }

  if (catalogError || !catalog) {
    return (
      <div className="bk-page">
        <div className="bk-wrap" style={{ padding: "64px 0" }}>
          <div className="bk-error-box">{catalogError || "Bookings are unavailable."}</div>
        </div>
      </div>
    );
  }

  const currency = catalog.settings.currency;
  const activeStaffLabel = catalog.soloMode
    ? eligibleStaff[0]?.name ?? catalog.staff[0]?.name ?? ""
    : selectedStaffId === "any"
      ? "Anyone available"
      : eligibleStaff.find((s) => s.id === selectedStaffId)?.name ?? "Anyone available";

  const servicesByCategory = () => {
    const groups: Array<{ id: string; name: string; items: PublicService[] }> = [];
    for (const cat of catalog.categories) {
      const items = catalog.services.filter((s) => s.category_id === cat.id);
      if (items.length > 0) groups.push({ id: cat.id, name: cat.name, items });
    }
    const uncategorised = catalog.services.filter((s) => !s.category_id);
    if (uncategorised.length > 0) {
      groups.push({ id: "other", name: groups.length > 0 ? "Other services" : "Services", items: uncategorised });
    }
    return groups;
  };

  return (
    <div className="bk-page">
      <header className="bk-masthead">
        <div className="bk-wrap bk-mast-inner">
          <div className="bk-identity">
            <a href={`/store/${subdomain}`} className="bk-wordmark">
              {catalog.website.name}
            </a>
            <span className="bk-studio">Appointments</span>
          </div>
          <a href={`/store/${subdomain}`} className="bk-text-btn" style={{ textDecoration: "none" }}>
            Back to website
          </a>
        </div>
      </header>

      <main className="bk-wrap">
        <div className="bk-intro">
          <div>
            <nav className="bk-steps" aria-label="Booking progress">
              {step === "service" ? <strong aria-current="step">Service</strong> : <span>Service</span>}
              <span className="bk-divider">/</span>
              {step === "datetime" ? <strong aria-current="step">Day &amp; time</strong> : <span>Day &amp; time</span>}
              <span className="bk-divider">/</span>
              {step === "details" ? <strong aria-current="step">Details</strong> : <span>Details</span>}
            </nav>
            <h1 className="bk-h1">
              {step === "service" && "Choose a service"}
              {step === "datetime" && "Choose a day and time"}
              {step === "details" && "Your details"}
              {step === "outcome" &&
                (outcome?.status === "pending_approval" ? "Request received" : "Booking confirmed")}
            </h1>
            {catalog.settings.booking_page_intro && step === "service" && (
              <p style={{ marginTop: 10, color: "var(--muted)", maxWidth: 620 }}>
                {catalog.settings.booking_page_intro}
              </p>
            )}
          </div>
        </div>

        {step === "outcome" && outcome ? (
          <div style={{ maxWidth: 640, paddingBottom: 64 }}>
            <div className="bk-info-box" style={{ marginBottom: 20 }}>
              <p className="bk-eyebrow" style={{ marginBottom: 6 }}>
                Reference {outcome.reference}
              </p>
              <h2 className="bk-h2" style={{ marginBottom: 8 }}>
                {outcome.service_name_snapshot}
              </h2>
              <p style={{ margin: "0 0 6px" }}>
                With <strong>{outcome.staff_name_snapshot}</strong>
              </p>
              <p style={{ margin: 0, color: "var(--muted)" }}>
                {outcome.status === "pending_approval"
                  ? "Your request is awaiting confirmation from the website owner. We have emailed your details. You can view or cancel while waiting, and any deposit paid is refunded in full."
                  : "Your appointment is confirmed. We have sent a confirmation email with your calendar file."}
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              {outcome.manageUrl && (
                <>
                  <a href={outcome.manageUrl} className="bk-continue" style={{ width: "auto" }}>
                    <span>Manage booking</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M4 12h15m-6-6 6 6-6 6" />
                    </svg>
                  </a>
                  <a
                    href={outcome.manageUrl.replace("/book/manage/", "/api/public/bookings/").replace(`/store/${subdomain}/api/public/bookings/`, `/api/public/bookings/${subdomain}/manage/`) + "/ics"}
                    className="bk-secondary-btn"
                  >
                    Add to calendar (.ics)
                  </a>
                </>
              )}
              <button
                type="button"
                className="bk-secondary-btn"
                onClick={() => {
                  setOutcome(null);
                  setSelectedSlot(null);
                  setStep("service");
                }}
              >
                Book another appointment
              </button>
            </div>
          </div>
        ) : (
          <div className="bk-booking">
            <div>
              {step === "service" && (
                <div>
                  {catalog.services.length === 0 ? (
                    <div className="bk-info-box">No services are available to book online right now.</div>
                  ) : (
                    servicesByCategory().map((group) => (
                      <section key={group.id} className="bk-category-group">
                        <h2 className="bk-category-title">{group.name}</h2>
                        <div className="bk-service-list">
                          {group.items.map((svc) => {
                            const active = svc.id === selectedServiceId;
                            const priceLabel =
                              svc.price_type === "free"
                                ? "Free"
                                : `${svc.price_type === "from" ? "From " : ""}${formatMoneyMinor(svc.price_minor, currency)}`;
                            return (
                              <div key={svc.id}>
                                <button
                                  type="button"
                                  className="bk-service-card"
                                  aria-pressed={active}
                                  onClick={() => {
                                    setSelectedServiceId(svc.id);
                                    setSelectedAddonIds([]);
                                    setSelectedSlot(null);
                                    if (catalog.soloMode && catalog.staff.length === 1) {
                                      setSelectedStaffId(catalog.staff[0].id);
                                    } else {
                                      setSelectedStaffId("any");
                                    }
                                  }}
                                >
                                  <div>
                                    <p className="bk-service-name">{svc.name}</p>
                                    {svc.description && <p className="bk-service-desc">{svc.description}</p>}
                                    <p className="bk-service-meta">{svc.duration_mins} minutes</p>
                                  </div>
                                  <span className="bk-service-price">{priceLabel}</span>
                                </button>
                                {active && svc.addons.length > 0 && (
                                  <div className="bk-addons">
                                    <p className="bk-eyebrow" style={{ marginBottom: 8 }}>
                                      Optional add-ons
                                    </p>
                                    {svc.addons.map((addon) => {
                                      const checked = selectedAddonIds.includes(addon.id);
                                      return (
                                        <div key={addon.id} className="bk-addon-row">
                                          <button
                                            type="button"
                                            className="bk-addon-toggle"
                                            aria-pressed={checked}
                                            onClick={() =>
                                              setSelectedAddonIds((prev) =>
                                                prev.includes(addon.id)
                                                  ? prev.filter((x) => x !== addon.id)
                                                  : [...prev, addon.id]
                                              )
                                            }
                                          >
                                            <span className="bk-checkbox" data-checked={checked ? "true" : "false"} aria-hidden="true">
                                              {checked && (
                                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                                  <path d="M5 13l4 4L19 7" />
                                                </svg>
                                              )}
                                            </span>
                                            <span>
                                              {addon.name}
                                              {addon.extra_duration_mins > 0 && ` (+${addon.extra_duration_mins} min)`}
                                            </span>
                                          </button>
                                          <span style={{ fontWeight: 700 }}>
                                            +{formatMoneyMinor(addon.extra_price_minor, currency)}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))
                  )}
                </div>
              )}

              {step === "datetime" && selectedService && (
                <div>
                  <section className="bk-service-bar" aria-label="Selected service">
                    <div>
                      <p className="bk-eyebrow">Your service</p>
                      <h2>{selectedService.name}</h2>
                      <p className="bk-service-meta">
                        {pricing?.totalDuration ?? selectedService.duration_mins} minutes ·{" "}
                        {selectedService.price_type === "free"
                          ? "Free"
                          : `${selectedService.price_type === "from" ? "From " : ""}${formatMoneyMinor(
                              pricing?.totalPriceMinor ?? selectedService.price_minor,
                              currency
                            )}`}
                      </p>
                    </div>
                    <button type="button" className="bk-text-btn" onClick={() => setStep("service")}>
                      Change service
                    </button>
                  </section>

                  {!catalog.soloMode && eligibleStaff.length > 1 && (
                    <section className="bk-staff" aria-labelledby="team-label">
                      <h2 className="bk-h2" id="team-label">
                        Choose a person
                      </h2>
                      <div className="bk-people" role="group" aria-labelledby="team-label">
                        <button
                          type="button"
                          className="bk-person"
                          aria-pressed={selectedStaffId === "any"}
                          onClick={() => {
                            setSelectedStaffId("any");
                            setSelectedSlot(null);
                          }}
                        >
                          <strong>Anyone</strong>
                          <span>First available</span>
                        </button>
                        {eligibleStaff.map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            className="bk-person"
                            aria-pressed={selectedStaffId === member.id}
                            onClick={() => {
                              setSelectedStaffId(member.id);
                              setSelectedSlot(null);
                            }}
                          >
                            <strong>{member.name}</strong>
                            <span>{member.role || "Team member"}</span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="bk-schedule">
                    <section aria-labelledby="day-label">
                      <h2 className="bk-h2" id="day-label">
                        Choose a day
                      </h2>
                      <div className="bk-week-nav">
                        <p className="bk-week-label" aria-live="polite">
                          {weekStart ? formatWeekRange(weekStart) : ""}
                        </p>
                        <div className="bk-week-arrows">
                          <button
                            type="button"
                            className="bk-arrow"
                            disabled={!canGoPrevWeek}
                            aria-label="Previous week"
                            onClick={() => {
                              const prev = addDaysToDateKey(weekStart, -7);
                              setWeekStart(prev < todayKey ? todayKey : prev);
                              setSelectedSlot(null);
                            }}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                              <path d="m14 6-6 6 6 6" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="bk-arrow"
                            aria-label="Next week"
                            onClick={() => {
                              setWeekStart(addDaysToDateKey(weekStart, 7));
                              setSelectedSlot(null);
                            }}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                              <path d="m10 6 6 6-6 6" />
                            </svg>
                          </button>
                        </div>
                      </div>

                      {availError ? (
                        <div className="bk-error-box">{availError}</div>
                      ) : (
                        <div className="bk-dates" role="group" aria-label="Appointment days">
                          {(availability?.days ?? []).map((day) => {
                            const isSelected = selectedDate === day.date;
                            const isFree = day.reason === "available";
                            const dayNum = Number(day.date.split("-")[2]);
                            const srLabel = `${formatDateHeading(day.date)} — ${
                              day.reason === "available"
                                ? `${day.slotCount} times available`
                                : day.reason === "full"
                                  ? "Full"
                                  : "Closed"
                            }`;
                            return (
                              <button
                                key={day.date}
                                type="button"
                                className={`bk-day ${
                                  day.reason === "available"
                                    ? "is-free"
                                    : day.reason === "full"
                                      ? "is-full"
                                      : "is-closed"
                                }`}
                                disabled={!isFree}
                                aria-pressed={isSelected}
                                aria-label={srLabel}
                                onClick={() => {
                                  setSelectedDate(day.date);
                                  setSelectedSlot(null);
                                }}
                              >
                                <span className="bk-weekday">{weekdayShort(day.date)}</span>
                                <span className="bk-num">{dayNum}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="bk-legend" aria-label="Day statuses">
                        <span>
                          <i className="bk-key" /> Available
                        </span>
                        <span>
                          <i className="bk-key is-full" /> Full
                        </span>
                        <span>
                          <i className="bk-key is-closed" /> Closed
                        </span>
                        <span>
                          <i className="bk-key is-selected" /> Selected
                        </span>
                      </div>
                      <p className="bk-zone">Times shown in {catalog.settings.timezone}</p>
                    </section>

                    <section className="bk-time-picker" aria-labelledby="time-label">
                      <h2 className="bk-h2" id="time-label">
                        Choose a time
                      </h2>
                      <p className="bk-time-date" aria-live="polite">
                        {selectedDate ? formatDateHeading(selectedDate) : "Select a day"}
                      </p>

                      {loadingAvail ? (
                        <p className="bk-service-meta">Checking free times...</p>
                      ) : (
                        <div>
                          {(
                            [
                              ["Morning", groupedSlots.morning],
                              ["Afternoon", groupedSlots.afternoon],
                              ["Evening", groupedSlots.evening],
                            ] as const
                          ).map(([label, slots]) =>
                            slots.length > 0 ? (
                              <div key={label} className="bk-period">
                                <h3>{label}</h3>
                                <div className="bk-slots">
                                  {slots.map((slot) => (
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
                              </div>
                            ) : null
                          )}
                          {groupedSlots.morning.length === 0 &&
                            groupedSlots.afternoon.length === 0 &&
                            groupedSlots.evening.length === 0 && (
                              <p className="bk-service-meta">No free times on this day. Try another day or week.</p>
                            )}
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              )}

              {step === "details" && selectedService && selectedSlot && (
                <form className="bk-form" id="booking-details-form" onSubmit={handleBookSubmit} noValidate>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h2 className="bk-h2">Your contact details</h2>
                    <button type="button" className="bk-text-btn" onClick={() => setStep("datetime")}>
                      Change time
                    </button>
                  </div>

                  {submitError && (
                    <div className="bk-error-box" role="alert">
                      <p style={{ margin: 0 }}>{submitError}</p>
                      {nearestSlots.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <p style={{ margin: "0 0 8px", color: "var(--ink)", fontWeight: 700 }}>
                            Nearest free times (your details are kept):
                          </p>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            {nearestSlots.map((slot) => (
                              <button
                                key={slot.startsAtIso}
                                type="button"
                                className="bk-slot"
                                style={{ padding: "6px 12px" }}
                                onClick={() => {
                                  setSelectedDate(slot.date);
                                  setSelectedSlot(slot);
                                  setSubmitError(null);
                                  setNearestSlots([]);
                                }}
                              >
                                {formatDateHeading(slot.date)} · {slot.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hidden spam trap (never named "website") */}
                  <div className="bk-hp" aria-hidden="true">
                    <label htmlFor="pc_hp">Leave blank</label>
                    <input
                      id="pc_hp"
                      name="pc_hp"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>

                  <div className="bk-field">
                    <label htmlFor="bk-name">Full name</label>
                    <input
                      id="bk-name"
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Alex Taylor"
                    />
                  </div>

                  <div className="bk-field">
                    <label htmlFor="bk-email">Email address</label>
                    <input
                      id="bk-email"
                      type="email"
                      required
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="alex@example.com"
                    />
                  </div>

                  <div className="bk-field">
                    <label htmlFor="bk-phone">Phone number (optional)</label>
                    <input
                      id="bk-phone"
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="07700 900000"
                    />
                  </div>

                  <div className="bk-field">
                    <label htmlFor="bk-notes">Notes for your appointment (optional)</label>
                    <textarea
                      id="bk-notes"
                      rows={3}
                      value={clientNotes}
                      onChange={(e) => setClientNotes(e.target.value)}
                      placeholder="Anything helpful for us to know beforehand"
                    />
                  </div>

                  <div className="bk-info-box">
                    <p style={{ margin: "0 0 4px", fontWeight: 700 }}>Cancellation &amp; move policy</p>
                    <p style={{ margin: 0, color: "var(--muted)" }}>
                      {catalog.settings.policy_text ||
                        `Free cancellation up to ${catalog.settings.cancel_cutoff_hours} hours before your appointment.`}
                    </p>
                  </div>
                </form>
              )}
            </div>

            <aside className="bk-summary" id="appointment-summary" aria-labelledby="summary-label">
              <h2 id="summary-label">Your appointment</h2>
              <dl>
                <div>
                  <dt>Service</dt>
                  <dd>
                    {selectedService ? selectedService.name : "Not chosen yet"}
                    {selectedService && <small>{pricing?.totalDuration ?? selectedService.duration_mins} minutes</small>}
                  </dd>
                </div>
                {!catalog.soloMode && (
                  <div>
                    <dt>Person</dt>
                    <dd>{activeStaffLabel}</dd>
                  </div>
                )}
                <div>
                  <dt>Day</dt>
                  <dd>{selectedDate && step !== "service" ? formatDateHeading(selectedDate) : "—"}</dd>
                </div>
                <div>
                  <dt>Time</dt>
                  <dd>{selectedSlot ? selectedSlot.label : "—"}</dd>
                </div>
                <div className="bk-total">
                  <dt>Total price</dt>
                  <dd>
                    {!selectedService
                      ? "—"
                      : selectedService.price_type === "free"
                        ? "Free"
                        : `${selectedService.price_type === "from" ? "From " : ""}${formatMoneyMinor(
                            pricing?.totalPriceMinor ?? 0,
                            currency
                          )}`}
                  </dd>
                </div>
              </dl>

              <div className="bk-purchase">
                <div className="bk-deposit">
                  <span>{pricing && pricing.depositAmountMinor > 0 ? "Deposit due today" : "Due today"}</span>
                  <strong>
                    {pricing && pricing.depositAmountMinor > 0
                      ? formatMoneyMinor(pricing.depositAmountMinor, currency)
                      : formatMoneyMinor(0, currency)}
                  </strong>
                  <a className="bk-summary-link" href="#appointment-summary">
                    View summary
                  </a>
                </div>

                {step === "service" && (
                  <button
                    type="button"
                    className="bk-continue"
                    disabled={!selectedService}
                    onClick={() => setStep("datetime")}
                  >
                    <span>Continue</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M4 12h15m-6-6 6 6-6 6" />
                    </svg>
                  </button>
                )}

                {step === "datetime" && (
                  <button
                    type="button"
                    className="bk-continue"
                    disabled={!selectedSlot}
                    onClick={() => setStep("details")}
                  >
                    <span>Continue</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M4 12h15m-6-6 6 6-6 6" />
                    </svg>
                  </button>
                )}

                {step === "details" && (
                  <button
                    type="submit"
                    form="booking-details-form"
                    className="bk-continue"
                    disabled={submitting || !clientName.trim() || !clientEmail.trim()}
                  >
                    <span>
                      {submitting
                        ? "Booking..."
                        : pricing && pricing.depositAmountMinor > 0
                          ? `Pay ${formatMoneyMinor(pricing.depositAmountMinor, currency)} deposit`
                          : catalog.settings.approval_mode === "manual"
                            ? "Request booking"
                            : "Confirm booking"}
                    </span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M4 12h15m-6-6 6 6-6 6" />
                    </svg>
                  </button>
                )}
              </div>

              {pricing && pricing.totalPriceMinor > pricing.depositAmountMinor && (
                <p className="bk-balance">
                  {formatMoneyMinor(pricing.totalPriceMinor - pricing.depositAmountMinor, currency)} due at your appointment.
                </p>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
