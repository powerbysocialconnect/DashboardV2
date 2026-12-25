"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./owner-bookings.css";
import {
  formatHumanDate,
  HALF_HOUR_OPTIONS,
  OwnerConfirmDialog,
  OwnerDatePicker,
  OwnerMenuSelect,
  OwnerPhotoUpload,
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
import { formatMoneyMinor, shouldShowRefundOwedBanner } from "@/lib/bookings/rules";
import { addDaysToDateKey, getLocalDateParts, pad2 } from "@/lib/bookings/timezone";

type TabKey = "calendar" | "services" | "team" | "clients" | "rules";

interface StaffWithSchedule extends BookingStaff {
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

interface ServiceWithMeta extends BookingService {
  staff_overrides?: Array<{
    staff_id: string;
    price_minor_override: number | null;
    duration_mins_override: number | null;
  }>;
}

interface ServiceEditorDraft {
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

interface StaffEditorDraft {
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

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon -> Sun

const TIMEZONE_OPTIONS: MenuOption[] = [
  { value: "Europe/London", label: "Europe/London (UK)" },
  { value: "Europe/Dublin", label: "Europe/Dublin" },
  { value: "Europe/Warsaw", label: "Europe/Warsaw" },
  { value: "Europe/Paris", label: "Europe/Paris" },
  { value: "America/New_York", label: "America/New_York" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles" },
  { value: "Australia/Sydney", label: "Australia/Sydney" },
];

const STEP_OPTIONS: MenuOption[] = [5, 10, 15, 20, 30, 60].map((v) => ({
  value: String(v),
  label: `Every ${v} minutes`,
}));

const APPROVAL_OPTIONS: MenuOption[] = [
  { value: "instant", label: "Instant confirmation" },
  { value: "manual", label: "Approve each request first" },
];

const DEPOSIT_OPTIONS: MenuOption[] = [
  { value: "none", label: "No deposit" },
  { value: "fixed", label: "Fixed amount" },
  { value: "percent", label: "Percentage of price" },
  { value: "full", label: "Full payment upfront" },
];

const PRICE_TYPE_OPTIONS: MenuOption[] = [
  { value: "fixed", label: "Fixed price" },
  { value: "from", label: "From price" },
  { value: "free", label: "Free" },
];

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

export function OwnerBookingsWorkspace() {
  const [tab, setTab] = useState<TabKey>("calendar");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
  const [clientQuery, setClientQuery] = useState("");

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
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<BookingEventRecord[]>([]);
  const [selectedRefunds, setSelectedRefunds] = useState<BookingRefundRecord[]>([]);
  const [drawerNotes, setDrawerNotes] = useState("");
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [rescheduleDraft, setRescheduleDraft] = useState({ date: "", start_minute: "600", staff_id: "" });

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
    title: "Lunch break",
  });

  // Services tab state
  const [serviceDraft, setServiceDraft] = useState<ServiceEditorDraft | null>(null);
  const [newCatName, setNewCatName] = useState("");
  const [editingCat, setEditingCat] = useState<{ id: string; name: string } | null>(null);

  // Team tab state
  const [staffDraft, setStaffDraft] = useState<StaffEditorDraft | null>(null);
  const [overrideDraft, setOverrideDraft] = useState<{
    kind: "day_off" | "extra_hours";
    override_date: string;
    start_minute: string;
    end_minute: string;
    note: string;
  } | null>(null);

  // Clients tab state
  const [activeClientProfile, setActiveClientProfile] = useState<{
    client: any;
    bookings: BookingRecord[];
  } | null>(null);
  const [clientEditForm, setClientEditForm] = useState({ name: "", email: "", phone: "", private_notes: "" });
  const [deleteBlockedBookings, setDeleteBlockedBookings] = useState<any[]>([]);

  // Rules & hours tab state
  const [rulesSubTab, setRulesSubTab] = useState<"rules" | "hours">("rules");
  const [closureDraft, setClosureDraft] = useState<{
    originalDate: string | null;
    closure_date: string;
    reason: string;
  } | null>(null);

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

  const activeStaff = useMemo(() => staff.filter((s) => s.is_active), [staff]);
  const tz = settings?.timezone || "Europe/London";
  const currency = settings?.currency || "GBP";

  async function openBookingById(bookingId: string) {
    setError(null);
    setShowRescheduleForm(false);
    const res = await fetch(`/api/dashboard/bookings/${bookingId}`, { cache: "no-store" });
    if (!res.ok) {
      setError("Could not load booking details.");
      return;
    }
    const body = await res.json();
    const b = body.booking as BookingRecord;
    setSelectedBooking(b);
    setSelectedEvents(body.events ?? []);
    setSelectedRefunds(body.refunds ?? []);
    setDrawerNotes(b.private_notes ?? "");
    const parts = getLocalDateParts(Date.parse(b.starts_at), tz);
    setRescheduleDraft({
      date: parts.dateKey,
      start_minute: String(Math.floor(parts.minuteOfDay / 30) * 30),
      staff_id: b.staff_id,
    });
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
      if (!res.ok) throw new Error(body.error || "Could not update booking.");
      await loadCalendarRange();
      await openBookingById(selectedBooking.id);
      if (body.refundWarning) {
        setError(body.refundWarning);
      } else {
        setNotice("Booking updated.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update booking.");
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

  async function reorderService(index: number, delta: -1 | 1) {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= services.length) return;
    const a = services[index];
    const b = services[targetIdx];
    const [r1, r2] = await Promise.all([
      fetch(`/api/dashboard/bookings/services/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sort_order: targetIdx }),
      }),
      fetch(`/api/dashboard/bookings/services/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sort_order: index }),
      }),
    ]);
    if (!r1.ok || !r2.ok) {
      setError("Could not reorder services.");
      return;
    }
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
    setOverrideDraft(null);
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
        ? `Team member saved. Note: they still have ${body.affectedFutureBookings} upcoming booking(s) on the calendar.`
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

  async function saveClientProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activeClientProfile) return;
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
      return;
    }
    setNotice("Client profile saved.");
    await openClientProfile(activeClientProfile.client.id);
    await loadAll();
  }

  // --- Manual booking & block handlers ---
  async function handleAddManualBooking(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const mins = Number(newBookingForm.start_minute);
    const hh = pad2(Math.floor(mins / 60));
    const mm = pad2(mins % 60);
    const res = await fetch("/api/dashboard/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: newBookingForm.service_id,
        staff_id: newBookingForm.staff_id,
        starts_at: new Date(`${newBookingForm.date}T${hh}:${mm}:00Z`).toISOString(),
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
        starts_at: new Date(`${newBlockForm.date}T${pad2(Math.floor(sMin / 60))}:${pad2(sMin % 60)}:00Z`).toISOString(),
        ends_at: new Date(`${newBlockForm.date}T${pad2(Math.floor(eMin / 60))}:${pad2(eMin % 60)}:00Z`).toISOString(),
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

      {notice && <div className="ob-notice" role="status">{notice}</div>}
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
            onClick={() => {
              setTab(key);
              setServiceDraft(null);
              setStaffDraft(null);
              setActiveClientProfile(null);
              setError(null);
              setNotice(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: CALENDAR (Screens 07 & 08)                                 */}
      {/* ================================================================= */}
      {tab === "calendar" && (
        <div>
          <div className="ob-toolbar">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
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
              <div style={{ width: 200 }}>
                <OwnerDatePicker value={selectedDate} onChange={setSelectedDate} ariaLabel="Calendar date" />
              </div>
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
            <>
              {/* Desktop multi-column staff calendar */}
              <div className="ob-calendar-desktop">
                {visibleDays.map((dayKey) => {
                  const dayBookings = bookings.filter(
                    (b) => getLocalDateParts(Date.parse(b.starts_at), tz).dateKey === dayKey
                  );
                  const dayBlocks = blocks.filter(
                    (bl) => getLocalDateParts(Date.parse(bl.starts_at), tz).dateKey === dayKey
                  );
                  return (
                    <div key={dayKey} style={{ marginBottom: 16 }}>
                      {calView === "week" && (
                        <h3 style={{ fontSize: 13, fontWeight: 680, margin: "0 0 8px", color: "var(--ob-muted)" }}>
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
                                    onClick={() => openBookingById(b.id)}
                                  >
                                    <div style={{ fontWeight: 680, fontSize: 11 }}>
                                      {formatTimeRange(b.starts_at, b.ends_at, tz)} · {b.status.replace("_", " ")}
                                    </div>
                                    <div style={{ fontWeight: 650, marginTop: 2 }}>{b.client_name_snapshot}</div>
                                    <div style={{ fontSize: 11, opacity: 0.85 }}>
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
                                        const res = await fetch(`/api/dashboard/bookings/blocks/${bl.id}`, { method: "DELETE" });
                                        if (!res.ok) {
                                          setError("Could not remove blocked time.");
                                          return;
                                        }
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
                })}
              </div>

              {/* Mobile dated agenda list (390px) */}
              <div className="ob-agenda">
                {visibleDays.map((dayKey) => {
                  const dayBookings = bookings.filter(
                    (b) => getLocalDateParts(Date.parse(b.starts_at), tz).dateKey === dayKey
                  );
                  return (
                    <div key={dayKey}>
                      <div style={{ background: "var(--ob-soft)", padding: "8px 12px", fontSize: 12, fontWeight: 680, color: "var(--ob-muted)" }}>
                        {formatDateHeading(dayKey)}
                      </div>
                      {dayBookings.length === 0 ? (
                        <div style={{ padding: "10px 12px", fontSize: 12, color: "var(--ob-muted)", borderBottom: "1px solid var(--ob-rule)" }}>
                          No appointments
                        </div>
                      ) : (
                        dayBookings.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => openBookingById(b.id)}
                            style={{
                              width: "100%",
                              textAlign: "left",
                              background: "var(--ob-surface)",
                              border: 0,
                              borderBottom: "1px solid var(--ob-rule)",
                              padding: "10px 12px",
                              display: "grid",
                              gridTemplateColumns: "56px minmax(0, 1fr) auto",
                              gap: 8,
                              alignItems: "start",
                            }}
                          >
                            <strong style={{ fontSize: 12 }}>{formatTimeRange(b.starts_at, b.ends_at, tz).split(" ")[0]}</strong>
                            <div>
                              <strong style={{ display: "block", fontSize: 13 }}>{b.client_name_snapshot}</strong>
                              <span style={{ fontSize: 11, color: "var(--ob-muted)" }}>
                                {b.service_name_snapshot} · {b.staff_name_snapshot}
                              </span>
                            </div>
                            <span className={`ob-tag ${b.status === "confirmed" ? "is-green" : b.status === "pending_approval" ? "is-amber" : ""}`}>
                              {b.status.replace("_", " ")}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: SERVICES (Screen 09 — full edit, extras, overrides, cats)  */}
      {/* ================================================================= */}
      {tab === "services" && (
        serviceDraft ? (
          <form onSubmit={saveServiceDraft} className="ob-stack">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <button type="button" className="ob-text-link" onClick={() => setServiceDraft(null)}>
                  Back to services
                </button>
                <h2 style={{ fontSize: 22, fontWeight: 650, margin: "6px 0 0" }}>
                  {serviceDraft.id ? "Edit service" : "Add service"}
                </h2>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="ob-btn-secondary" onClick={() => setServiceDraft(null)}>
                  Discard
                </button>
                <button type="submit" className="ob-btn">
                  Save service
                </button>
              </div>
            </div>

            <div className="ob-editor">
              <div className="ob-stack">
                <section className="ob-card ob-stack">
                  <h3 style={{ margin: 0, fontSize: 15 }}>Service details</h3>
                  <div className="ob-form-grid">
                    <label className="ob-field ob-full">
                      <span>Service name</span>
                      <input
                        className="ob-input"
                        required
                        value={serviceDraft.name}
                        onChange={(e) => setServiceDraft({ ...serviceDraft, name: e.target.value })}
                        placeholder="Cut & Finish"
                      />
                    </label>
                    <div className="ob-field">
                      <span>Category</span>
                      <OwnerMenuSelect
                        value={serviceDraft.category_id}
                        options={categoryOptions}
                        onChange={(v) => setServiceDraft({ ...serviceDraft, category_id: v })}
                        ariaLabel="Service category"
                      />
                    </div>
                    <div className="ob-field">
                      <span>Visibility</span>
                      <OwnerMenuSelect
                        value={serviceDraft.is_active ? "active" : "hidden"}
                        options={[
                          { value: "active", label: "Visible to visitors" },
                          { value: "hidden", label: "Hidden" },
                        ]}
                        onChange={(v) => setServiceDraft({ ...serviceDraft, is_active: v === "active" })}
                        ariaLabel="Service visibility"
                      />
                    </div>
                    <label className="ob-field ob-full">
                      <span>Description</span>
                      <textarea
                        className="ob-textarea"
                        value={serviceDraft.description}
                        onChange={(e) => setServiceDraft({ ...serviceDraft, description: e.target.value })}
                        placeholder="What is included in this appointment"
                      />
                    </label>
                    <div className="ob-field ob-full">
                      <span>Photo (optional)</span>
                      <OwnerPhotoUpload
                        value={serviceDraft.image_url}
                        onChange={(url) => setServiceDraft({ ...serviceDraft, image_url: url })}
                        recommendedSize="Recommended: 1200 × 900 px (4:3). PNG, JPG, or WEBP up to 5 MB."
                        alt={serviceDraft.name || "Service photo"}
                        aspect="landscape"
                      />
                    </div>
                  </div>
                </section>

                <section className="ob-card ob-stack">
                  <h3 style={{ margin: 0, fontSize: 15 }}>Pricing &amp; timing</h3>
                  <div className="ob-form-grid">
                    <div className="ob-field">
                      <span>Price type</span>
                      <OwnerMenuSelect
                        value={serviceDraft.price_type}
                        options={PRICE_TYPE_OPTIONS}
                        onChange={(v) => setServiceDraft({ ...serviceDraft, price_type: v as any })}
                        ariaLabel="Price type"
                      />
                    </div>
                    {serviceDraft.price_type !== "free" && (
                      <label className="ob-field">
                        <span>Price ({currency})</span>
                        <input
                          className="ob-input"
                          type="number"
                          step="0.5"
                          min={0}
                          value={serviceDraft.price_pounds}
                          onChange={(e) => setServiceDraft({ ...serviceDraft, price_pounds: e.target.value })}
                        />
                      </label>
                    )}
                    <label className="ob-field">
                      <span>Length (minutes)</span>
                      <input
                        className="ob-input"
                        type="number"
                        min={5}
                        max={720}
                        value={serviceDraft.duration_mins}
                        onChange={(e) => setServiceDraft({ ...serviceDraft, duration_mins: Number(e.target.value) })}
                      />
                    </label>
                    <label className="ob-field">
                      <span>Prep time before (minutes)</span>
                      <input
                        className="ob-input"
                        type="number"
                        min={0}
                        max={180}
                        value={serviceDraft.buffer_before_mins}
                        onChange={(e) => setServiceDraft({ ...serviceDraft, buffer_before_mins: Number(e.target.value) })}
                      />
                    </label>
                    <label className="ob-field">
                      <span>Clean-up time after (minutes)</span>
                      <input
                        className="ob-input"
                        type="number"
                        min={0}
                        max={180}
                        value={serviceDraft.buffer_after_mins}
                        onChange={(e) => setServiceDraft({ ...serviceDraft, buffer_after_mins: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                </section>

                <section className="ob-card ob-stack">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 15 }}>Optional extras</h3>
                      <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--ob-muted)" }}>
                        Add-ons clients can include with this service.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="ob-btn-secondary"
                      onClick={() =>
                        setServiceDraft({
                          ...serviceDraft,
                          addons: [
                            ...serviceDraft.addons,
                            { name: "", extra_duration_mins: 15, extra_price_pounds: "15", is_active: true },
                          ],
                        })
                      }
                    >
                      Add extra
                    </button>
                  </div>
                  {serviceDraft.addons.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: "var(--ob-muted)" }}>No extras added yet.</p>
                  ) : (
                    serviceDraft.addons.map((addon, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1.6fr) 90px 90px auto",
                          gap: 8,
                          alignItems: "end",
                          paddingTop: 8,
                          borderTop: "1px solid var(--ob-rule)",
                        }}
                      >
                        <label className="ob-field">
                          <span>Extra name</span>
                          <input
                            className="ob-input"
                            value={addon.name}
                            onChange={(e) => {
                              const next = [...serviceDraft.addons];
                              next[idx] = { ...addon, name: e.target.value };
                              setServiceDraft({ ...serviceDraft, addons: next });
                            }}
                            placeholder="Gloss treatment"
                          />
                        </label>
                        <label className="ob-field">
                          <span>+ Mins</span>
                          <input
                            className="ob-input"
                            type="number"
                            min={0}
                            value={addon.extra_duration_mins}
                            onChange={(e) => {
                              const next = [...serviceDraft.addons];
                              next[idx] = { ...addon, extra_duration_mins: Number(e.target.value) };
                              setServiceDraft({ ...serviceDraft, addons: next });
                            }}
                          />
                        </label>
                        <label className="ob-field">
                          <span>+ {currency}</span>
                          <input
                            className="ob-input"
                            type="number"
                            step="0.5"
                            min={0}
                            value={addon.extra_price_pounds}
                            onChange={(e) => {
                              const next = [...serviceDraft.addons];
                              next[idx] = { ...addon, extra_price_pounds: e.target.value };
                              setServiceDraft({ ...serviceDraft, addons: next });
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          className="ob-btn-secondary ob-btn-danger"
                          onClick={() =>
                            setServiceDraft({
                              ...serviceDraft,
                              addons: serviceDraft.addons.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </section>
              </div>

              <div className="ob-stack">
                <section className="ob-card ob-stack">
                  <h3 style={{ margin: 0, fontSize: 15 }}>Per-person price &amp; time</h3>
                  <p style={{ margin: 0, fontSize: 12, color: "var(--ob-muted)" }}>
                    Leave blank to use the default service price and length.
                  </p>
                  {serviceDraft.staff_overrides.map((ov, idx) => (
                    <div key={ov.staff_id} style={{ paddingTop: 10, borderTop: "1px solid var(--ob-rule)", display: "grid", gap: 8 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 620, fontSize: 13 }}>
                        <input
                          type="checkbox"
                          checked={ov.enabled}
                          onChange={(e) => {
                            const next = [...serviceDraft.staff_overrides];
                            next[idx] = { ...ov, enabled: e.target.checked };
                            setServiceDraft({ ...serviceDraft, staff_overrides: next });
                          }}
                        />
                        {ov.staff_name}
                      </label>
                      {ov.enabled && (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                          <label className="ob-field">
                            <span>Price ({currency})</span>
                            <input
                              className="ob-input"
                              type="number"
                              step="0.5"
                              min={0}
                              placeholder="Default"
                              value={ov.price_pounds}
                              onChange={(e) => {
                                const next = [...serviceDraft.staff_overrides];
                                next[idx] = { ...ov, price_pounds: e.target.value };
                                setServiceDraft({ ...serviceDraft, staff_overrides: next });
                              }}
                            />
                          </label>
                          <label className="ob-field">
                            <span>Mins</span>
                            <input
                              className="ob-input"
                              type="number"
                              min={5}
                              max={720}
                              placeholder="Default"
                              value={ov.duration_mins}
                              onChange={(e) => {
                                const next = [...serviceDraft.staff_overrides];
                                next[idx] = { ...ov, duration_mins: e.target.value };
                                setServiceDraft({ ...serviceDraft, staff_overrides: next });
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              </div>
            </div>
          </form>
        ) : (
          <div className="ob-stack">
            {/* Categories manager */}
            <section className="ob-card ob-stack">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 16 }}>Categories</h2>
                  <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--ob-muted)" }}>
                    Group services on your booking page.
                  </p>
                </div>
                <form
                  style={{ display: "flex", gap: 8 }}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newCatName.trim()) return;
                    const res = await fetch("/api/dashboard/bookings/services", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ kind: "category", name: newCatName.trim() }),
                    });
                    if (!res.ok) {
                      setError("Could not add category.");
                      return;
                    }
                    setNewCatName("");
                    setNotice("Category added.");
                    await loadAll();
                  }}
                >
                  <input
                    className="ob-input"
                    style={{ width: 200 }}
                    placeholder="New category name"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                  />
                  <button type="submit" className="ob-btn-secondary">
                    Add category
                  </button>
                </form>
              </div>
              {categories.length > 0 && (
                <div style={{ display: "grid", gap: 8 }}>
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 10,
                        paddingTop: 8,
                        borderTop: "1px solid var(--ob-rule)",
                      }}
                    >
                      {editingCat?.id === cat.id ? (
                        <div style={{ display: "flex", gap: 8, flex: 1 }}>
                          <input
                            className="ob-input"
                            style={{ maxWidth: 240 }}
                            value={editingCat.name}
                            onChange={(e) => setEditingCat({ ...editingCat, name: e.target.value })}
                          />
                          <button
                            type="button"
                            className="ob-btn"
                            onClick={async () => {
                              const res = await fetch(`/api/dashboard/bookings/categories/${cat.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ name: editingCat.name }),
                              });
                              if (!res.ok) {
                                setError("Could not rename category.");
                                return;
                              }
                              setEditingCat(null);
                              setNotice("Category renamed.");
                              await loadAll();
                            }}
                          >
                            Save
                          </button>
                          <button type="button" className="ob-btn-secondary" onClick={() => setEditingCat(null)}>
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <strong>{cat.name}</strong>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="ob-btn-secondary"
                              onClick={() => setEditingCat({ id: cat.id, name: cat.name })}
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              className="ob-btn-secondary ob-btn-danger"
                              onClick={() =>
                                askConfirm({
                                  title: `Remove "${cat.name}"?`,
                                  description: "Services in this category will stay active and become uncategorised.",
                                  confirmLabel: "Remove category",
                                  danger: true,
                                  onConfirm: async () => {
                                    const res = await fetch(`/api/dashboard/bookings/categories/${cat.id}`, {
                                      method: "DELETE",
                                    });
                                    if (!res.ok) throw new Error("Could not remove category.");
                                    setNotice("Category removed.");
                                    await loadAll();
                                  },
                                })
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Services list */}
            <div className="ob-toolbar" style={{ marginBottom: 0 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>All services</h2>
              <button type="button" className="ob-btn" onClick={() => openServiceEditor(null)}>
                Add service
              </button>
            </div>

            <div className="ob-table-wrap">
              <table className="ob-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Length</th>
                    <th>Price</th>
                    <th>Extras</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {services.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: "var(--ob-muted)" }}>
                        No services yet. Click &ldquo;Add service&rdquo; to create your first appointment type.
                      </td>
                    </tr>
                  ) : (
                    services.map((s, idx) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{s.name}</strong>
                          {s.description && <div style={{ color: "var(--ob-muted)", fontSize: 12 }}>{s.description}</div>}
                        </td>
                        <td>
                          {s.duration_mins} min
                          {(s.buffer_before_mins > 0 || s.buffer_after_mins > 0) && (
                            <div style={{ fontSize: 11, color: "var(--ob-muted)" }}>
                              +{s.buffer_before_mins + s.buffer_after_mins}m buffer
                            </div>
                          )}
                        </td>
                        <td>
                          {s.price_type === "free"
                            ? "Free"
                            : `${s.price_type === "from" ? "From " : ""}${formatMoneyMinor(s.price_minor, currency)}`}
                        </td>
                        <td>{(s.addons ?? []).length > 0 ? `${s.addons!.length} extra(s)` : "—"}</td>
                        <td>
                          <span className={`ob-tag ${s.is_active ? "is-green" : ""}`}>
                            {s.is_active ? "Active" : "Hidden"}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              className="ob-btn-secondary"
                              disabled={idx === 0}
                              aria-label={`Move ${s.name} up`}
                              onClick={() => reorderService(idx, -1)}
                            >
                              Up
                            </button>
                            <button
                              type="button"
                              className="ob-btn-secondary"
                              disabled={idx === services.length - 1}
                              aria-label={`Move ${s.name} down`}
                              onClick={() => reorderService(idx, 1)}
                            >
                              Down
                            </button>
                            <button type="button" className="ob-btn-secondary" onClick={() => openServiceEditor(s)}>
                              Edit
                            </button>
                            <button
                              type="button"
                              className="ob-btn-secondary"
                              onClick={async () => {
                                const res = await fetch(`/api/dashboard/bookings/services/${s.id}`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ is_active: !s.is_active }),
                                });
                                if (!res.ok) {
                                  setError("Could not update service visibility.");
                                  return;
                                }
                                await loadAll();
                              }}
                            >
                              {s.is_active ? "Hide" : "Show"}
                            </button>
                            {!s.is_active && (
                              <button
                                type="button"
                                className="ob-btn-secondary ob-btn-danger"
                                onClick={() =>
                                  askConfirm({
                                    title: `Delete "${s.name}"?`,
                                    description: "Existing appointments keep a snapshot of this service, so past bookings are not affected.",
                                    confirmLabel: "Delete service",
                                    danger: true,
                                    onConfirm: async () => {
                                      const res = await fetch(`/api/dashboard/bookings/services/${s.id}`, {
                                        method: "DELETE",
                                      });
                                      if (!res.ok) throw new Error("Could not delete service.");
                                      setNotice("Service deleted.");
                                      await loadAll();
                                    },
                                  })
                                }
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* ================================================================= */}
      {/* TAB 3: TEAM (Screen 10 — full edit, weekly hours, breaks, days off)*/}
      {/* ================================================================= */}
      {tab === "team" && (
        staffDraft ? (
          <form onSubmit={saveStaffDraft} className="ob-stack">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <button type="button" className="ob-text-link" onClick={() => setStaffDraft(null)}>
                  Back to team
                </button>
                <h2 style={{ fontSize: 22, fontWeight: 650, margin: "6px 0 0" }}>
                  {staffDraft.id ? `Edit ${staffDraft.name}` : "Add team member"}
                </h2>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="ob-btn-secondary" onClick={() => setStaffDraft(null)}>
                  Discard
                </button>
                <button type="submit" className="ob-btn">
                  Save team member
                </button>
              </div>
            </div>

            <div className="ob-editor">
              <div className="ob-stack">
                <section className="ob-card ob-stack">
                  <h3 style={{ margin: 0, fontSize: 15 }}>Profile</h3>
                  <div className="ob-form-grid">
                    <label className="ob-field">
                      <span>Name</span>
                      <input
                        className="ob-input"
                        required
                        value={staffDraft.name}
                        onChange={(e) => setStaffDraft({ ...staffDraft, name: e.target.value })}
                      />
                    </label>
                    <label className="ob-field">
                      <span>Role</span>
                      <input
                        className="ob-input"
                        value={staffDraft.role}
                        onChange={(e) => setStaffDraft({ ...staffDraft, role: e.target.value })}
                        placeholder="Senior stylist"
                      />
                    </label>
                    <label className="ob-field">
                      <span>Email (optional)</span>
                      <input
                        className="ob-input"
                        type="email"
                        value={staffDraft.email}
                        onChange={(e) => setStaffDraft({ ...staffDraft, email: e.target.value })}
                      />
                    </label>
                    <div className="ob-field ob-full">
                      <span>Photo (optional)</span>
                      <OwnerPhotoUpload
                        value={staffDraft.avatar_url}
                        onChange={(url) => setStaffDraft({ ...staffDraft, avatar_url: url })}
                        recommendedSize="Recommended: 600 × 600 px (1:1 square). PNG, JPG, or WEBP up to 5 MB."
                        alt={staffDraft.name || "Team member photo"}
                        aspect="square"
                      />
                    </div>
                    <label className="ob-field ob-full">
                      <span>Short bio</span>
                      <textarea
                        className="ob-textarea"
                        value={staffDraft.bio}
                        onChange={(e) => setStaffDraft({ ...staffDraft, bio: e.target.value })}
                      />
                    </label>
                  </div>
                </section>

                {/* Weekly hours with multiple shifts/breaks per day */}
                <section className="ob-card ob-stack">
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15 }}>Weekly working hours &amp; breaks</h3>
                    <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--ob-muted)" }}>
                      Add more than one shift on a day to create breaks (for example, 09:00–12:30 and 13:30–18:00).
                    </p>
                  </div>
                  {DAY_ORDER.map((dow) => {
                    const shifts = staffDraft.shiftsByDay[dow] ?? [];
                    return (
                      <div key={dow} style={{ paddingTop: 10, borderTop: "1px solid var(--ob-rule)", display: "grid", gap: 8 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{DAY_NAMES[dow]}</strong>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="ob-btn-secondary"
                              style={{ minHeight: 32, padding: "0 10px", fontSize: 12 }}
                              onClick={() => {
                                const lastEnd = shifts.length > 0 ? shifts[shifts.length - 1].end_minute : 540;
                                const nextStart = Math.min(1380, shifts.length > 0 ? lastEnd + 60 : 540);
                                const nextEnd = Math.min(1440, nextStart + 240);
                                setStaffDraft({
                                  ...staffDraft,
                                  shiftsByDay: {
                                    ...staffDraft.shiftsByDay,
                                    [dow]: [...shifts, { start_minute: nextStart, end_minute: nextEnd }],
                                  },
                                });
                              }}
                            >
                              {shifts.length === 0 ? "Add working hours" : "Add shift (after break)"}
                            </button>
                          </div>
                        </div>
                        {shifts.length === 0 ? (
                          <span style={{ fontSize: 12, color: "var(--ob-muted)" }}>Day off</span>
                        ) : (
                          shifts.map((sh, sIdx) => (
                            <div key={sIdx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center" }}>
                              <OwnerMenuSelect
                                value={String(sh.start_minute)}
                                options={HALF_HOUR_OPTIONS.slice(0, 48)}
                                onChange={(v) => {
                                  const next = [...shifts];
                                  next[sIdx] = { ...sh, start_minute: Number(v) };
                                  setStaffDraft({
                                    ...staffDraft,
                                    shiftsByDay: { ...staffDraft.shiftsByDay, [dow]: next },
                                  });
                                }}
                                ariaLabel={`${DAY_NAMES[dow]} shift ${sIdx + 1} start`}
                              />
                              <OwnerMenuSelect
                                value={String(sh.end_minute)}
                                options={HALF_HOUR_OPTIONS.slice(1)}
                                onChange={(v) => {
                                  const next = [...shifts];
                                  next[sIdx] = { ...sh, end_minute: Number(v) };
                                  setStaffDraft({
                                    ...staffDraft,
                                    shiftsByDay: { ...staffDraft.shiftsByDay, [dow]: next },
                                  });
                                }}
                                ariaLabel={`${DAY_NAMES[dow]} shift ${sIdx + 1} end`}
                              />
                              <button
                                type="button"
                                className="ob-btn-secondary ob-btn-danger"
                                style={{ minHeight: 36, padding: "0 10px", fontSize: 12 }}
                                onClick={() => {
                                  const next = shifts.filter((_, i) => i !== sIdx);
                                  setStaffDraft({
                                    ...staffDraft,
                                    shiftsByDay: { ...staffDraft.shiftsByDay, [dow]: next },
                                  });
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })}
                </section>

                {/* Days off and extra hours */}
                <section className="ob-card ob-stack">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: 15 }}>Days off and extra hours</h3>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="ob-btn-secondary"
                        onClick={() =>
                          setOverrideDraft({
                            kind: "day_off",
                            override_date: selectedDate,
                            start_minute: "540",
                            end_minute: "1020",
                            note: "",
                          })
                        }
                      >
                        Add day off
                      </button>
                      <button
                        type="button"
                        className="ob-btn-secondary"
                        onClick={() =>
                          setOverrideDraft({
                            kind: "extra_hours",
                            override_date: selectedDate,
                            start_minute: "960",
                            end_minute: "1140",
                            note: "",
                          })
                        }
                      >
                        Add extra hours
                      </button>
                    </div>
                  </div>

                  {overrideDraft && (
                    <div className="ob-card ob-stack" style={{ background: "var(--ob-soft)" }}>
                      <strong>{overrideDraft.kind === "day_off" ? "New day off" : "New extra hours"}</strong>
                      <div className="ob-form-grid">
                        <div className="ob-field">
                          <span>Date</span>
                          <OwnerDatePicker
                            value={overrideDraft.override_date}
                            onChange={(dk) => setOverrideDraft({ ...overrideDraft, override_date: dk })}
                            ariaLabel="Override date"
                          />
                        </div>
                        <label className="ob-field">
                          <span>Reason (optional)</span>
                          <input
                            className="ob-input"
                            value={overrideDraft.note}
                            onChange={(e) => setOverrideDraft({ ...overrideDraft, note: e.target.value })}
                            placeholder={overrideDraft.kind === "day_off" ? "Annual leave" : "Late evening slots"}
                          />
                        </label>
                        {overrideDraft.kind === "extra_hours" && (
                          <>
                            <div className="ob-field">
                              <span>From</span>
                              <OwnerMenuSelect
                                value={overrideDraft.start_minute}
                                options={HALF_HOUR_OPTIONS.slice(0, 48)}
                                onChange={(v) => setOverrideDraft({ ...overrideDraft, start_minute: v })}
                                ariaLabel="Extra hours start"
                              />
                            </div>
                            <div className="ob-field">
                              <span>To</span>
                              <OwnerMenuSelect
                                value={overrideDraft.end_minute}
                                options={HALF_HOUR_OPTIONS.slice(1)}
                                onChange={(v) => setOverrideDraft({ ...overrideDraft, end_minute: v })}
                                ariaLabel="Extra hours end"
                              />
                            </div>
                          </>
                        )}
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="ob-btn"
                          onClick={() => {
                            const s = Number(overrideDraft.start_minute);
                            const en = Number(overrideDraft.end_minute);
                            if (overrideDraft.kind === "extra_hours" && en <= s) {
                              setError("Extra hours end time must be after start time.");
                              return;
                            }
                            setStaffDraft({
                              ...staffDraft,
                              overrides: [
                                ...staffDraft.overrides,
                                {
                                  override_date: overrideDraft.override_date,
                                  kind: overrideDraft.kind,
                                  start_minute: overrideDraft.kind === "day_off" ? null : s,
                                  end_minute: overrideDraft.kind === "day_off" ? null : en,
                                  note: overrideDraft.note,
                                },
                              ],
                            });
                            setOverrideDraft(null);
                          }}
                        >
                          Add exception
                        </button>
                        <button type="button" className="ob-btn-secondary" onClick={() => setOverrideDraft(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {staffDraft.overrides.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: "var(--ob-muted)" }}>No days off or extra hours added.</p>
                  ) : (
                    staffDraft.overrides.map((ov, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          paddingTop: 8,
                          borderTop: "1px solid var(--ob-rule)",
                        }}
                      >
                        <div>
                          <strong>{formatHumanDate(ov.override_date)}</strong>
                          <div style={{ fontSize: 12, color: "var(--ob-muted)" }}>
                            {ov.kind === "day_off"
                              ? `Day off${ov.note ? ` · ${ov.note}` : ""}`
                              : `Extra hours · ${pad2(Math.floor((ov.start_minute ?? 0) / 60))}:${pad2((ov.start_minute ?? 0) % 60)}–${pad2(Math.floor((ov.end_minute ?? 0) / 60))}:${pad2((ov.end_minute ?? 0) % 60)}${ov.note ? ` · ${ov.note}` : ""}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="ob-btn-secondary ob-btn-danger"
                          onClick={() =>
                            setStaffDraft({
                              ...staffDraft,
                              overrides: staffDraft.overrides.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </section>
              </div>

              <div className="ob-stack">
                <section className="ob-card ob-stack">
                  <h3 style={{ margin: 0, fontSize: 15 }}>Availability &amp; services</h3>
                  <div className="ob-field">
                    <span>Profile status</span>
                    <OwnerMenuSelect
                      value={staffDraft.is_active ? "active" : "archived"}
                      options={[
                        { value: "active", label: "Active" },
                        { value: "archived", label: "Hidden" },
                      ]}
                      onChange={(v) => setStaffDraft({ ...staffDraft, is_active: v === "active" })}
                      ariaLabel="Profile status"
                    />
                  </div>
                  <div style={{ display: "grid", gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 620, color: "var(--ob-muted)" }}>
                      Services this person delivers
                    </span>
                    {services.map((s) => {
                      const checked = staffDraft.service_ids.includes(s.id);
                      return (
                        <label key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setStaffDraft({
                                ...staffDraft,
                                service_ids: e.target.checked
                                  ? [...staffDraft.service_ids, s.id]
                                  : staffDraft.service_ids.filter((x) => x !== s.id),
                              })
                            }
                          />
                          {s.name}
                        </label>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          </form>
        ) : (
          <div className="ob-stack">
            {activeStaff.length <= 1 && (
              <div className="ob-notice">
                Running solo? Visitors skip the team step automatically when only one person is active. You can still edit your own working hours, breaks, and days off below.
              </div>
            )}
            <div className="ob-toolbar" style={{ marginBottom: 0 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Team &amp; working hours</h2>
              <button type="button" className="ob-btn" onClick={() => openStaffEditor(null)}>
                Add team member
              </button>
            </div>
            <div className="ob-table-wrap">
              <table className="ob-table">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Role</th>
                    <th>Services</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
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
                      <td>
                        <span className={`ob-tag ${m.is_active ? "is-green" : ""}`}>
                          {m.is_active ? "Active" : "Hidden"}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button type="button" className="ob-btn-secondary" onClick={() => openStaffEditor(m)}>
                            Edit &amp; hours
                          </button>
                          <button
                            type="button"
                            className="ob-btn-secondary"
                            onClick={async () => {
                              const res = await fetch(`/api/dashboard/bookings/staff/${m.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ is_active: !m.is_active }),
                              });
                              const body = await res.json().catch(() => ({}));
                              if (!res.ok) {
                                setError(body.error || "Could not update team member.");
                                return;
                              }
                              if (body.affectedFutureBookings > 0) {
                                setNotice(
                                  `Updated. Note: ${m.name} still has ${body.affectedFutureBookings} upcoming booking(s).`
                                );
                              }
                              await loadAll();
                            }}
                          >
                            {m.is_active ? "Hide" : "Restore"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* ================================================================= */}
      {/* TAB 4: CLIENTS (Screen 11 — full profile, plain wording, links)   */}
      {/* ================================================================= */}
      {tab === "clients" && (
        activeClientProfile ? (
          <div className="ob-stack">
            <div>
              <button type="button" className="ob-text-link" onClick={() => setActiveClientProfile(null)}>
                Back to clients
              </button>
              <h2 style={{ fontSize: 22, fontWeight: 650, margin: "6px 0 0" }}>
                {activeClientProfile.client.name}
              </h2>
            </div>

            {deleteBlockedBookings.length > 0 && (
              <div className="ob-error">
                <strong>Cancel or move upcoming appointments first</strong>
                <p style={{ margin: "4px 0 8px" }}>
                  This client still has upcoming appointments. Open each one below to cancel or move it before deleting their details:
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {deleteBlockedBookings.map((ub) => (
                    <button
                      key={ub.id}
                      type="button"
                      className="ob-btn-secondary"
                      onClick={() => openBookingById(ub.id)}
                    >
                      {ub.reference} · {ub.service_name_snapshot} ({formatDateHeading(getLocalDateParts(Date.parse(ub.starts_at), tz).dateKey)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="ob-editor">
              <div className="ob-stack">
                <form className="ob-card ob-stack" onSubmit={saveClientProfile}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>Contact details &amp; notes</h3>
                  <div className="ob-form-grid">
                    <label className="ob-field">
                      <span>Name</span>
                      <input
                        className="ob-input"
                        required
                        value={clientEditForm.name}
                        onChange={(e) => setClientEditForm({ ...clientEditForm, name: e.target.value })}
                      />
                    </label>
                    <label className="ob-field">
                      <span>Email</span>
                      <input
                        className="ob-input"
                        type="email"
                        value={clientEditForm.email}
                        onChange={(e) => setClientEditForm({ ...clientEditForm, email: e.target.value })}
                      />
                    </label>
                    <label className="ob-field ob-full">
                      <span>Phone</span>
                      <input
                        className="ob-input"
                        value={clientEditForm.phone}
                        onChange={(e) => setClientEditForm({ ...clientEditForm, phone: e.target.value })}
                      />
                    </label>
                    <label className="ob-field ob-full">
                      <span>Private notes (only visible to you)</span>
                      <textarea
                        className="ob-textarea"
                        value={clientEditForm.private_notes}
                        onChange={(e) => setClientEditForm({ ...clientEditForm, private_notes: e.target.value })}
                      />
                    </label>
                  </div>
                  <div>
                    <button type="submit" className="ob-btn">
                      Save client details
                    </button>
                  </div>
                </form>

                <section className="ob-card ob-stack">
                  <h3 style={{ margin: 0, fontSize: 15 }}>Appointment history</h3>
                  {activeClientProfile.bookings.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: "var(--ob-muted)" }}>No appointments recorded yet.</p>
                  ) : (
                    activeClientProfile.bookings.map((b) => (
                      <div
                        key={b.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          paddingTop: 8,
                          borderTop: "1px solid var(--ob-rule)",
                        }}
                      >
                        <div>
                          <strong>
                            {b.service_name_snapshot} · {b.staff_name_snapshot}
                          </strong>
                          <div style={{ fontSize: 12, color: "var(--ob-muted)" }}>
                            {formatDateHeading(getLocalDateParts(Date.parse(b.starts_at), tz).dateKey)} ·{" "}
                            {formatTimeRange(b.starts_at, b.ends_at, tz)} · {b.status.replace("_", " ")}
                          </div>
                        </div>
                        <button type="button" className="ob-btn-secondary" onClick={() => openBookingById(b.id)}>
                          View booking
                        </button>
                      </div>
                    ))
                  )}
                </section>
              </div>

              <div className="ob-stack">
                <section className="ob-card ob-stack">
                  <h3 style={{ margin: 0, fontSize: 15 }}>Client data</h3>
                  <p style={{ margin: 0, fontSize: 12, color: "var(--ob-muted)" }}>
                    Download a copy of this client&rsquo;s details and booking history, or delete their personal details on request.
                  </p>
                  <a
                    href={`/api/dashboard/bookings/clients/${activeClientProfile.client.id}/export`}
                    className="ob-btn-secondary"
                  >
                    Download client data
                  </a>
                  <button
                    type="button"
                    className="ob-btn-secondary ob-btn-danger"
                    onClick={() =>
                      askConfirm({
                        title: `Delete ${activeClientProfile.client.name}'s personal details?`,
                        description:
                          "This permanently removes their name, email, phone, and notes from your website. Past paid records keep only the payment amounts.",
                        confirmLabel: "Delete client data",
                        danger: true,
                        onConfirm: async () => {
                          const res = await fetch(
                            `/api/dashboard/bookings/clients/${activeClientProfile.client.id}`,
                            { method: "DELETE" }
                          );
                          const body = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            if (Array.isArray(body.upcomingBookings)) {
                              setDeleteBlockedBookings(body.upcomingBookings);
                            }
                            throw new Error(body.error || "Could not delete client data.");
                          }
                          setActiveClientProfile(null);
                          setNotice(`Client data removed (${body.scrubbedBookings} appointment records scrubbed).`);
                          await loadAll();
                        },
                      })
                    }
                  >
                    Delete client data
                  </button>
                </section>
              </div>
            </div>
          </div>
        ) : (
          <div className="ob-stack">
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
                    <th>Visits</th>
                    <th>No-shows</th>
                    <th>Upcoming</th>
                    <th style={{ textAlign: "right" }}>Profile</th>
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
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="ob-btn-secondary"
                            onClick={() => openClientProfile(c.id)}
                          >
                            Open profile
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* ================================================================= */}
      {/* TAB 5: RULES & OPENING HOURS (Screen 12)                          */}
      {/* ================================================================= */}
      {tab === "rules" && settings && (
        <form onSubmit={handleSaveSettings} className="ob-stack">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className={rulesSubTab === "rules" ? "ob-btn" : "ob-btn-secondary"}
                onClick={() => setRulesSubTab("rules")}
              >
                Booking rules
              </button>
              <button
                type="button"
                className={rulesSubTab === "hours" ? "ob-btn" : "ob-btn-secondary"}
                onClick={() => setRulesSubTab("hours")}
              >
                Opening hours &amp; closures
              </button>
            </div>
            <button type="submit" className="ob-btn" disabled={moveNoticeInvalid}>
              Save rules &amp; hours
            </button>
          </div>

          {rulesSubTab === "rules" && (
            <div className="ob-card ob-stack">
              <label style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 620 }}>
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
                />
                Accept online bookings on your website (/book)
              </label>

              <div className="ob-form-grid">
                <div className="ob-field">
                  <span>Time zone</span>
                  <OwnerMenuSelect
                    value={settings.timezone}
                    options={TIMEZONE_OPTIONS}
                    onChange={(v) => setSettings({ ...settings, timezone: v })}
                    ariaLabel="Time zone"
                  />
                </div>
                <div className="ob-field">
                  <span>Time steps</span>
                  <OwnerMenuSelect
                    value={String(settings.slot_step_mins)}
                    options={STEP_OPTIONS}
                    onChange={(v) => setSettings({ ...settings, slot_step_mins: Number(v) })}
                    ariaLabel="Time steps"
                  />
                </div>
                <label className="ob-field">
                  <span>Shortest notice (minutes)</span>
                  <input
                    className="ob-input"
                    type="number"
                    min={0}
                    value={settings.min_notice_mins}
                    onChange={(e) => setSettings({ ...settings, min_notice_mins: Number(e.target.value) })}
                  />
                </label>
                <label className="ob-field">
                  <span>How far ahead clients can book (days)</span>
                  <input
                    className="ob-input"
                    type="number"
                    min={1}
                    max={365}
                    value={settings.max_advance_days}
                    onChange={(e) => setSettings({ ...settings, max_advance_days: Number(e.target.value) })}
                  />
                </label>
                <div className="ob-field">
                  <span>Confirmation</span>
                  <OwnerMenuSelect
                    value={settings.approval_mode}
                    options={APPROVAL_OPTIONS}
                    onChange={(v) => setSettings({ ...settings, approval_mode: v as any })}
                    ariaLabel="Confirmation mode"
                  />
                </div>
                <div className="ob-field">
                  <span>Deposit</span>
                  <OwnerMenuSelect
                    value={settings.deposit_type}
                    options={DEPOSIT_OPTIONS}
                    onChange={(v) =>
                      setSettings({
                        ...settings,
                        deposit_type: v as any,
                        deposit_value: v === "fixed" ? 2000 : v === "percent" ? 25 : 0,
                      })
                    }
                    ariaLabel="Deposit type"
                  />
                </div>

                {(settings.deposit_type === "fixed" || settings.deposit_type === "percent") && (
                  <label className="ob-field">
                    <span>
                      {settings.deposit_type === "fixed"
                        ? `Deposit amount (${currency === "GBP" ? "£" : currency})`
                        : "Deposit percentage (%)"}
                    </span>
                    {settings.deposit_type === "fixed" ? (
                      <input
                        className="ob-input"
                        type="number"
                        step="0.50"
                        min={0.5}
                        max={10000}
                        aria-invalid={settings.deposit_value < 50}
                        value={Number((settings.deposit_value / 100).toFixed(2))}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            deposit_value: Math.max(0, Math.round(Number(e.target.value || "0") * 100)),
                          })
                        }
                      />
                    ) : (
                      <input
                        className="ob-input"
                        type="number"
                        min={1}
                        max={100}
                        value={settings.deposit_value}
                        onChange={(e) => setSettings({ ...settings, deposit_value: Number(e.target.value) })}
                      />
                    )}
                    {settings.deposit_type === "fixed" && settings.deposit_value < 50 && (
                      <span className="ob-field-error">Enter an amount of £0.50 or more.</span>
                    )}
                  </label>
                )}

                <label className="ob-field">
                  <span>Free cancel notice (hours)</span>
                  <input
                    className="ob-input"
                    type="number"
                    min={0}
                    value={settings.cancel_cutoff_hours}
                    onChange={(e) => setSettings({ ...settings, cancel_cutoff_hours: Number(e.target.value) })}
                  />
                </label>

                <label className="ob-field">
                  <span>Move notice (hours)</span>
                  <input
                    className="ob-input"
                    type="number"
                    min={0}
                    aria-invalid={moveNoticeInvalid}
                    value={settings.reschedule_cutoff_hours}
                    onChange={(e) => setSettings({ ...settings, reschedule_cutoff_hours: Number(e.target.value) })}
                  />
                  {moveNoticeInvalid && (
                    <span className="ob-field-error">
                      Move notice must be at least {settings.cancel_cutoff_hours} hours (same as or longer than your free cancel notice).
                    </span>
                  )}
                </label>

                <label className="ob-field ob-full">
                  <span>Cancellation policy shown to clients</span>
                  <textarea
                    className="ob-textarea"
                    value={settings.policy_text}
                    onChange={(e) => setSettings({ ...settings, policy_text: e.target.value })}
                    placeholder="Please give at least 24 hours notice to move or cancel without losing your deposit."
                  />
                  {settings.deposit_type === "none" &&
                    /\bdeposit\b/i.test(settings.policy_text || "") &&
                    !/\bno\s+deposit\b/i.test(settings.policy_text || "") && (
                      <span className="ob-field-error">
                        Your deposit setting is &ldquo;No deposit&rdquo;, but this policy text still mentions a deposit. Update the wording so clients see the right terms.
                      </span>
                    )}
                  {settings.deposit_type !== "none" &&
                    /\bno\s+deposit\b/i.test(settings.policy_text || "") && (
                      <span className="ob-field-error">
                        A deposit is turned on above, but this policy text says &ldquo;no deposit&rdquo;. Update the wording so clients see the right terms.
                      </span>
                    )}
                </label>
              </div>

              <div className="ob-notice" style={{ marginBottom: 0 }}>
                <strong>Automated reminders:</strong> Coming at launch. Reminder emails are not active yet and are not offered to clients until scheduled jobs are enabled.
              </div>
            </div>
          )}

          {rulesSubTab === "hours" && (
            <div className="ob-editor">
              <section className="ob-card ob-stack">
                <div>
                  <h3 style={{ margin: 0, fontSize: 15 }}>Regular opening hours</h3>
                  <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--ob-muted)" }}>
                    {tz} · Times apply across your website unless a closed day overrides them.
                  </p>
                </div>
                {DAY_ORDER.map((dow) => {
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
                  const openOptions: MenuOption[] = [
                    { value: "closed", label: "Closed" },
                    ...HALF_HOUR_OPTIONS.slice(0, 48),
                  ];
                  return (
                    <div
                      key={dow}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "92px 1fr 1fr",
                        gap: 8,
                        alignItems: "center",
                        paddingTop: 8,
                        borderTop: "1px solid var(--ob-rule)",
                      }}
                    >
                      <strong>{DAY_NAMES[dow]}</strong>
                      <OwnerMenuSelect
                        value={row.is_closed ? "closed" : String(row.open_minute ?? 540)}
                        options={openOptions}
                        onChange={(v) => {
                          if (v === "closed") {
                            updateRow({ is_closed: true, open_minute: null, close_minute: null });
                          } else {
                            updateRow({
                              is_closed: false,
                              open_minute: Number(v),
                              close_minute: row.close_minute ?? 1080,
                            });
                          }
                        }}
                        ariaLabel={`${DAY_NAMES[dow]} opening time`}
                      />
                      {row.is_closed ? (
                        <span style={{ color: "var(--ob-muted)", fontSize: 13 }}>—</span>
                      ) : (
                        <OwnerMenuSelect
                          value={String(row.close_minute ?? 1080)}
                          options={HALF_HOUR_OPTIONS.slice(1)}
                          onChange={(v) => updateRow({ close_minute: Number(v) })}
                          ariaLabel={`${DAY_NAMES[dow]} closing time`}
                        />
                      )}
                    </div>
                  );
                })}
              </section>

              <section className="ob-card ob-stack">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15 }}>Closed days &amp; holidays</h3>
                    <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--ob-muted)" }}>
                      These dates override your regular opening hours.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ob-btn-secondary"
                    onClick={() =>
                      setClosureDraft({
                        originalDate: null,
                        closure_date: selectedDate,
                        reason: "",
                      })
                    }
                  >
                    Add closed day
                  </button>
                </div>

                {closureDraft && (
                  <div className="ob-card ob-stack" style={{ background: "var(--ob-soft)" }}>
                    <strong>{closureDraft.originalDate ? "Edit closed day" : "New closed day"}</strong>
                    <div className="ob-field">
                      <span>Date</span>
                      <OwnerDatePicker
                        value={closureDraft.closure_date}
                        onChange={(dk) => setClosureDraft({ ...closureDraft, closure_date: dk })}
                        ariaLabel="Closure date"
                      />
                    </div>
                    <label className="ob-field">
                      <span>Reason (optional)</span>
                      <input
                        className="ob-input"
                        value={closureDraft.reason}
                        onChange={(e) => setClosureDraft({ ...closureDraft, reason: e.target.value })}
                        placeholder="Bank holiday"
                      />
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="ob-btn"
                        onClick={() => {
                          setClosures((prev) => [
                            ...prev.filter(
                              (c) =>
                                c.closure_date !== closureDraft.originalDate &&
                                c.closure_date !== closureDraft.closure_date
                            ),
                            { closure_date: closureDraft.closure_date, reason: closureDraft.reason },
                          ]);
                          setClosureDraft(null);
                        }}
                      >
                        {closureDraft.originalDate ? "Update closed day" : "Add to list"}
                      </button>
                      <button type="button" className="ob-btn-secondary" onClick={() => setClosureDraft(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {closures.length === 0 ? (
                  <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--ob-muted)" }}>
                    No closures or holidays added.
                  </p>
                ) : (
                  closures.map((c) => {
                    const affected = affectedByClosure[c.closure_date] ?? [];
                    return (
                      <div key={c.closure_date} style={{ paddingTop: 10, borderTop: "1px solid var(--ob-rule)", display: "grid", gap: 6 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <div>
                            <strong>{formatHumanDate(c.closure_date)}</strong>
                            {c.reason && <div style={{ fontSize: 12, color: "var(--ob-muted)" }}>{c.reason}</div>}
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="ob-btn-secondary"
                              onClick={() =>
                                setClosureDraft({
                                  originalDate: c.closure_date,
                                  closure_date: c.closure_date,
                                  reason: c.reason ?? "",
                                })
                              }
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="ob-btn-secondary ob-btn-danger"
                              onClick={() =>
                                setClosures((prev) => prev.filter((x) => x.closure_date !== c.closure_date))
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        {affected.length > 0 && (
                          <div className="ob-notice" style={{ marginBottom: 0 }}>
                            <strong>
                              {affected.length} existing booking(s) on this date. Bookings stay until you move or cancel them:
                            </strong>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                              {affected.map((b: any) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  className="ob-btn-secondary"
                                  style={{ minHeight: 30, padding: "0 8px", fontSize: 11 }}
                                  onClick={() => openBookingById(b.id)}
                                >
                                  {b.reference} · {b.client_name_snapshot}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </section>
            </div>
          )}
        </form>
      )}

      {/* ================================================================= */}
      {/* BOOKING DETAILS DRAWER (Screen 08 — with move & confirm dialogs)  */}
      {/* ================================================================= */}
      {selectedBooking && (
        <div className="ob-drawer-backdrop" onClick={() => setSelectedBooking(null)}>
          <div className="ob-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Booking details">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ob-muted)", fontWeight: 700 }}>
                  {selectedBooking.reference} · {selectedBooking.status.replace("_", " ")}
                </div>
                <h2 style={{ fontSize: 20, fontWeight: 650, margin: "4px 0 0" }}>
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
              <div>
                <strong>When:</strong>{" "}
                {formatDateHeading(getLocalDateParts(Date.parse(selectedBooking.starts_at), tz).dateKey)} ·{" "}
                {formatTimeRange(selectedBooking.starts_at, selectedBooking.ends_at, tz)}
              </div>
              <div>
                <strong>Contact:</strong> {selectedBooking.client_email_snapshot || "No email"}
                {selectedBooking.client_phone_snapshot && ` · ${selectedBooking.client_phone_snapshot}`}
              </div>
              <div>
                <strong>Payment:</strong> {formatMoneyMinor(selectedBooking.total_price_minor, selectedBooking.currency)}
                {selectedBooking.paid_amount_minor > 0 &&
                  ` (Paid ${formatMoneyMinor(selectedBooking.paid_amount_minor, selectedBooking.currency)}, refunded ${formatMoneyMinor(
                    selectedBooking.refunded_amount_minor,
                    selectedBooking.currency
                  )})`}
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
              {selectedBooking.status === "pending_approval" && (
                <>
                  <button type="button" className="ob-btn" disabled={drawerBusy} onClick={() => runBookingAction({ action: "approve" })}>
                    Approve
                  </button>
                  <button
                    type="button"
                    className="ob-btn-secondary ob-btn-danger"
                    disabled={drawerBusy}
                    onClick={() =>
                      askConfirm({
                        title: "Decline this booking request?",
                        description:
                          selectedBooking.paid_amount_minor > 0
                            ? `This cancels the request and refunds ${formatMoneyMinor(
                                selectedBooking.paid_amount_minor - selectedBooking.refunded_amount_minor,
                                selectedBooking.currency
                              )} to the client.`
                            : "This declines the request and emails the client.",
                        confirmLabel: "Decline request",
                        danger: true,
                        onConfirm: async () => {
                          await runBookingAction({ action: "decline", reason: "Unable to accommodate" });
                        },
                      })
                    }
                  >
                    {selectedBooking.paid_amount_minor > selectedBooking.refunded_amount_minor
                      ? "Decline & refund"
                      : "Decline"}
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
              {["pending_approval", "confirmed", "arrived"].includes(selectedBooking.status) && (
                <button
                  type="button"
                  className="ob-btn-secondary"
                  disabled={drawerBusy}
                  onClick={() => setShowRescheduleForm((v) => !v)}
                >
                  Move appointment
                </button>
              )}
              {["held", "pending_approval", "confirmed", "arrived"].includes(selectedBooking.status) && (
                <button
                  type="button"
                  className="ob-btn-secondary ob-btn-danger"
                  disabled={drawerBusy}
                  onClick={() =>
                    askConfirm({
                      title: "Cancel this appointment?",
                      description:
                        selectedBooking.paid_amount_minor > selectedBooking.refunded_amount_minor
                          ? `This cancels the appointment and refunds the ${formatMoneyMinor(
                              selectedBooking.paid_amount_minor - selectedBooking.refunded_amount_minor,
                              selectedBooking.currency
                            )} deposit to the client.`
                          : "This cancels the appointment and emails the client.",
                      confirmLabel: "Cancel appointment",
                      danger: true,
                      onConfirm: async () => {
                        await runBookingAction({
                          action: "cancel",
                          refund_deposit: true,
                          reason: "Cancelled by website owner",
                        });
                      },
                    })
                  }
                >
                  Cancel booking
                </button>
              )}
            </div>

            {showRescheduleForm && (
              <div className="ob-card ob-stack" style={{ marginBottom: 14, background: "var(--ob-soft)" }}>
                <strong>Move appointment</strong>
                <div className="ob-field">
                  <span>New date</span>
                  <OwnerDatePicker
                    value={rescheduleDraft.date}
                    onChange={(dk) => setRescheduleDraft({ ...rescheduleDraft, date: dk })}
                    ariaLabel="New appointment date"
                  />
                </div>
                <div className="ob-form-grid">
                  <div className="ob-field">
                    <span>Start time</span>
                    <OwnerMenuSelect
                      value={rescheduleDraft.start_minute}
                      options={HALF_HOUR_OPTIONS.slice(0, 48)}
                      onChange={(v) => setRescheduleDraft({ ...rescheduleDraft, start_minute: v })}
                      ariaLabel="New start time"
                    />
                  </div>
                  <div className="ob-field">
                    <span>Person</span>
                    <OwnerMenuSelect
                      value={rescheduleDraft.staff_id}
                      options={staffOptions}
                      onChange={(v) => setRescheduleDraft({ ...rescheduleDraft, staff_id: v })}
                      ariaLabel="New team member"
                    />
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="ob-btn"
                    disabled={drawerBusy}
                    onClick={async () => {
                      const mins = Number(rescheduleDraft.start_minute);
                      const durMs = Date.parse(selectedBooking.ends_at) - Date.parse(selectedBooking.starts_at);
                      const newStartMs = Date.parse(
                        `${rescheduleDraft.date}T${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}:00Z`
                      );
                      await runBookingAction({
                        action: "reschedule",
                        staff_id: rescheduleDraft.staff_id,
                        starts_at: new Date(newStartMs).toISOString(),
                        ends_at: new Date(newStartMs + durMs).toISOString(),
                      });
                      setShowRescheduleForm(false);
                    }}
                  >
                    Save new time
                  </button>
                  <button type="button" className="ob-btn-secondary" onClick={() => setShowRescheduleForm(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div style={{ marginBottom: 16 }}>
              <label className="ob-field">
                <span>Private notes</span>
                <textarea
                  className="ob-textarea"
                  rows={3}
                  value={drawerNotes}
                  onChange={(e) => setDrawerNotes(e.target.value)}
                />
              </label>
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

            {(() => {
              const showRefundOwed = shouldShowRefundOwedBanner({
                paidAmountMinor: selectedBooking.paid_amount_minor,
                refundedAmountMinor: selectedBooking.refunded_amount_minor,
                refunds: selectedRefunds,
                events: selectedEvents,
              });
              if (!showRefundOwed) return null;
              const unrefundedMinor = Math.max(
                0,
                selectedBooking.paid_amount_minor - selectedBooking.refunded_amount_minor
              );
              return (
                <div className="ob-error" style={{ marginBottom: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <strong>Refund owed: {formatMoneyMinor(unrefundedMinor, selectedBooking.currency)}</strong>
                      <div style={{ fontSize: 12, marginTop: 2 }}>
                        This appointment was cancelled, but the deposit refund has not been completed yet.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ob-btn"
                      disabled={drawerBusy}
                      onClick={() =>
                        askConfirm({
                          title: "Issue deposit refund?",
                          description: `This refunds ${formatMoneyMinor(
                            unrefundedMinor,
                            selectedBooking.currency
                          )} to ${selectedBooking.client_name_snapshot} via Stripe.`,
                          confirmLabel: "Start refund",
                          danger: true,
                          onConfirm: async () => {
                            await runBookingAction({
                              action: "manual_refund",
                              amount_minor: unrefundedMinor,
                              reason: "Refund owed after cancellation",
                            });
                          },
                        })
                      }
                    >
                      Start refund
                    </button>
                  </div>
                </div>
              );
            })()}

            {selectedRefunds.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 6px" }}>Refunds</h3>
                {selectedRefunds.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      fontSize: 12,
                      padding: "6px 0",
                      borderTop: "1px solid var(--ob-rule)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>
                      {formatMoneyMinor(r.amount_minor, selectedBooking.currency)} · {r.kind.replace(/_/g, " ")} ·{" "}
                      <strong>
                        {r.status === "pending"
                          ? "Refund initiated"
                          : r.status === "succeeded"
                            ? "Refunded"
                            : "Refund failed"}
                      </strong>
                    </span>
                    {r.status === "failed" && r.retryable && (
                      <button
                        type="button"
                        className="ob-btn-secondary"
                        style={{ minHeight: 28, padding: "0 8px", fontSize: 11 }}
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
                <div
                  key={ev.id}
                  style={{ fontSize: 12, padding: "5px 0", borderTop: "1px solid var(--ob-rule)", color: "var(--ob-muted)" }}
                >
                  <strong style={{ color: "var(--ob-ink)" }}>{ev.event_type.replace(/_/g, " ")}</strong> ({ev.actor_type})
                  {ev.to_status && ` → ${ev.to_status.replace("_", " ")}`} ·{" "}
                  {new Date(ev.created_at).toLocaleString("en-GB")}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ADD MANUAL BOOKING DRAWER */}
      {showAddBooking && (
        <div className="ob-drawer-backdrop" onClick={() => setShowAddBooking(false)}>
          <form
            className="ob-drawer ob-stack"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddManualBooking}
            style={{ alignContent: "start" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 18, fontWeight: 650, margin: 0 }}>Add phone or walk-in booking</h2>
              <button type="button" className="ob-btn-secondary" onClick={() => setShowAddBooking(false)}>
                Close
              </button>
            </div>
            <div className="ob-field">
              <span>Source</span>
              <OwnerMenuSelect
                value={newBookingForm.source}
                options={[
                  { value: "phone", label: "Phone" },
                  { value: "walk_in", label: "Walk-in" },
                ]}
                onChange={(v) => setNewBookingForm({ ...newBookingForm, source: v as any })}
                ariaLabel="Booking source"
              />
            </div>
            <div className="ob-field">
              <span>Service</span>
              <OwnerMenuSelect
                value={newBookingForm.service_id}
                options={serviceOptions}
                onChange={(v) => setNewBookingForm({ ...newBookingForm, service_id: v })}
                ariaLabel="Service"
              />
            </div>
            <div className="ob-field">
              <span>Person</span>
              <OwnerMenuSelect
                value={newBookingForm.staff_id}
                options={staffOptions}
                onChange={(v) => setNewBookingForm({ ...newBookingForm, staff_id: v })}
                ariaLabel="Team member"
              />
            </div>
            <div className="ob-form-grid">
              <div className="ob-field">
                <span>Date</span>
                <OwnerDatePicker
                  value={newBookingForm.date}
                  onChange={(dk) => setNewBookingForm({ ...newBookingForm, date: dk })}
                  ariaLabel="Appointment date"
                />
              </div>
              <div className="ob-field">
                <span>Start time</span>
                <OwnerMenuSelect
                  value={newBookingForm.start_minute}
                  options={HALF_HOUR_OPTIONS.slice(0, 48)}
                  onChange={(v) => setNewBookingForm({ ...newBookingForm, start_minute: v })}
                  ariaLabel="Start time"
                />
              </div>
            </div>
            <label className="ob-field">
              <span>Client name</span>
              <input
                className="ob-input"
                required
                value={newBookingForm.client_name}
                onChange={(e) => setNewBookingForm({ ...newBookingForm, client_name: e.target.value })}
              />
            </label>
            <label className="ob-field">
              <span>Client email (optional)</span>
              <input
                className="ob-input"
                type="email"
                value={newBookingForm.client_email}
                onChange={(e) => setNewBookingForm({ ...newBookingForm, client_email: e.target.value })}
              />
            </label>
            <label className="ob-field">
              <span>Client phone (optional)</span>
              <input
                className="ob-input"
                value={newBookingForm.client_phone}
                onChange={(e) => setNewBookingForm({ ...newBookingForm, client_phone: e.target.value })}
              />
            </label>
            <button type="submit" className="ob-btn">
              Save booking
            </button>
          </form>
        </div>
      )}

      {/* ADD BLOCK TIME DRAWER */}
      {showAddBlock && (
        <div className="ob-drawer-backdrop" onClick={() => setShowAddBlock(false)}>
          <form
            className="ob-drawer ob-stack"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddBlock}
            style={{ alignContent: "start" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 18, fontWeight: 650, margin: 0 }}>Block time</h2>
              <button type="button" className="ob-btn-secondary" onClick={() => setShowAddBlock(false)}>
                Close
              </button>
            </div>
            <div className="ob-field">
              <span>Person</span>
              <OwnerMenuSelect
                value={newBlockForm.staff_id}
                options={staffOptions}
                onChange={(v) => setNewBlockForm({ ...newBlockForm, staff_id: v })}
                ariaLabel="Team member"
              />
            </div>
            <div className="ob-field">
              <span>Date</span>
              <OwnerDatePicker
                value={newBlockForm.date}
                onChange={(dk) => setNewBlockForm({ ...newBlockForm, date: dk })}
                ariaLabel="Block date"
              />
            </div>
            <div className="ob-form-grid">
              <div className="ob-field">
                <span>From</span>
                <OwnerMenuSelect
                  value={newBlockForm.start_minute}
                  options={HALF_HOUR_OPTIONS.slice(0, 48)}
                  onChange={(v) => setNewBlockForm({ ...newBlockForm, start_minute: v })}
                  ariaLabel="Block start time"
                />
              </div>
              <div className="ob-field">
                <span>To</span>
                <OwnerMenuSelect
                  value={newBlockForm.end_minute}
                  options={HALF_HOUR_OPTIONS.slice(1)}
                  onChange={(v) => setNewBlockForm({ ...newBlockForm, end_minute: v })}
                  ariaLabel="Block end time"
                />
              </div>
            </div>
            <label className="ob-field">
              <span>Label</span>
              <input
                className="ob-input"
                value={newBlockForm.title}
                onChange={(e) => setNewBlockForm({ ...newBlockForm, title: e.target.value })}
              />
            </label>
            <button type="submit" className="ob-btn">
              Block time
            </button>
          </form>
        </div>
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
