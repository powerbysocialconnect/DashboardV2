"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./owner-bookings.css";
import { OwnerCalendar, mondayOf } from "./OwnerCalendar";
import {
  OwnerAddBookingPanel,
  OwnerBlockDetailsPanel,
  OwnerBlockPanel,
  OwnerBookingPanel,
} from "./OwnerBookingPanel";
import { countLabel, ObIcon, OwnerPageHead } from "./OwnerBookingParts";
import { OwnerServiceEditor, OwnerServicesTab } from "./OwnerServices";
import { OwnerTeamEditor, OwnerTeamList } from "./OwnerTeam";
import { OwnerClientList, OwnerClientProfile } from "./OwnerClients";
import { OwnerRules } from "./OwnerRules";
import { BookingsAddonEnded, type BookingsAddonProps } from "./BookingsAddonOffer";
import {
  OwnerConfirmDialog,
  type MenuOption,
} from "./OwnerControls";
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
import { addDaysToDateKey, getLocalDateParts, localDateMinuteToUtcMs } from "@/lib/bookings/timezone";

type TabKey = "calendar" | "services" | "team" | "clients" | "rules";

export interface StaffWithSchedule extends BookingStaff {
  services?: Array<{ service_id: string; price_minor_override: number | null; duration_mins_override: number | null }>;
  hours?: Array<{ day_of_week: number; start_minute: number; end_minute: number }>;
  overrides?: Array<{
    override_date: string;
    kind: "day_off" | "extra_hours";
    start_minute: number | null;
    end_minute: number | null;
    note: string;
  }>;
}

export interface ServiceWithMeta extends BookingService {
  staff_overrides?: Array<{
    staff_id: string;
    price_minor_override: number | null;
    duration_mins_override: number | null;
  }>;
}

export interface ServiceEditorDraft {
  id: string | null;
  name: string;
  category_id: string;
  description: string;
  image_url: string;
  duration_mins: number;
  price_type: "fixed" | "from" | "free";
  price_pounds: string;
  buffer_before_mins: number;
  buffer_after_mins: number;
  is_active: boolean;
  sort_order: number;
  addons: Array<{ name: string; extra_duration_mins: number; extra_price_pounds: string; is_active: boolean }>;
  staff_overrides: Array<{
    staff_id: string;
    staff_name: string;
    enabled: boolean;
    price_pounds: string;
    duration_mins: string;
  }>;
}

export interface StaffEditorDraft {
  id: string | null;
  name: string;
  role: string;
  bio: string;
  avatar_url: string;
  email: string;
  is_active: boolean;
  service_ids: string[];
  /** Multiple shift intervals per day_of_week (0..6) = unlimited breaks per day */
  shiftsByDay: Record<number, Array<{ start_minute: number; end_minute: number }>>;
  overrides: Array<{
    override_date: string;
    kind: "day_off" | "extra_hours";
    start_minute: number | null;
    end_minute: number | null;
    note: string;
  }>;
}

export type AskConfirm = (opts: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}) => void;

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon -> Sun

function defaultShiftsByDay(): Record<number, Array<{ start_minute: number; end_minute: number }>> {
  return {
    0: [],
    1: [{ start_minute: 540, end_minute: 780 }, { start_minute: 840, end_minute: 1020 }],
    2: [{ start_minute: 540, end_minute: 780 }, { start_minute: 840, end_minute: 1020 }],
    3: [{ start_minute: 540, end_minute: 780 }, { start_minute: 840, end_minute: 1020 }],
    4: [{ start_minute: 540, end_minute: 780 }, { start_minute: 840, end_minute: 1020 }],
    5: [{ start_minute: 540, end_minute: 780 }, { start_minute: 840, end_minute: 1020 }],
    6: [{ start_minute: 540, end_minute: 960 }],
  };
}

/** `ended`: the add-on is off. What exists stays manageable, and nothing new can be added. */
export function OwnerBookingsWorkspace({ ended, stripeReturn }: { ended?: BookingsAddonProps; stripeReturn?: string }) {
  const [tab, setTab] = useState<TabKey>(stripeReturn && !ended ? "rules" : "calendar");
  const [tabVisit, setTabVisit] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(stripeReturn && stripeReturn !== "connected" ? "Stripe is not connected yet. Choose Connect Stripe to continue." : null);
  const [notice, setNotice] = useState<string | null>(stripeReturn === "connected" ? "Stripe is connected. Clients can pay when they book." : null);

  const [storeInfo, setStoreInfo] = useState<{ id: string; name: string; subdomain: string; stripeConnected: boolean } | null>(null);
  const [settings, setSettings] = useState<BookingSettings | null>(null);
  const [businessHours, setBusinessHours] = useState<BookingBusinessHour[]>([]);
  const [closures, setClosures] = useState<BookingBusinessClosure[]>([]);
  const [affectedByClosure, setAffectedByClosure] = useState<Record<string, any[]>>({});
  const [categories, setCategories] = useState<BookingServiceCategory[]>([]);
  const [services, setServices] = useState<ServiceWithMeta[]>([]);
  const [staff, setStaff] = useState<StaffWithSchedule[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [blocks, setBlocks] = useState<BookingTimeBlock[]>([]);
  const [clients, setClients] = useState<Array<any>>([]);

  // Confirm modal state
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Calendar & Booking Panel state
  const [calView, setCalView] = useState<"day" | "week">("day");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<BookingEventRecord[]>([]);
  const [selectedRefunds, setSelectedRefunds] = useState<BookingRefundRecord[]>([]);
  const [drawerNotes, setDrawerNotes] = useState("");
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<BookingTimeBlock | null>(null);
  const [teamFilter, setTeamFilter] = useState("all");

  // Add manual booking & block modals
  const [showAddBooking, setShowAddBooking] = useState(false);
  const [newBookingForm, setNewBookingForm] = useState({
    service_id: "",
    staff_id: "",
    date: "",
    start_minute: "600",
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
    start_minute: "720",
    end_minute: "780",
    title: "",
  });

  // Services tab state
  const [serviceDraft, setServiceDraft] = useState<ServiceEditorDraft | null>(null);


  // Team tab state
  const [staffDraft, setStaffDraft] = useState<StaffEditorDraft | null>(null);

  // Clients tab state
  const [activeClientProfile, setActiveClientProfile] = useState<{
    client: any;
    bookings: BookingRecord[];
  } | null>(null);
  const [clientEditForm, setClientEditForm] = useState({ name: "", email: "", phone: "", private_notes: "" });
  const [deleteBlockedBookings, setDeleteBlockedBookings] = useState<any[]>([]);

  // Rules & hours tab state

  const loadAll = useCallback(async () => {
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
        throw new Error(setBody.error || "Could not load bookings. Please try again.");
      }

      setStoreInfo(setBody.store);
      setSettings(setBody.settings);
      setBusinessHours(setBody.business_hours ?? []);
      setClosures(setBody.closures ?? []);
      setAffectedByClosure(setBody.affectedByClosure ?? {});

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
    const startKey = calView === "week" ? mondayOf(selectedDate) : selectedDate;
    const endKey = calView === "week" ? addDaysToDateKey(startKey, 6) : selectedDate;
    const fromIso = new Date(Date.parse(`${startKey}T00:00:00Z`) - 24 * 3600_000).toISOString();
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

  const activeStaff = useMemo(() => staff.filter((s) => s.is_active), [staff]);
  const tz = settings?.timezone || "Europe/London";
  const currency = settings?.currency || "GBP";

  async function openBookingById(bookingId: string): Promise<BookingRecord | null> {
    setError(null);
    const res = await fetch(`/api/dashboard/bookings/${bookingId}`, { cache: "no-store" });
    if (!res.ok) {
      setError("Could not load booking details.");
      return null;
    }
    const body = await res.json();
    const b = body.booking as BookingRecord;
    setSelectedBooking(b);
    setSelectedEvents(body.events ?? []);
    setSelectedRefunds(body.refunds ?? []);
    setDrawerNotes(b.private_notes ?? "");
    return b;
  }

  async function runBookingAction(payload: Record<string, unknown>): Promise<boolean> {
    if (!selectedBooking) return false;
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
      if (!res.ok) throw new Error(body.error || "Could not update booking.");
      await loadCalendarRange();
      await openBookingById(selectedBooking.id);
      if (body.refundWarning) {
        setError(body.refundWarning);
      } else {
        setNotice("Booking updated.");
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update booking.");
      return false;
    } finally {
      setDrawerBusy(false);
    }
  }

  function askConfirm(opts: {
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  }) {
    setConfirmState({ open: true, ...opts });
  }

  // --- Services editor helpers ---
  function openServiceEditor(svc: ServiceWithMeta | null) {
    const existingOverrides = new Map((svc?.staff_overrides ?? []).map((o) => [o.staff_id, o]));
    setServiceDraft({
      id: svc?.id ?? null,
      name: svc?.name ?? "",
      category_id: svc?.category_id ?? "",
      description: svc?.description ?? "",
      image_url: svc?.image_url ?? "",
      duration_mins: svc?.duration_mins ?? 60,
      price_type: svc?.price_type ?? "fixed",
      price_pounds: svc ? String((svc.price_minor / 100).toFixed(svc.price_minor % 100 === 0 ? 0 : 2)) : "45",
      buffer_before_mins: svc?.buffer_before_mins ?? 0,
      buffer_after_mins: svc?.buffer_after_mins ?? 10,
      is_active: svc?.is_active ?? true,
      sort_order: svc?.sort_order ?? services.length,
      addons: (svc?.addons ?? []).map((a) => ({
        name: a.name,
        extra_duration_mins: a.extra_duration_mins,
        extra_price_pounds: String((a.extra_price_minor / 100).toFixed(a.extra_price_minor % 100 === 0 ? 0 : 2)),
        is_active: a.is_active,
      })),
      staff_overrides: staff.map((m) => {
        const ov = existingOverrides.get(m.id);
        return {
          staff_id: m.id,
          staff_name: m.name,
          enabled: svc ? Boolean(ov) : true,
          price_pounds:
            ov?.price_minor_override != null ? String((ov.price_minor_override / 100).toFixed(2).replace(/\.00$/, "")) : "",
          duration_mins: ov?.duration_mins_override != null ? String(ov.duration_mins_override) : "",
        };
      }),
    });
  }

  async function saveServiceDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!serviceDraft) return;
    setError(null);
    setNotice(null);

    const priceMinor =
      serviceDraft.price_type === "free" ? 0 : Math.max(0, Math.round(Number(serviceDraft.price_pounds || "0") * 100));
    const addonsPayload = serviceDraft.addons
      .filter((a) => a.name.trim())
      .map((a) => ({
        name: a.name.trim(),
        extra_duration_mins: Math.max(0, Number(a.extra_duration_mins) || 0),
        extra_price_minor: Math.max(0, Math.round(Number(a.extra_price_pounds || "0") * 100)),
        is_active: a.is_active,
      }));
    const staffOverridesPayload = serviceDraft.staff_overrides.map((o) => ({
      staff_id: o.staff_id,
      enabled: o.enabled,
      price_minor_override:
        o.price_pounds.trim() === "" ? null : Math.max(0, Math.round(Number(o.price_pounds) * 100)),
      duration_mins_override:
        o.duration_mins.trim() === "" ? null : Math.max(5, Math.min(720, Number(o.duration_mins))),
    }));

    if (serviceDraft.id) {
      const res = await fetch(`/api/dashboard/bookings/services/${serviceDraft.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: serviceDraft.name,
          category_id: serviceDraft.category_id || null,
          description: serviceDraft.description,
          image_url: serviceDraft.image_url.trim() || null,
          duration_mins: Number(serviceDraft.duration_mins),
          price_type: serviceDraft.price_type,
          price_minor: priceMinor,
          buffer_before_mins: Number(serviceDraft.buffer_before_mins),
          buffer_after_mins: Number(serviceDraft.buffer_after_mins),
          is_active: serviceDraft.is_active,
          sort_order: serviceDraft.sort_order,
          addons: addonsPayload,
          staff_overrides: staffOverridesPayload,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || "Could not save service.");
        return;
      }
      setNotice("Service saved.");
    } else {
      const res = await fetch("/api/dashboard/bookings/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: serviceDraft.name,
          category_id: serviceDraft.category_id || null,
          description: serviceDraft.description,
          image_url: serviceDraft.image_url.trim() || null,
          duration_mins: Number(serviceDraft.duration_mins),
          price_type: serviceDraft.price_type,
          price_minor: priceMinor,
          buffer_before_mins: Number(serviceDraft.buffer_before_mins),
          buffer_after_mins: Number(serviceDraft.buffer_after_mins),
          is_active: serviceDraft.is_active,
          sort_order: serviceDraft.sort_order,
          addons: addonsPayload,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || "Could not create service.");
        return;
      }
      // Also apply per-person overrides if staff exist
      if (body.service?.id && staffOverridesPayload.length > 0) {
        const mapRes = await fetch(`/api/dashboard/bookings/services/${body.service.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ staff_overrides: staffOverridesPayload }),
        });
        if (!mapRes.ok) {
          setError("Service created, but team assignments could not be saved.");
          await loadAll();
          return;
        }
      }
      setNotice("Service added.");
    }
    setServiceDraft(null);
    await loadAll();
  }

  // --- Team editor helpers ---
  function openStaffEditor(member: StaffWithSchedule | null) {
    const shiftsByDay: Record<number, Array<{ start_minute: number; end_minute: number }>> = {
      0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [],
    };
    if (member) {
      for (const h of member.hours ?? []) {
        shiftsByDay[h.day_of_week] = [
          ...(shiftsByDay[h.day_of_week] ?? []),
          { start_minute: h.start_minute, end_minute: h.end_minute },
        ];
      }
    } else {
      Object.assign(shiftsByDay, defaultShiftsByDay());
    }

    setStaffDraft({
      id: member?.id ?? null,
      name: member?.name ?? "",
      role: member?.role ?? "",
      bio: member?.bio ?? "",
      avatar_url: member?.avatar_url ?? "",
      email: member?.email ?? "",
      is_active: member?.is_active ?? true,
      service_ids: member ? (member.services ?? []).map((s) => s.service_id) : services.map((s) => s.id),
      shiftsByDay,
      overrides: (member?.overrides ?? []).map((o) => ({ ...o })),
    });
  }

  async function saveStaffDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!staffDraft) return;
    setError(null);
    setNotice(null);

    const hoursFlat: Array<{ day_of_week: number; start_minute: number; end_minute: number }> = [];
    for (const dow of DAY_ORDER) {
      const list = [...(staffDraft.shiftsByDay[dow] ?? [])].sort((a, b) => a.start_minute - b.start_minute);
      for (let i = 0; i < list.length; i++) {
        if (list[i].end_minute <= list[i].start_minute) {
          setError(`${DAY_NAMES[dow]}: shift end time must be after start time.`);
          return;
        }
        if (i > 0 && list[i].start_minute < list[i - 1].end_minute) {
          setError(`${DAY_NAMES[dow]}: working shifts cannot overlap.`);
          return;
        }
        hoursFlat.push({ day_of_week: dow, ...list[i] });
      }
    }

    const payload = {
      name: staffDraft.name,
      role: staffDraft.role,
      bio: staffDraft.bio,
      avatar_url: staffDraft.avatar_url.trim() || null,
      email: staffDraft.email.trim() || null,
      is_active: staffDraft.is_active,
      services: staffDraft.service_ids.map((service_id) => ({ service_id })),
      hours: hoursFlat,
      overrides: staffDraft.overrides,
    };

    const url = staffDraft.id ? `/api/dashboard/bookings/staff/${staffDraft.id}` : "/api/dashboard/bookings/staff";
    const res = await fetch(url, {
      method: staffDraft.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not save team member.");
      return;
    }
    setStaffDraft(null);
    setNotice(
      body.affectedFutureBookings > 0
        ? `Team member saved. They still have ${countLabel(body.affectedFutureBookings, "upcoming booking")} on the calendar.`
        : "Team member saved."
    );
    await loadAll();
  }

  // --- Client profile helpers ---
  async function openClientProfile(clientId: string) {
    setError(null);
    setDeleteBlockedBookings([]);
    const res = await fetch(`/api/dashboard/bookings/clients/${clientId}`, { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not load client profile.");
      return;
    }
    setActiveClientProfile(body);
    setClientEditForm({
      name: body.client.name ?? "",
      email: body.client.email ?? "",
      phone: body.client.phone ?? "",
      private_notes: body.client.private_notes ?? "",
    });
  }

  async function saveClientProfile(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    if (!activeClientProfile) return false;
    setError(null);
    const res = await fetch(`/api/dashboard/bookings/clients/${activeClientProfile.client.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: clientEditForm.name,
        email: clientEditForm.email.trim() || null,
        phone: clientEditForm.phone,
        private_notes: clientEditForm.private_notes,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not save client details.");
      return false;
    }
    setNotice("Client profile saved.");
    await openClientProfile(activeClientProfile.client.id);
    await loadAll();
    return true;
  }

  // --- Manual booking & block handlers ---
  async function handleAddManualBooking(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const mins = Number(newBookingForm.start_minute);
    const res = await fetch("/api/dashboard/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: newBookingForm.service_id,
        staff_id: newBookingForm.staff_id,
        starts_at: new Date(localDateMinuteToUtcMs(newBookingForm.date, mins, tz).utcMs).toISOString(),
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
    const sMin = Number(newBlockForm.start_minute);
    const eMin = Number(newBlockForm.end_minute);
    if (eMin <= sMin) {
      setError("Block end time must be after start time.");
      return;
    }
    const res = await fetch("/api/dashboard/bookings/blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staff_id: newBlockForm.staff_id,
        starts_at: new Date(localDateMinuteToUtcMs(newBlockForm.date, sMin, tz).utcMs).toISOString(),
        ends_at: new Date(localDateMinuteToUtcMs(newBlockForm.date, eMin, tz).utcMs).toISOString(),
        title: newBlockForm.title.trim() || undefined,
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

  function closePanels() {
    setSelectedBooking(null);
    setSelectedBlock(null);
    setShowAddBooking(false);
    setShowAddBlock(false);
    setError(null);
  }

  function openAddBooking() {
    closePanels();
    const staffId = teamFilter !== "all" ? teamFilter : newBookingForm.staff_id;
    setNewBookingForm((f) => ({ ...f, date: selectedDate, staff_id: staffId }));
    setShowAddBooking(true);
  }

  function openAddBlock() {
    closePanels();
    const staffId = teamFilter !== "all" ? teamFilter : newBlockForm.staff_id;
    setNewBlockForm((f) => ({ ...f, date: selectedDate, staff_id: staffId, title: "" }));
    setShowAddBlock(true);
  }

  async function removeBlock(blockId: string) {
    setError(null);
    const res = await fetch(`/api/dashboard/bookings/blocks/${blockId}`, { method: "DELETE" });
    if (!res.ok) {
      setError("Could not remove blocked time.");
      return;
    }
    setSelectedBlock(null);
    setNotice("Blocked time removed.");
    await loadCalendarRange();
  }

  // --- Rules & hours save (NO silent mutation of move notice!) ---
  const moveNoticeInvalid =
    Boolean(settings) && settings!.reschedule_cutoff_hours < settings!.cancel_cutoff_hours;

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    if (moveNoticeInvalid) {
      setError("Move notice must be at least as long as the free cancel notice.");
      return;
    }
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
    setAffectedByClosure(body.affectedByClosure ?? {});
    setNotice("Rules and opening hours saved.");
  }

  if (loading) {
    return (
      <div className="ob-root" style={{ padding: 24 }}>
        <p style={{ color: "var(--ob-muted)" }}>Loading bookings…</p>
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

  const categoryOptions: MenuOption[] = [
    { value: "", label: "No category" },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ];
  const serviceOptions: MenuOption[] = services.map((s) => ({
    value: s.id,
    label: `${s.name} (${s.duration_mins} min)`,
  }));
  const staffOptions: MenuOption[] = activeStaff.map((m) => ({
    value: m.id,
    label: m.name,
  }));

  const panelOpen = Boolean(selectedBooking || selectedBlock || showAddBooking || showAddBlock);
  const siteLine = `${storeInfo?.name ?? ""}${ended || settings?.enabled ? "" : " · Online bookings are paused"}`;
  const today = getLocalDateParts(Date.now(), tz).dateKey;

  async function showBookingOnCalendar(bookingId: string) {
    const booking = await openBookingById(bookingId);
    if (!booking) return;
    setSelectedDate(getLocalDateParts(Date.parse(booking.starts_at), tz).dateKey);
    setActiveClientProfile(null);
    setNotice(null);
    setTab("calendar");
  }

  async function setStaffActive(member: StaffWithSchedule, isActive: boolean) {
    setError(null);
    const res = await fetch(`/api/dashboard/bookings/staff/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: isActive }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Could not update team member.");
      return;
    }
    const left = body.affectedFutureBookings ?? 0;
    setNotice(
      left > 0
        ? `Updated. ${member.name} still has ${countLabel(left, "upcoming booking")}.`
        : isActive
          ? `${member.name} can be booked again.`
          : `${member.name} is hidden from your booking page.`
    );
    await loadAll();
  }

  function confirmDeleteClient() {
    if (!activeClientProfile) return;
    const { client } = activeClientProfile;
    askConfirm({
      title: `Delete ${client.name}'s personal details?`,
      description:
        "This permanently removes their name, email, phone and notes from your website. Past paid records keep only the payment amounts.",
      confirmLabel: "Delete client",
      danger: true,
      onConfirm: async () => {
        const res = await fetch(`/api/dashboard/bookings/clients/${client.id}`, { method: "DELETE" });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (Array.isArray(body.upcomingBookings)) setDeleteBlockedBookings(body.upcomingBookings);
          throw new Error(body.error || "Could not delete client.");
        }
        setActiveClientProfile(null);
        setNotice("Client details deleted.");
        await loadAll();
      },
    });
  }

  function openTab(key: TabKey) {
    setTab(key);
    setTabVisit((visit) => visit + 1);
    setServiceDraft(null);
    setStaffDraft(null);
    setActiveClientProfile(null);
    closePanels();
    setNotice(null);
  }

  return (
    <div className="ob-root">
      <div className="ob-tabs" role="tablist" aria-label="Bookings sections">
        {(
          [
            ["calendar", "Calendar"],
            ["services", "Services"],
            ["team", "Team"],
            ["clients", "Clients"],
            ["rules", "Rules & hours"],
          ] as const
        ).filter(([key]) => !ended || key === "calendar" || key === "clients").map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            className="ob-tab"
            aria-selected={tab === key}
            onClick={() => openTab(key)}
          >
            {label}
          </button>
        ))}
        {!ended && storeInfo?.subdomain && (
          <a href={`/store/${storeInfo.subdomain}/book`} target="_blank" rel="noreferrer" className="ob-tab-link">
            View booking page
          </a>
        )}
      </div>

      {ended && <BookingsAddonEnded {...ended} />}
      {notice && <div className="ob-notice" role="status">{notice}</div>}
      {error && !panelOpen && <div className="ob-error" role="alert">{error}</div>}

      {tab === "calendar" && (
        <OwnerPageHead title="Calendar" intro="Appointments and availability" site={siteLine} actionsBeside>
          {!ended && activeStaff.length > 0 && (
            <>
              <button type="button" className="ob-btn-secondary" onClick={openAddBlock}>
                Block time
              </button>
              <button type="button" className="ob-btn" onClick={openAddBooking}>
                <ObIcon name="plus" />
                Add booking
              </button>
            </>
          )}
        </OwnerPageHead>
      )}

      {/* ================================================================= */}
      {/* TAB 1: CALENDAR (Screens 07 & 08)                                 */}
      {/* ================================================================= */}
      {tab === "calendar" && (
        <div className={`ob-cal-layout${panelOpen ? " has-panel" : ""}`}>
          {activeStaff.length === 0 && !ended ? (
            <div className="ob-card ob-empty">
              <strong>No one to book yet</strong>
              <p>Add yourself or a team member to start taking appointments.</p>
              <button
                type="button"
                className="ob-btn"
                onClick={() => {
                  setTab("team");
                  openStaffEditor(null);
                }}
              >
                <ObIcon name="plus" />
                Add team member
              </button>
            </div>
          ) : (
            <OwnerCalendar
              view={calView}
              date={selectedDate}
              tz={tz}
              staff={staff}
              bookings={bookings}
              blocks={blocks}
              businessHours={businessHours}
              closures={closures}
              teamFilter={teamFilter}
              selectedId={selectedBooking?.id ?? selectedBlock?.id ?? null}
              compact={panelOpen}
              onView={setCalView}
              onDate={setSelectedDate}
              onTeamFilter={setTeamFilter}
              onOpenBooking={(id) => {
                closePanels();
                openBookingById(id);
              }}
              onOpenBlock={(block) => {
                closePanels();
                setSelectedBlock(block);
              }}
            />
          )}
          {selectedBooking && (
            <OwnerBookingPanel
              key={`${selectedBooking.id}-${selectedBooking.starts_at}-${selectedBooking.ends_at}`}
              booking={selectedBooking}
              events={selectedEvents}
              refunds={selectedRefunds}
              tz={tz}
              staffOptions={staffOptions}
              solo={activeStaff.length <= 1}
              busy={drawerBusy}
              error={error}
              notes={drawerNotes}
              onNotes={setDrawerNotes}
              onAction={runBookingAction}
              onConfirm={askConfirm}
              onClose={closePanels}
            />
          )}
          {selectedBlock && (
            <OwnerBlockDetailsPanel
              block={selectedBlock}
              staffName={staff.find((s) => s.id === selectedBlock.staff_id)?.name ?? ""}
              tz={tz}
              error={error}
              onRemove={() => removeBlock(selectedBlock.id)}
              onClose={closePanels}
            />
          )}
          {showAddBooking && (
            <OwnerAddBookingPanel
              form={newBookingForm}
              onForm={setNewBookingForm}
              serviceOptions={serviceOptions}
              staffOptions={staffOptions}
              solo={activeStaff.length <= 1}
              error={error}
              onSubmit={handleAddManualBooking}
              onClose={closePanels}
            />
          )}
          {showAddBlock && (
            <OwnerBlockPanel
              form={newBlockForm}
              onForm={setNewBlockForm}
              staffOptions={staffOptions}
              solo={activeStaff.length <= 1}
              error={error}
              onSubmit={handleAddBlock}
              onClose={closePanels}
            />
          )}
        </div>
      )}

      {tab === "services" &&
        (serviceDraft ? (
          <OwnerServiceEditor
            draft={serviceDraft}
            onDraft={setServiceDraft}
            categoryOptions={categoryOptions}
            currency={currency}
            storeId={storeInfo?.id}
            onSubmit={saveServiceDraft}
            onDiscard={() => {
              setServiceDraft(null);
              setError(null);
            }}
          />
        ) : (
          <OwnerServicesTab
            key={tabVisit}
            services={services}
            categories={categories}
            site={siteLine}
            currency={currency}
            onEdit={openServiceEditor}
            onError={setError}
            onNotice={setNotice}
            onConfirm={askConfirm}
            reload={loadAll}
          />
        ))}

      {tab === "team" &&
        (staffDraft ? (
          <OwnerTeamEditor
            draft={staffDraft}
            onDraft={setStaffDraft}
            services={services}
            tz={tz}
            today={today}
            storeId={storeInfo?.id}
            onSubmit={saveStaffDraft}
            onDiscard={() => {
              setStaffDraft(null);
              setError(null);
            }}
            onError={setError}
          />
        ) : (
          <OwnerTeamList staff={staff} site={siteLine} onEdit={openStaffEditor} onSetActive={setStaffActive} />
        ))}

      {tab === "clients" &&
        (activeClientProfile ? (
          <OwnerClientProfile
            key={activeClientProfile.client.id}
            client={activeClientProfile.client}
            bookings={activeClientProfile.bookings}
            form={clientEditForm}
            onForm={setClientEditForm}
            tz={tz}
            blockedBookings={deleteBlockedBookings}
            onSave={saveClientProfile}
            onDelete={confirmDeleteClient}
            onOpenBooking={showBookingOnCalendar}
            onBack={() => {
              setActiveClientProfile(null);
              setError(null);
            }}
          />
        ) : (
          <OwnerClientList clients={clients} site={siteLine} tz={tz} onOpen={openClientProfile} />
        ))}

      {tab === "rules" && settings && (
        <OwnerRules
          settings={settings}
          onSettings={setSettings}
          businessHours={businessHours}
          onBusinessHours={setBusinessHours}
          storeId={storeInfo?.id}
          stripeConnected={storeInfo?.stripeConnected ?? false}
          closures={closures}
          onClosures={setClosures}
          affectedByClosure={affectedByClosure}
          site={siteLine}
          today={today}
          onSubmit={handleSaveSettings}
          onDiscard={loadAll}
          onOpenBooking={showBookingOnCalendar}
          onError={setError}
        />
      )}

      {/* STYLED CONFIRMATION DIALOG (replaces any one-click destructive action) */}
      {confirmState && (
        <OwnerConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          busy={confirmBusy}
          onCancel={() => setConfirmState(null)}
          onConfirm={async () => {
            setConfirmBusy(true);
            try {
              await confirmState.onConfirm();
              setConfirmState(null);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Action failed.");
              setConfirmState(null);
            } finally {
              setConfirmBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}
