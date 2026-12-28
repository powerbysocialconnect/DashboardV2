"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AdminThemesPanel } from "@/components/stalls/AdminThemesPanel";
import { AdminDomainsPanel } from "@/components/stalls/AdminDomainsPanel";
import { AdminCustomRequestsPanel } from "@/components/stalls/AdminCustomRequestsPanel";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Gift,
  Globe,
  Infinity as InfinityIcon,
  Lock,
  Pencil,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Wrench,
  X,
} from "lucide-react";
import { IssueInbox } from "@/components/issues/IssueInbox";
import { StallSheet } from "@/components/stalls/StallSheet";
import { StallDateTime } from "@/components/stalls/StallDateTime";
import { StallSelect } from "@/components/stalls/StallSelect";
import { StallFieldSelect } from "@/components/stalls/StallFieldSelect";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { STALL_REPORT_REASONS } from "@/lib/stalls/moderation";
import type { ModeratedShop } from "@/lib/admin/moderatedShops";
import {
  adminEarlyPayoutActiveLabel,
  STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES,
  type StallEarlyPayoutPolicy,
} from "@/lib/stalls/shipping";
import { getStallPlanLimits, type StallPlanTier } from "@/lib/stalls/plans";
import { sellerKindLabel } from "@/lib/stalls/sellerKind";
import { getPlan } from "@/lib/billing/plans";
import "@/components/stalls/stall-dashboard.css";

interface AdminStallRow {
  id: string;
  /** A store that was a stall: listed for its reports and safety tools, not stall plan tools. */
  upgraded?: boolean;
  name: string;
  subdomain: string | null;
  custom_domain?: string | null;
  custom_domain_working?: boolean;
  custom_domain_status?: string | null;
  custom_domain_ssl?: string | null;
  public_url?: string | null;
  owner_id: string;
  owner_email: string | null;
  owner_name: string | null;
  seller_type: string | null;
  trader_kind?: string | null;
  current_plan_name: string | null;
  plan_source: string | null;
  gifted_until: string | null;
  gift_note: string | null;
  unlimited_items?: boolean;
  unlimited_items_by?: string | null;
  unlimited_items_by_email?: string | null;
  unlimited_items_at?: string | null;
  buyer_protection_enabled?: boolean;
  buyer_protection_by?: string | null;
  buyer_protection_by_email?: string | null;
  buyer_protection_at?: string | null;
  early_payout_policy?: StallEarlyPayoutPolicy;
  completed_sales_count?: number;
  early_payout_active?: boolean;
  status_label: string;
  stall_open: boolean;
  stall_paused: boolean;
  stall_closed_reason: string | null;
  stall_closed_at: string | null;
  payouts_frozen: boolean;
  auto_flagged: boolean;
  auto_flag_reason: string | null;
  items_count: number;
  open_reports_count: number;
  total_reports_count: number;
  setup_request?: {
    id: string;
    status: "paid" | "in_progress" | "done" | "closed";
    active: boolean;
    package?: "items" | "styled";
    items_added_by_admin?: number;
    notes: string | null;
    paid_at: string;
    access_until: string;
    days_left: number;
    is_founder_override: boolean;
    override_reason: string | null;
  } | null;
  created_at: string;
}

interface AdminReportRow {
  id: string;
  store_id: string;
  shop: ModeratedShop | null;
  product_id: string | null;
  product_title: string | null;
  order_number: string | null;
  reporter_role: string;
  reporter_email: string | null;
  reason: string;
  details: string | null;
  photo_url: string | null;
  photo_urls?: string[];
  status: string;
  admin_action: string | null;
  admin_note: string | null;
  created_at: string;
}

interface AdminAuditRow {
  id: string;
  store_id: string;
  stall_name: string;
  admin_email: string | null;
  action: string;
  old_plan: string | null;
  new_plan: string | null;
  gifted_until: string | null;
  note: string | null;
  reason: string | null;
  created_at: string;
}

interface Dac7Row {
  store_id: string;
  stall_name: string;
  subdomain: string;
  seller_type: string;
  trader_kind?: string;
  seller_kind_label?: string;
  dac7_classification?: string;
  seller_email: string;
  currency: string;
  completed_orders_count: number;
  gross_consideration: string;
  eur_equivalent_approx: string;
  qualifies_30_sales: string;
  qualifies_2000_eur: string;
}

type ShopFilter = "all" | "store" | "stall";
type ReportAction = "warn" | "hide_item" | "freeze_payouts" | "unfreeze_payouts" | "pause" | "close" | "reopen" | "dismiss_report";

/** Websites that sell sit with the stores in the filter. */
const inShopFilter = (shop: ModeratedShop | null, filter: ShopFilter) =>
  filter === "all" || (shop ? (shop.kind === "stall") === (filter === "stall") : false);

const KIND_LABELS = { stall: "Stall", store: "Store", website: "Website" } as const;

type TabKey = "stalls" | "reports" | "refunds" | "domains" | "custom" | "themes" | "audit" | "dac7";
type FilterKey = "all" | "setup_booked" | "open" | "closed" | "gifted" | "reported" | "flagged";

const FILTER_OPTIONS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "setup_booked", label: "Setup booked" },
  { key: "open", label: "Open" },
  { key: "closed", label: "Closed" },
  { key: "gifted", label: "Gifted" },
  { key: "reported", label: "Reported" },
  { key: "flagged", label: "Auto-flagged" },
];

const REASON_LABELS = new Map<string, string>(STALL_REPORT_REASONS.map((r) => [r.value, r.label]));

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminStallsPage() {
  const [tab, setTab] = useState<TabKey>("stalls");
  // Custom stall requests nobody has opened yet: shown on the tab.
  const [customNew, setCustomNew] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");

  const [stalls, setStalls] = useState<AdminStallRow[]>([]);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [auditLog, setAuditLog] = useState<AdminAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // New paid domain orders (stall, store or website) and renewals waiting for an admin: shown on the Domains tab.
  const [domainQueue, setDomainQueue] = useState(0);
  useEffect(() => {
    let off = false;
    fetch("/api/admin/stalls/domains", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!off && j && Array.isArray(j.orders)) setDomainQueue(j.orders.length);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);

  // Plan picker sheet state
  const [giftTarget, setGiftTarget] = useState<AdminStallRow | null>(null);
  const [giftTier, setGiftTier] = useState<StallPlanTier>("plus");
  const [giftUntil, setGiftUntil] = useState("");
  const [giftNote, setGiftNote] = useState("");
  const [giftWarnMsg, setGiftWarnMsg] = useState<string | null>(null);
  const [giftSaving, setGiftSaving] = useState(false);

  // Unlimited items sheet state (admin override of the plan item cap)
  const [unlimTarget, setUnlimTarget] = useState<AdminStallRow | null>(null);
  const [unlimOn, setUnlimOn] = useState(false);
  const [unlimSaving, setUnlimSaving] = useState(false);
  // Buyer Protection sheet state (admin switch, default on)
  const [bpTarget, setBpTarget] = useState<AdminStallRow | null>(null);
  const [bpOn, setBpOn] = useState(true);
  const [bpSaving, setBpSaving] = useState(false);
  // Early payout ("All good") sheet state
  const [epTarget, setEpTarget] = useState<AdminStallRow | null>(null);
  const [epPolicy, setEpPolicy] = useState<StallEarlyPayoutPolicy>("automatic");
  const [epSaving, setEpSaving] = useState(false);

  // Paid Stall Setup Service + Founder override state
  const [canFounderOverride, setCanFounderOverride] = useState(false);
  const [setupBusyId, setSetupBusyId] = useState<string | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<AdminStallRow | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideSaving, setOverrideSaving] = useState(false);

  const [queue, setQueue] = useState<ModeratedShop[]>([]);
  const [shopFilter, setShopFilter] = useState<ShopFilter>("all");

  // Moderation sheet state
  const [modTarget, setModTarget] = useState<{
    storeId: string;
    stallName: string;
    action: "close" | "reopen" | "warn" | "pause" | "freeze_payouts" | "unfreeze_payouts" | "hide_item" | "dismiss_report";
    reportId?: string;
    productId?: string | null;
    productTitle?: string | null;
  } | null>(null);
  const [modReason, setModReason] = useState("");
  const [modSaving, setModSaving] = useState(false);

  // DAC7 state
  const currentYear = new Date().getUTCFullYear();
  const [dac7Year, setDac7Year] = useState<number>(currentYear);
  const [dac7Rows, setDac7Rows] = useState<Dac7Row[]>([]);
  const [dac7Loading, setDac7Loading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (filter !== "all") params.set("filter", filter);
      const res = await fetch(`/api/admin/stalls?${params.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not load stalls.");
      } else {
        setStalls(json.stalls ?? []);
        setReports(json.reports ?? []);
        setQueue(json.queue ?? []);
        setAuditLog(json.auditLog ?? []);
        setCanFounderOverride(json.can_founder_override === true);
      }
    } catch {
      setError("Network error while loading stalls.");
    } finally {
      setLoading(false);
    }
  }, [search, filter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadDac7Preview = useCallback(async (year: number) => {
    setDac7Loading(true);
    try {
      const res = await fetch(`/api/admin/stalls/dac7-export?year=${year}&format=json`);
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setDac7Rows(json.rows ?? []);
      }
    } finally {
      setDac7Loading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "dac7") {
      void loadDac7Preview(dac7Year);
    }
  }, [tab, dac7Year, loadDac7Preview]);

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === "open").length,
    [reports]
  );

  const shownReports = reports.filter((r) => inShopFilter(r.shop, shopFilter));
  const shownQueue = queue.filter((shop) => inShopFilter(shop, shopFilter));

  function askModeration(shop: ModeratedShop, action: ReportAction, report?: AdminReportRow) {
    setModReason("");
    setModTarget({
      storeId: shop.store_id,
      stallName: shop.name,
      action,
      reportId: report?.id,
      productId: action === "hide_item" ? report?.product_id : undefined,
      productTitle: action === "hide_item" ? report?.product_title : undefined,
    });
  }

  /** The buttons for a shop: on an open report, or on a flagged or held shop without one. */
  function shopActions(shop: ModeratedShop, report?: AdminReportRow) {
    const open = !report || report.status === "open";
    const held = shop.paused || shop.closed || shop.payouts_frozen;
    const plain = "min-h-[44px] rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-800";
    const button = (action: ReportAction, label: string, className = plain) => (
      <button type="button" onClick={() => askModeration(shop, action, report)} className={className}>
        {label}
      </button>
    );
    return (
      <div className="flex flex-wrap gap-2 pt-1">
        {shop.public_url ? (
          <a href={shop.public_url} target="_blank" rel="noreferrer" className={`${plain} inline-flex items-center`}>
            Open {shop.kind}
          </a>
        ) : null}
        {open ? button("warn", "Warn owner") : null}
        {open && report?.product_id ? button("hide_item", "Hide item") : null}
        {open && shop.can_freeze && !shop.payouts_frozen
          ? button("freeze_payouts", "Freeze payouts", "min-h-[44px] rounded-md border border-amber-300 bg-amber-50 px-3 text-sm font-semibold text-amber-900")
          : null}
        {shop.payouts_frozen ? button("unfreeze_payouts", "Unfreeze payouts") : null}
        {open && !shop.paused && !shop.closed ? button("pause", "Pause") : null}
        {open && !shop.closed
          ? button("close", `Close ${shop.kind}`, "min-h-[44px] rounded-md bg-red-600 px-3 text-sm font-semibold text-white")
          : null}
        {held ? button("reopen", "Reopen") : null}
        {report && report.status === "open" ? button("dismiss_report", "Dismiss") : null}
        {!report && shop.auto_flagged && !held ? button("dismiss_report", "Clear flag") : null}
      </div>
    );
  }

  function shopHeading(shop: ModeratedShop | null) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {shop ? KIND_LABELS[shop.kind] : "Unknown"}
        </span>
        <strong className="text-base text-slate-900">{shop?.name ?? "Unknown shop"}</strong>
        {shop?.closed || shop?.paused ? (
          <span className="text-xs font-semibold text-red-700">{shop.closed ? "Closed" : "Paused"}</span>
        ) : null}
        {shop?.payouts_frozen ? <span className="text-xs font-semibold text-amber-800">Payouts frozen</span> : null}
        {shop?.also_offline ? <span className="text-xs text-slate-500">Also offline: {shop.also_offline}</span> : null}
      </div>
    );
  }

  async function startEditStall(stall: AdminStallRow) {
    setSetupBusyId(stall.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/edit-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: stall.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not open this stall for editing.");
        return;
      }
      window.location.assign(json.redirect || "/dashboard/stall");
    } catch {
      setError("Network error while opening stall.");
    } finally {
      setSetupBusyId(null);
    }
  }

  async function markSetupDone(stall: AdminStallRow) {
    setSetupBusyId(stall.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/stalls/${stall.id}/setup-request`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "done" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not mark setup as done.");
        return;
      }
      setNotice(`Marked ${stall.name} setup as done and ended team access.`);
      await loadData();
    } catch {
      setError("Network error while marking setup as done.");
    } finally {
      setSetupBusyId(null);
    }
  }

  async function submitFounderOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!overrideTarget) return;
    setOverrideSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/edit-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: overrideTarget.id,
          founderOverride: true,
          reason: overrideReason,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not start founder override.");
        return;
      }
      setOverrideTarget(null);
      window.location.assign(json.redirect || "/dashboard/stall");
    } catch {
      setError("Network error while starting founder override.");
    } finally {
      setOverrideSaving(false);
    }
  }

  function openPlanPicker(stall: AdminStallRow) {
    const limits = getStallPlanLimits(stall.current_plan_name);
    setGiftTarget(stall);
    setGiftTier(stall.plan_source === "admin_gift" ? limits.tier : "plus");
    setGiftUntil(stall.gifted_until ? stall.gifted_until.slice(0, 10) : "");
    setGiftNote(stall.gift_note ?? "");
    setGiftWarnMsg(null);
  }

  async function submitGiftPlan(confirmCancelPaid = false) {
    if (!giftTarget) return;
    setGiftSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/stalls/${giftTarget.id}/plan-gift`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier: giftTier,
          giftedUntil: giftUntil || null,
          note: giftNote,
          confirmCancelPaid,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 409 && json.requiresConfirm) {
        setGiftWarnMsg(json.message);
        return;
      }
      if (!res.ok) {
        setError(json.error || "Could not update plan.");
      } else {
        setNotice(`Gifted ${giftTier.toUpperCase()} plan saved for ${giftTarget.name}.`);
        setGiftTarget(null);
        await loadData();
      }
    } catch {
      setError("Network error while saving plan.");
    } finally {
      setGiftSaving(false);
    }
  }

  function openUnlimited(stall: AdminStallRow) {
    setUnlimTarget(stall);
    setUnlimOn(stall.unlimited_items === true);
  }

  async function submitUnlimited() {
    if (!unlimTarget) return;
    setUnlimSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/stalls/${unlimTarget.id}/unlimited-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: unlimOn }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not update unlimited items.");
      } else {
        setNotice(
          unlimOn
            ? `${unlimTarget.name} now has unlimited items.`
            : `${unlimTarget.name} is back on its plan item limit.`
        );
        setUnlimTarget(null);
        await loadData();
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setUnlimSaving(false);
    }
  }

  function openBuyerProtection(stall: AdminStallRow) {
    setBpTarget(stall);
    setBpOn(stall.buyer_protection_enabled !== false);
  }

  function openEarlyPayout(stall: AdminStallRow) {
    setEpTarget(stall);
    setEpPolicy(stall.early_payout_policy ?? "automatic");
  }

  async function submitEarlyPayout() {
    if (!epTarget) return;
    setEpSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/stalls/${epTarget.id}/early-payout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policy: epPolicy }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not update early payout setting.");
      } else {
        setNotice(`Early payout setting updated for ${epTarget.name}.`);
        setEpTarget(null);
        await loadData();
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setEpSaving(false);
    }
  }

  async function submitBuyerProtection() {
    if (!bpTarget) return;
    setBpSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/stalls/${bpTarget.id}/buyer-protection`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: bpOn }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not update Buyer Protection.");
      } else {
        setNotice(
          bpOn
            ? `Buyer Protection is on for ${bpTarget.name}.`
            : `Buyer Protection is off for ${bpTarget.name}. New orders carry no Buyer Protection fee.`
        );
        setBpTarget(null);
        await loadData();
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setBpSaving(false);
    }
  }

  async function submitModeration(e: React.FormEvent) {
    e.preventDefault();
    if (!modTarget) return;
    setModSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/stalls/${modTarget.storeId}/moderate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: modTarget.action,
          reason: modReason,
          note: modReason,
          reportId: modTarget.reportId ?? null,
          productId: modTarget.productId ?? null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not apply action.");
      } else {
        setNotice(`Action "${modTarget.action.replace("_", " ")}" saved for ${modTarget.stallName}.`);
        setModTarget(null);
        setModReason("");
        await loadData();
      }
    } catch {
      setError("Network error while saving moderation action.");
    } finally {
      setModSaving(false);
    }
  }

  return (
    <div className="w-full space-y-6 overflow-x-hidden pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Reports &amp; Stalls</h1>
        <p className="text-muted-foreground">
          Buyer reports for stores and stalls, stall plans, and DAC7 / UK DPR exports
        </p>
      </div>

      {/* Same segmented tabs as the rest of admin; scrolls sideways on phones */}
      <nav
        aria-label="Stalls admin sections"
        className="flex max-w-full gap-1 overflow-x-auto rounded-md bg-muted p-1 text-muted-foreground sm:inline-flex"
      >
        {(
          [
            { key: "stalls", label: `Stalls (${stalls.length})` },
            { key: "reports", label: `Reports${openReportsCount > 0 ? ` (${openReportsCount})` : ""}` },
            { key: "refunds", label: "Refund requests" },
            { key: "domains", label: `Domains${domainQueue > 0 ? ` (${domainQueue})` : ""}` },
            { key: "custom", label: `Custom requests${customNew > 0 ? ` (${customNew})` : ""}` },
            { key: "themes", label: "Themes" },
            { key: "audit", label: "Audit log" },
            { key: "dac7", label: "DAC7 / UK DPR" },
          ] as const
        ).map((item) => {
          const isActive = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => setTab(item.key)}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-sm px-3 text-sm font-medium transition-all ${
                isActive
                  ? "bg-background text-foreground shadow-sm"
                  : "hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {error ? (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {tab === "stalls" ? (
        <section className="space-y-6">
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    type="search"
                    inputMode="search"
                    autoComplete="off"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search stalls, domains or emails..."
                    aria-label="Search stalls"
                    className="min-h-[44px] pl-9 pr-11"
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Clear search"
                      className="absolute right-0 top-0 flex h-full w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <Select value={filter} onValueChange={(v) => setFilter(v as FilterKey)}>
                  <SelectTrigger className="min-h-[44px] w-full sm:w-[200px]" aria-label="Filter stalls">
                    <SelectValue placeholder="All stalls" />
                  </SelectTrigger>
                  <SelectContent>
                    {FILTER_OPTIONS.map((f) => (
                      <SelectItem key={f.key} value={f.key}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">
                {loading ? "Stalls" : `${stalls.length} ${stalls.length === 1 ? "stall" : "stalls"}`}
              </CardTitle>
            </CardHeader>
            <CardContent>
          {loading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading stalls">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : stalls.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-lg font-medium text-muted-foreground">No stalls found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {search || filter !== "all" ? "Try another search or filter." : "Stalls show up here once sellers open them."}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto rounded-md border md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b text-sm text-muted-foreground">
                      <th className="h-12 px-4 font-medium">Stall</th>
                      <th className="h-12 px-4 font-medium">Plan</th>
                      <th className="h-12 px-4 font-medium">Status &amp; flags</th>
                      <th className="h-12 px-4 font-medium">Items / reports</th>
                      <th className="h-12 px-4 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stalls.map((s) => {
                      const plan = s.upgraded
                        ? { shortLabel: getPlan(s.current_plan_name).displayName }
                        : getStallPlanLimits(s.current_plan_name);
                      const isClosed = !s.stall_open || s.stall_paused || Boolean(s.stall_closed_at);
                      const isGifted = s.plan_source === "admin_gift";
                      return (
                        <tr key={s.id} className="transition-colors hover:bg-muted/50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{s.name}</div>
                            {s.upgraded ? (
                              <div className="text-xs font-semibold text-slate-700">Store, was a stall</div>
                            ) : null}
                            {s.custom_domain ? (
                              <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                                <Globe
                                  className={`h-3 w-3 shrink-0 ${
                                    s.custom_domain_working
                                      ? "text-emerald-600"
                                      : s.custom_domain_status === "failed"
                                        ? "text-red-600"
                                        : "text-amber-600"
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>{s.custom_domain}</span>
                              </div>
                            ) : null}
                            <div className="text-xs text-slate-500">
                              {s.subdomain ? `${s.subdomain}.pixeocommerce.com` : "No link"} ·{" "}
                              {s.owner_name && s.owner_email
                                ? `${s.owner_name} (${s.owner_email})`
                                : s.owner_name || s.owner_email || "No email"}{" "}
                              · {sellerKindLabel(s.seller_type, s.trader_kind)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-slate-900">{plan.shortLabel}</span>
                              {isGifted ? (
                                <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                                  <Gift className="h-3 w-3" aria-hidden="true" />
                                  Gifted
                                </span>
                              ) : null}
                              {s.unlimited_items ? (
                                <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700">
                                  <InfinityIcon className="h-3 w-3" aria-hidden="true" />
                                  Unlimited items
                                </span>
                              ) : null}
                              {s.buyer_protection_enabled === false ? (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                  Buyer Protection off
                                </span>
                              ) : null}
                            </div>
                            {isGifted && s.gifted_until ? (
                              <div className="text-xs text-slate-500">Ends {formatShortDate(s.gifted_until)}</div>
                            ) : null}
                            {s.gift_note ? (
                              <div className="text-xs text-slate-500">Note: {s.gift_note}</div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <span
                                className={`rounded px-2.5 py-0.5 text-xs font-semibold ${
                                  s.status_label === "Open" ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-800"
                                }`}
                              >
                                {s.status_label}
                              </span>
                              {s.auto_flagged ? (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                  Flagged
                                </span>
                              ) : null}
                              {s.payouts_frozen ? (
                                <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                                  <Lock className="h-3 w-3" aria-hidden="true" />
                                  Payouts frozen
                                </span>
                              ) : null}
                              {s.setup_request?.active ? (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
                                  <Wrench className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  {s.setup_request.package === "styled" ? "Setup + styling" : "Setup"} · {s.setup_request.days_left}d left
                                </span>
                              ) : null}
                            </div>
                            {s.setup_request?.active && s.setup_request.notes ? (
                              <div className="mt-1 text-xs text-slate-700">
                                Setup notes: {s.setup_request.notes}
                              </div>
                            ) : null}
                            {s.stall_closed_reason ? (
                              <div className="mt-1 text-xs text-slate-500">Reason: {s.stall_closed_reason}</div>
                            ) : s.auto_flag_reason ? (
                              <div className="mt-1 text-xs text-amber-700">{s.auto_flag_reason}</div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <div>{s.items_count} {s.items_count === 1 ? "item" : "items"}</div>
                            <div className="text-xs text-slate-500">
                              {s.open_reports_count} open / {s.total_reports_count} total reports
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-2">
                              {s.setup_request?.active ? (
                                <button
                                  type="button"
                                  disabled={setupBusyId === s.id}
                                  onClick={() => void startEditStall(s)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  Edit
                                </button>
                              ) : canFounderOverride && !s.upgraded ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOverrideReason("");
                                    setOverrideTarget(s);
                                  }}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  Edit
                                </button>
                              ) : null}
                              {s.public_url ? (
                                <a
                                  href={s.public_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={
                                    isClosed
                                      ? "Opens the closed stall page in a new tab"
                                      : `Opens ${s.public_url} in a new tab`
                                  }
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                  {s.upgraded ? "Open store" : "Open stall"}
                                </a>
                              ) : null}
                              {s.setup_request?.active ? (
                                <button
                                  type="button"
                                  disabled={setupBusyId === s.id}
                                  onClick={() => void markSetupDone(s)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-teal-300 bg-teal-50 px-3 text-xs font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-60"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Mark setup done
                                </button>
                              ) : null}
                              {s.upgraded ? null : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openPlanPicker(s)}
                                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    Gift plan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openUnlimited(s)}
                                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    Unlimited items
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openBuyerProtection(s)}
                                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    Buyer Protection
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openEarlyPayout(s)}
                                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus-visible:outline-none focus:ring-0"
                              >
                                Early payout
                              </button>
                              {isClosed ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModReason("");
                                    setModTarget({ storeId: s.id, stallName: s.name, action: "reopen" });
                                  }}
                                  className="min-h-[36px] rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  Reopen
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModReason("");
                                    setModTarget({ storeId: s.id, stallName: s.name, action: "close" });
                                  }}
                                  className="min-h-[36px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                                >
                                  Close
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards (360/390px) */}
              <div className="space-y-3 md:hidden">
                {stalls.map((s) => {
                  const plan = s.upgraded
                    ? { shortLabel: getPlan(s.current_plan_name).displayName }
                    : getStallPlanLimits(s.current_plan_name);
                  const isClosed = !s.stall_open || s.stall_paused || Boolean(s.stall_closed_at);
                  const isGifted = s.plan_source === "admin_gift";
                  return (
                    <article key={s.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-bold text-slate-900">{s.name}</h2>
                          {s.upgraded ? (
                            <p className="text-xs font-semibold text-slate-700">Store, was a stall</p>
                          ) : null}
                          {s.custom_domain ? (
                            <p className="inline-flex max-w-full items-center gap-1 truncate text-xs font-medium text-slate-700">
                              <Globe
                                className={`h-3 w-3 shrink-0 ${
                                  s.custom_domain_working
                                    ? "text-emerald-600"
                                    : s.custom_domain_status === "failed"
                                      ? "text-red-600"
                                      : "text-amber-600"
                                }`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{s.custom_domain}</span>
                            </p>
                          ) : null}
                          <p className="truncate text-xs text-slate-500">
                            {s.subdomain ? `${s.subdomain}.pixeocommerce.com` : "No link"}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {s.owner_name && s.owner_email
                              ? `${s.owner_name} (${s.owner_email})`
                              : s.owner_name || s.owner_email || "No email"}{" "}
                            · {sellerKindLabel(s.seller_type, s.trader_kind)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2.5 py-1 text-xs font-semibold ${
                            s.status_label === "Open" ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {s.status_label}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-xs">
                        <span className="rounded bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
                          {plan.shortLabel}
                        </span>
                        {isGifted ? (
                          <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700">
                            <Gift className="h-3 w-3" aria-hidden="true" />
                            Gifted{s.gifted_until ? ` · ${formatShortDate(s.gifted_until)}` : ""}
                          </span>
                        ) : null}
                        {s.unlimited_items ? (
                          <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-2.5 py-1 font-semibold text-violet-700">
                            <InfinityIcon className="h-3 w-3" aria-hidden="true" />
                            Unlimited items
                          </span>
                        ) : null}
                        {s.buyer_protection_enabled === false ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            Buyer Protection off
                          </span>
                        ) : null}
                        {s.auto_flagged ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Flagged
                          </span>
                        ) : null}
                        {s.payouts_frozen ? (
                          <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2.5 py-1 font-semibold text-red-700">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Payouts frozen
                          </span>
                        ) : null}
                        {s.setup_request?.active ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-teal-200 bg-teal-50 px-2.5 py-1 font-semibold text-teal-800">
                            <Wrench className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {s.setup_request.package === "styled" ? "Setup + styling" : "Setup"} · {s.setup_request.days_left}d left
                          </span>
                        ) : null}
                      </div>

                      {s.setup_request?.active && s.setup_request.notes ? (
                        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <strong>Setup notes:</strong> {s.setup_request.notes}
                        </div>
                      ) : null}

                      <div className="text-xs text-slate-600">
                        {s.items_count} {s.items_count === 1 ? "item" : "items"} · {s.open_reports_count} open reports
                        {s.gift_note ? ` · Note: ${s.gift_note}` : ""}
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {s.setup_request?.active ? (
                          <button
                            type="button"
                            disabled={setupBusyId === s.id}
                            onClick={() => void startEditStall(s)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white disabled:opacity-60"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                            Edit
                          </button>
                        ) : canFounderOverride && !s.upgraded ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOverrideReason("");
                              setOverrideTarget(s);
                            }}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                            Edit
                          </button>
                        ) : null}
                        {s.public_url ? (
                          <a
                            href={s.public_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={
                              isClosed
                                ? "Opens the closed stall page in a new tab"
                                : `Opens ${s.public_url} in a new tab`
                            }
                            className={`${
                              s.setup_request?.active || (canFounderOverride && !s.upgraded) ? "" : "col-span-2 "
                            }inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800`}
                          >
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            {s.upgraded ? "Open store" : "Open stall"}
                          </a>
                        ) : null}
                        {s.setup_request?.active ? (
                          <button
                            type="button"
                            disabled={setupBusyId === s.id}
                            onClick={() => void markSetupDone(s)}
                            className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-teal-300 bg-teal-50 px-3 text-sm font-semibold text-teal-900 disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Mark done
                          </button>
                        ) : null}
                        {s.upgraded ? null : (
                          <>
                            <button
                              type="button"
                              onClick={() => openPlanPicker(s)}
                              className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
                            >
                              Gift plan
                            </button>
                            <button
                              type="button"
                              onClick={() => openUnlimited(s)}
                              className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
                            >
                              Unlimited items
                            </button>
                            <button
                              type="button"
                              onClick={() => openBuyerProtection(s)}
                              className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
                            >
                              Buyer Protection
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openEarlyPayout(s)}
                          className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:outline-none focus-visible:outline-none focus:ring-0"
                        >
                          Early payout
                        </button>
                        {isClosed ? (
                          <button
                            type="button"
                            onClick={() => {
                              setModReason("");
                              setModTarget({ storeId: s.id, stallName: s.name, action: "reopen" });
                            }}
                            className="min-h-[44px] rounded-md bg-emerald-600 px-3 text-sm font-semibold text-white"
                          >
                            Reopen
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setModReason("");
                              setModTarget({ storeId: s.id, stallName: s.name, action: "close" });
                            }}
                            className="min-h-[44px] rounded-md bg-red-600 px-3 text-sm font-semibold text-white"
                          >
                            {s.upgraded ? "Close store" : "Close stall"}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
            </CardContent>
          </Card>
        </section>
      ) : null}

      {tab === "reports" ? (
        <section className="space-y-3">
          <div aria-label="Show reports for" role="group" className="inline-flex gap-1 rounded-md bg-muted p-1 text-muted-foreground">
            {(
              [
                ["all", "All"],
                ["store", "Stores"],
                ["stall", "Stalls"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={shopFilter === key}
                onClick={() => setShopFilter(key)}
                className={`min-h-[40px] rounded-sm px-4 text-sm font-medium ${
                  shopFilter === key ? "bg-background text-foreground shadow-sm" : "hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {shownQueue.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Flagged, paused or closed</h2>
              {shownQueue.map((shop) => (
                <article key={shop.store_id} className="space-y-2 rounded-lg border border-amber-200 bg-white p-4">
                  {shopHeading(shop)}
                  {shop.auto_flagged ? (
                    <p className="text-sm text-slate-700">
                      {shop.auto_flag_reason
                        ? `Flagged automatically: ${shop.auto_flag_reason}`
                        : "Flagged automatically, no reason was saved"}
                    </p>
                  ) : null}
                  {shopActions(shop)}
                </article>
              ))}
              <h2 className="pt-2 text-sm font-semibold text-slate-900">Reports</h2>
            </div>
          ) : null}
          {shownReports.length === 0 ? (
            <div className="rounded-md border border-slate-200 bg-white p-6 text-sm text-slate-500">
              No buyer or seller reports yet.
            </div>
          ) : (
            shownReports.map((r) => (
              <article key={r.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    {shopHeading(r.shop)}
                    <p className="mt-1 text-sm font-medium text-slate-800">
                      {REASON_LABELS.get(r.reason) || r.reason}
                      {r.product_title ? ` · Item: ${r.product_title}` : ""}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">
                    <span className="capitalize">{r.status}</span> · {formatShortDate(r.created_at)}
                  </span>
                </div>

                {r.details ? <p className="text-sm text-slate-700">{r.details}</p> : null}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  {r.order_number ? <span>Order: {r.order_number}</span> : null}
                  {r.reporter_email ? <span>Reporter: {r.reporter_email}</span> : null}
                </div>

                {(() => {
                  const reportPhotos =
                    r.photo_urls && r.photo_urls.length > 0
                      ? r.photo_urls
                      : r.photo_url
                      ? [r.photo_url]
                      : [];
                  if (reportPhotos.length === 0) return null;
                  return (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {reportPhotos.map((url, idx) => (
                        <a
                          key={`${r.id}-photo-${idx}`}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="block h-16 w-16 overflow-hidden rounded-md border border-slate-200 bg-slate-100"
                        >
                          <img
                            src={url}
                            alt={`Report evidence ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  );
                })()}

                {r.status !== "open" && r.admin_action ? (
                  <p className="text-xs text-slate-500">
                    Action: {r.admin_action.replace(/_/g, " ")} {r.admin_note ? `· ${r.admin_note}` : ""}
                  </p>
                ) : null}
                {r.shop ? shopActions(r.shop, r) : null}
              </article>
            ))
          )}
        </section>
      ) : null}

      {tab === "refunds" ? (
        <section className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Stall requests the seller did not answer in time, or the buyer sent to us, are decided here. Stores decide their own: you can advise both sides.
          </p>
          <IssueInbox role="admin" base="/api/admin/issues" />
        </section>
      ) : null}

      {tab === "domains" ? <AdminDomainsPanel onNotice={setNotice} onQueueCount={setDomainQueue} /> : null}

      {tab === "custom" ? <AdminCustomRequestsPanel onNotice={setNotice} onNewCount={setCustomNew} /> : null}

      {tab === "themes" ? <AdminThemesPanel onNotice={setNotice} /> : null}

      {tab === "audit" ? (
        <section className="space-y-3">
          {auditLog.length === 0 ? (
            <div className="rounded-md border border-slate-200 bg-white p-6 text-sm text-slate-500">
              No admin plan or moderation changes logged yet.
            </div>
          ) : (
            auditLog.map((a) => (
              <article key={a.id} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-slate-900">
                    {a.stall_name} · {a.action.replace(/_/g, " ")}
                  </strong>
                  <span className="text-xs text-slate-500">{formatShortDate(a.created_at)}</span>
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  By {a.admin_email || "System"}
                  {a.old_plan || a.new_plan ? ` · ${a.old_plan || "none"} -> ${a.new_plan || "none"}` : ""}
                  {a.gifted_until ? ` · Ends ${formatShortDate(a.gifted_until)}` : ""}
                </div>
                {a.reason || a.note ? (
                  <p className="mt-1 text-xs text-slate-700">{a.reason || a.note}</p>
                ) : null}
              </article>
            ))
          )}
        </section>
      ) : null}

      {tab === "dac7" ? (
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">DAC7 / UK DPR yearly export</h2>
              <p className="text-sm text-slate-600">
                Includes stall sellers with 30+ completed sales or €2,000+ gross consideration in the selected year.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-28">
                <StallFieldSelect
                  aria-label="Tax year"
                  value={String(dac7Year)}
                  onValueChange={(v) => setDac7Year(Number(v))}
                  options={[currentYear - 1, currentYear, currentYear + 1].map((y) => ({ value: String(y), label: String(y) }))}
                />
              </div>
              <a
                href={`/api/admin/stalls/dac7-export?year=${dac7Year}&format=csv`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Export CSV</span>
              </a>
            </div>
          </div>

          {dac7Loading ? (
            <p className="text-sm text-slate-500">Checking qualifying sellers for {dac7Year}...</p>
          ) : dac7Rows.length === 0 ? (
            <p className="text-sm text-slate-500">
              No sellers crossed 30+ sales or €2,000+ in {dac7Year} yet.
            </p>
          ) : (
            <div className="space-y-2">
              {dac7Rows.map((row) => (
                <div key={row.store_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 p-3 text-sm">
                  <div>
                    <strong className="text-slate-900">{row.stall_name}</strong>
                    <div className="text-xs text-slate-500">
                      {row.seller_email || "No email"} · {row.seller_kind_label || sellerKindLabel(row.seller_type, row.trader_kind)}
                      {row.dac7_classification === "missing" ? " · DAC7 type missing" : row.dac7_classification ? ` · DAC7: ${row.dac7_classification}` : ""}
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-700">
                    <div>
                      {row.completed_orders_count} sales · {row.currency} {row.gross_consideration}
                    </div>
                    <div className="text-slate-500">Approx €{row.eur_equivalent_approx}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Admin plan picker sheet */}
      <StallSheet
        open={Boolean(giftTarget)}
        onClose={() => setGiftTarget(null)}
        title={giftTarget ? `Gift plan: ${giftTarget.name}` : "Gift plan"}
      >
        <div className="space-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-slate-800">Plan</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { tier: "basic", label: "Basic" },
                  { tier: "plus", label: "Plus" },
                  { tier: "pro", label: "Pro" },
                ] as const
              ).map(({ tier, label }) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setGiftTier(tier)}
                  className={`min-h-[44px] rounded-md border px-2.5 text-center text-xs font-semibold sm:text-sm ${
                    giftTier === tier
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="block space-y-1.5">
            <span id="gift-until-label" className="text-sm font-semibold text-slate-800">End date (blank = no end)</span>
            <StallDateTime dateOnly optional labelledBy="gift-until-label" placeholder="No end date" value={giftUntil} onChange={setGiftUntil} />
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-800">Note (optional)</span>
            <input
              type="text"
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              placeholder="e.g. friend"
              className="min-h-[44px] w-full rounded-md border border-slate-200 px-3 text-base text-slate-900"
            />
          </label>

          {giftWarnMsg ? (
            <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {giftWarnMsg}
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setGiftTarget(null)}
              className="min-h-[44px] rounded-md border border-slate-200 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            {giftWarnMsg ? (
              <button
                type="button"
                disabled={giftSaving}
                onClick={() => submitGiftPlan(true)}
                className="min-h-[44px] rounded-md bg-amber-600 px-4 text-sm font-semibold text-white"
              >
                {giftSaving ? "Saving..." : "Confirm & cancel paid plan"}
              </button>
            ) : (
              <button
                type="button"
                disabled={giftSaving}
                onClick={() => submitGiftPlan(false)}
                className="min-h-[44px] rounded-md bg-slate-900 px-4 text-sm font-semibold text-white"
              >
                {giftSaving ? "Saving..." : "Save free plan"}
              </button>
            )}
          </div>
        </div>
      </StallSheet>

      {/* Unlimited items sheet */}
      <StallSheet
        open={Boolean(unlimTarget)}
        onClose={() => setUnlimTarget(null)}
        title={unlimTarget ? `Unlimited items: ${unlimTarget.name}` : "Unlimited items"}
      >
        {unlimTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Lifts the item limit of the {getStallPlanLimits(unlimTarget.current_plan_name).shortLabel} plan for
              this stall only. The owner sees Unlimited instead of the limit, and gets no upgrade prompts.
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={unlimOn}
              onClick={() => setUnlimOn((v) => !v)}
              className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <InfinityIcon className="h-5 w-5 text-violet-700" aria-hidden="true" />
                Unlimited items
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  unlimOn ? "bg-violet-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    unlimOn ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </span>
            </button>
            <p className="text-xs text-slate-500" data-testid="unlimited-items-meta">
              {unlimTarget.unlimited_items_at
                ? `Last changed by ${unlimTarget.unlimited_items_by_email || "an admin"} on ${formatShortDate(
                    unlimTarget.unlimited_items_at
                  )}.`
                : "Not changed yet. This stall uses its plan item limit."}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setUnlimTarget(null)}
                className="min-h-[44px] rounded-md border border-slate-200 px-4 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unlimSaving || unlimOn === (unlimTarget.unlimited_items === true)}
                onClick={submitUnlimited}
                className="min-h-[44px] rounded-md bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {unlimSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        ) : null}
      </StallSheet>

      {/* Buyer Protection sheet */}
      <StallSheet
        open={Boolean(bpTarget)}
        onClose={() => setBpTarget(null)}
        title={bpTarget ? `Buyer Protection: ${bpTarget.name}` : "Buyer Protection"}
      >
        {bpTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              On by default. When off, new orders from this stall carry no Buyer Protection fee, prices show the
              item price, and buyers see no Buyer Protection wording. Orders already placed keep the fee they paid.
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={bpOn}
              onClick={() => setBpOn((v) => !v)}
              className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="h-5 w-5 text-violet-700" aria-hidden="true" />
                Buyer Protection
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  bpOn ? "bg-violet-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    bpOn ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </span>
            </button>
            <p className="text-xs text-slate-500" data-testid="buyer-protection-meta">
              {bpTarget.buyer_protection_at
                ? `Last changed by ${bpTarget.buyer_protection_by_email || "an admin"} on ${formatShortDate(
                    bpTarget.buyer_protection_at
                  )}.`
                : "Not changed yet. Buyer Protection is on for this stall."}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setBpTarget(null)}
                className="min-h-[44px] rounded-md border border-slate-200 px-4 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bpSaving || bpOn === (bpTarget.buyer_protection_enabled !== false)}
                onClick={submitBuyerProtection}
                className="min-h-[44px] rounded-md bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {bpSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        ) : null}
      </StallSheet>

      {/* Early payout on All good sheet */}
      <StallSheet
        open={Boolean(epTarget)}
        onClose={() => setEpTarget(null)}
        title="Early payout when the buyer taps All good"
      >
        {epTarget ? (
          <div className="space-y-4">
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
              <div className="font-semibold text-slate-900">{epTarget.name}</div>
              <div className="mt-1 text-xs text-slate-600" data-testid="early-payout-count">
                {Math.min(epTarget.completed_sales_count ?? 0, STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES)} of {STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES} completed sales
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-800" data-testid="early-payout-active-rule">
                Current rule:{" "}
                {adminEarlyPayoutActiveLabel({
                  policy: epTarget.early_payout_policy ?? "automatic",
                  completedSales: epTarget.completed_sales_count ?? 0,
                })}
              </div>
            </div>
            <div className="block space-y-1.5" data-testid="early-payout-select">
              <span id="early-payout-label" className="text-sm font-medium text-slate-900">Early payout when the buyer taps All good</span>
              <StallSelect
                labelledBy="early-payout-label"
                value={epPolicy}
                onChange={(v) => setEpPolicy(v as StallEarlyPayoutPolicy)}
                options={[
                  { value: "automatic", label: "Automatic (default)" },
                  { value: "always", label: "Always allow" },
                  { value: "never", label: "Never allow" },
                ]}
              />
            </div>
            <p className="text-xs text-slate-600">
              Automatic waits for the 7-day hold until the stall has {STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES} completed
              sales without refunds or disputes. Orders already confirmed while waiting keep their release date.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEpTarget(null)}
                className="min-h-[44px] rounded-md border border-slate-200 px-4 text-sm font-semibold text-slate-700 focus:outline-none focus-visible:outline-none focus:ring-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={epSaving || epPolicy === (epTarget.early_payout_policy ?? "automatic")}
                onClick={submitEarlyPayout}
                className="min-h-[44px] rounded-md bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50 focus:outline-none focus-visible:outline-none focus:ring-0"
              >
                {epSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        ) : null}
      </StallSheet>

      {/* Moderation confirmation sheet */}
      <StallSheet
        open={Boolean(modTarget)}
        onClose={() => setModTarget(null)}
        title={
          modTarget
            ? `${modTarget.action.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}: ${modTarget.stallName}`
            : "Moderate shop"
        }
      >
        <form onSubmit={submitModeration} className="space-y-4">
          {modTarget?.productTitle ? (
            <p className="text-sm text-slate-600">Item: {modTarget.productTitle}</p>
          ) : null}
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-800">
              {modTarget?.action === "close" || modTarget?.action === "warn" ? "Reason (required)" : "Note (optional)"}
            </span>
            <textarea
              rows={3}
              value={modReason}
              onChange={(e) => setModReason(e.target.value)}
              required={modTarget?.action === "close" || modTarget?.action === "warn"}
              placeholder="Explain the decision..."
              className="w-full rounded-md border border-slate-200 p-3 text-base text-slate-900"
            />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModTarget(null)}
              className="min-h-[44px] rounded-md border border-slate-200 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={modSaving}
              className="min-h-[44px] rounded-md bg-slate-900 px-4 text-sm font-semibold text-white"
            >
              {modSaving ? "Saving..." : "Confirm"}
            </button>
          </div>
        </form>
      </StallSheet>

      <StallSheet
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title={overrideTarget ? `Edit ${overrideTarget.name}` : "Edit stall"}
      >
        <form onSubmit={submitFounderOverride} className="space-y-4">
          <p className="text-sm text-slate-600">
            This stall has not booked the Stall Setup Service. You can edit it for 24 hours, and your reason is saved in
            the audit log.
          </p>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-800">Reason (required)</span>
            <textarea
              rows={3}
              required
              minLength={5}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Why are you editing this stall?"
              className="w-full rounded-md border border-slate-200 p-3 text-base text-slate-900"
            />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setOverrideTarget(null)}
              className="min-h-[44px] rounded-md border border-slate-200 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={overrideSaving}
              className="min-h-[44px] rounded-md bg-slate-900 px-4 text-sm font-semibold text-white"
            >
              {overrideSaving ? "Opening..." : "Start editing"}
            </button>
          </div>
        </form>
      </StallSheet>
    </div>
  );
}
