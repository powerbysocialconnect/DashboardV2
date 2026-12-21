"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { StallSheet } from "@/components/stalls/StallSheet";

export type AdminDomainOrderStatus =
  | "awaiting_payment"
  | "domain_upgrade_needed"
  | "purchased_dns_pending"
  | "connecting"
  | "active"
  | "cannot_register"
  | "refunded"
  | "cancelled";

export type AdminDomainAction =
  | "mark_purchased_dns_pending"
  | "connect_vercel"
  | "mark_active"
  | "cannot_register_refund"
  | "mark_renewed";

export interface AdminDomainContact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address1: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  companyName?: string;
}

export interface AdminDomainOrderRow {
  id: string;
  store_id: string;
  /** stall, store or website. Old rows have no lane and are stalls. */
  lane?: "stall" | "store" | "website";
  stall_name: string;
  stall_subdomain: string | null;
  owner_name: string | null;
  owner_email: string | null;
  domain: string;
  years: number;
  amount_paid_minor: number;
  currency: string;
  status: AdminDomainOrderStatus;
  availability?: "available" | "unconfirmed";
  contact: AdminDomainContact | null;
  admin_note: string | null;
  refunded: boolean;
  days_to_expiry?: number | null;
  renewal_due?: boolean;
  created_at: string;
  updated_at: string;
}

type FilterKey = "queue" | "all" | "active" | "refunded";
type LaneFilterKey = "all" | "stall" | "store" | "website";

const LANE_META: Record<"stall" | "store" | "website", { label: string; badgeClass: string }> = {
  stall: { label: "Stall", badgeClass: "border-violet-200 bg-violet-50 text-violet-800" },
  store: { label: "Store", badgeClass: "border-blue-200 bg-blue-50 text-blue-800" },
  website: { label: "Website", badgeClass: "border-teal-200 bg-teal-50 text-teal-800" },
};

const STATUS_META: Record<
  AdminDomainOrderStatus,
  { label: string; badgeClass: string }
> = {
  awaiting_payment: {
    label: "Awaiting payment",
    badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
  },
  domain_upgrade_needed: {
    label: "Domain upgrade needed",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-900",
  },
  purchased_dns_pending: {
    label: "Purchased, DNS pending",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-900",
  },
  connecting: {
    label: "Connecting",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-900",
  },
  active: {
    label: "Active",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  cannot_register: {
    label: "Cannot register",
    badgeClass: "border-red-200 bg-red-50 text-red-800",
  },
  refunded: {
    label: "Refunded",
    badgeClass: "border-red-200 bg-red-50 text-red-800",
  },
  cancelled: {
    label: "Cancelled",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
  },
};

function formatMoney(minor: number, currency = "GBP"): string {
  const value = minor / 100;
  const symbol =
    currency === "GBP"
      ? "£"
      : currency === "USD"
        ? "$"
        : currency === "EUR"
          ? "€"
          : `${currency} `;
  return Number.isInteger(value) ? `${symbol}${value}` : `${symbol}${value.toFixed(2)}`;
}

function formatAge(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "just now";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatContactSummary(c: AdminDomainContact | null): string {
  if (!c) return "No contact details";
  return [
    `${c.firstName} ${c.lastName}`.trim(),
    c.companyName,
    c.email,
    c.phone,
    [c.address1, c.city, c.state, c.zip, c.country].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function AdminDomainsPanel({
  onNotice,
  onQueueCount,
}: {
  onNotice: (msg: string | null) => void;
  /** Tells the page how many orders need an admin, for the tab badge. */
  onQueueCount?: (n: number) => void;
}) {
  const [orders, setOrders] = useState<AdminDomainOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("queue");
  const [laneFilter, setLaneFilter] = useState<LaneFilterKey>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [refundTarget, setRefundTarget] = useState<AdminDomainOrderRow | null>(null);
  const [refundReason, setRefundReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/stalls/domains?status=all", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not load domain orders.");
        setOrders([]);
      } else {
        setOrders((json.orders ?? []) as AdminDomainOrderRow[]);
      }
    } catch {
      setError("Network error while loading domain orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const byLane =
      laneFilter === "all"
        ? orders
        : orders.filter((o) => (o.lane ?? "stall") === laneFilter);
    if (filter === "all") return byLane;
    if (filter === "active") return byLane.filter((o) => o.status === "active");
    if (filter === "refunded") {
      return byLane.filter(
        (o) =>
          o.refunded ||
          o.status === "refunded" ||
          o.status === "cannot_register" ||
          o.status === "cancelled"
      );
    }
    return byLane.filter(
      (o) =>
        o.status === "domain_upgrade_needed" ||
        o.status === "purchased_dns_pending" ||
        o.status === "connecting" ||
        o.renewal_due === true
    );
  }, [orders, filter, laneFilter]);

  const queueCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === "domain_upgrade_needed" ||
          o.status === "purchased_dns_pending" ||
          o.status === "connecting" ||
          o.renewal_due === true
      ).length,
    [orders]
  );

  useEffect(() => {
    if (!loading) onQueueCount?.(queueCount);
  }, [loading, queueCount, onQueueCount]);

  async function runAction(
    order: AdminDomainOrderRow,
    action: AdminDomainAction,
    reason?: string
  ) {
    const key = `${order.id}:${action}`;
    setBusyKey(key);
    setError(null);
    onNotice(null);
    try {
      const res = await fetch(`/api/admin/stalls/domains/${encodeURIComponent(order.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(reason?.trim() ? { reason: reason.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not update domain order.");
      } else {
        const label =
          action === "mark_purchased_dns_pending"
            ? "Marked purchased, DNS pending"
            : action === "connect_vercel"
              ? "Connected to Vercel"
              : action === "mark_active"
                ? "Marked active and emailed owner"
                : action === "mark_renewed"
                  ? "Marked renewed for another year"
                  : "Refunded in full via Stripe";
        onNotice(json.message || `${order.domain}: ${label}.`);
        setRefundTarget(null);
        setRefundReason("");
        await load();
      }
    } catch {
      setError("Network error while updating domain order.");
    } finally {
      setBusyKey(null);
    }
  }

  function copyContact(order: AdminDomainOrderRow) {
    const text = formatContactSummary(order.contact);
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(order.id);
      setTimeout(() => setCopiedId((prev) => (prev === order.id ? null : prev)), 1500);
    });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Manual domain fulfilment</h2>
          <p className="text-sm text-slate-600">
            Buy paid domains in the owner&apos;s name at Cloudflare (cheapest renewal), update DNS, connect to Vercel, then mark active. Each order shows whether it is for a stall, a store or a website.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "queue", label: `Needs action (${queueCount})` },
              { key: "active", label: "Active" },
              { key: "refunded", label: "Refunded" },
              { key: "all", label: `All (${orders.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`min-h-[44px] rounded-full px-3.5 text-sm font-semibold ${
                filter === item.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Filter by lane">
          {(
            [
              { key: "all", label: "All lanes" },
              { key: "stall", label: "Stalls" },
              { key: "store", label: "Stores" },
              { key: "website", label: "Websites" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setLaneFilter(item.key)}
              className={`min-h-[36px] rounded-full px-3 text-xs font-semibold ${
                laneFilter === item.key
                  ? "bg-slate-800 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Loading domain orders...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          No domain orders in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ord) => {
            const meta = STATUS_META[ord.status] ?? {
              label: ord.status,
              badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
            };
            const isBusy = busyKey?.startsWith(`${ord.id}:`) ?? false;
            const canMarkPurchased = ord.status === "domain_upgrade_needed";
            const canConnect =
              ord.status === "purchased_dns_pending" || ord.status === "connecting";
            const canMarkRenewed = ord.renewal_due === true && ["purchased_dns_pending", "connecting", "active"].includes(ord.status);
            const canMarkActive =
              ord.status === "purchased_dns_pending" || ord.status === "connecting";
            const canRefund =
              !ord.refunded &&
              (ord.status === "domain_upgrade_needed" ||
                ord.status === "purchased_dns_pending" ||
                ord.status === "connecting");

            return (
              <article
                key={ord.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Globe className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      <strong className="break-all text-base text-slate-900">
                        {ord.domain}
                      </strong>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                          (LANE_META[ord.lane ?? "stall"] ?? LANE_META.stall).badgeClass
                        }`}
                      >
                        {(LANE_META[ord.lane ?? "stall"] ?? LANE_META.stall).label}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {ord.availability === "unconfirmed" ? (
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                          availability not confirmed
                        </span>
                      ) : null}
                      <span
                        className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-800"
                        data-testid="domain-lane"
                      >
                        {ord.lane ?? "stall"}
                      </span>
                      {ord.renewal_due ? (
                        <span className="rounded-full border border-orange-300 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-900">
                          {typeof ord.days_to_expiry === "number" && ord.days_to_expiry < 0
                            ? "Renewal overdue"
                            : `Renew in ${ord.days_to_expiry ?? "?"} days`}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {ord.stall_name}
                      {ord.stall_subdomain ? ` (${ord.stall_subdomain}.pixeocommerce.com)` : ""}
                      {" · "}
                      {ord.owner_name || ord.owner_email || "Unknown owner"}
                      {ord.owner_name && ord.owner_email ? ` (${ord.owner_email})` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 sm:text-right">
                    <span className="font-semibold text-slate-900">
                      {formatMoney(ord.amount_paid_minor, ord.currency)} · {ord.years}{" "}
                      {ord.years === 1 ? "yr" : "yrs"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatAge(ord.created_at)}
                    </span>
                  </div>
                </div>

                {ord.contact ? (
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold text-slate-900">
                          Registrant: {ord.contact.firstName} {ord.contact.lastName}
                          {ord.contact.companyName ? ` (${ord.contact.companyName})` : ""}
                        </div>
                        <div className="break-all">
                          {ord.contact.email} · {ord.contact.phone}
                        </div>
                        <div className="break-words text-slate-600">
                          {[
                            ord.contact.address1,
                            ord.contact.city,
                            ord.contact.state,
                            ord.contact.zip,
                            ord.contact.country,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyContact(ord)}
                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        aria-label={`Copy registrant contact for ${ord.domain}`}
                      >
                        {copiedId === ord.id ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedId === ord.id ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {ord.admin_note ? (
                  <p className="text-xs text-slate-600">Note: {ord.admin_note}</p>
                ) : null}

                {canMarkPurchased || canConnect || canMarkActive || canRefund || canMarkRenewed ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {canMarkPurchased ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runAction(ord, "mark_purchased_dns_pending")}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {busyKey === `${ord.id}:mark_purchased_dns_pending` ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Clock className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>Purchased, DNS pending</span>
                      </button>
                    ) : null}

                    {canConnect ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runAction(ord, "connect_vercel")}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {busyKey === `${ord.id}:connect_vercel` ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Link2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>Connect to Vercel</span>
                      </button>
                    ) : null}

                    {canMarkActive ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runAction(ord, "mark_active")}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {busyKey === `${ord.id}:mark_active` ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>Mark active</span>
                      </button>
                    ) : null}

                    {canMarkRenewed ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runAction(ord, "mark_renewed")}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-orange-300 bg-orange-50 px-3.5 text-sm font-semibold text-orange-900 hover:bg-orange-100 disabled:opacity-50"
                      >
                        {busyKey === `${ord.id}:mark_renewed` ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>Mark renewed</span>
                      </button>
                    ) : null}

                    {canRefund ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRefundReason("");
                          setRefundTarget(ord);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        <span>Cannot register, refund</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <StallSheet
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={refundTarget ? `Refund ${refundTarget.domain}` : "Refund domain"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (refundTarget) {
              void runAction(refundTarget, "cannot_register_refund", refundReason);
            }
          }}
          className="space-y-4"
        >
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="m-0">
              This marks the order as <b>cannot register</b> and issues a full Stripe refund of{" "}
              <b>
                {refundTarget
                  ? formatMoney(refundTarget.amount_paid_minor, refundTarget.currency)
                  : ""}
              </b>
              .
            </p>
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-800">
              Reason shown to owner (optional)
            </span>
            <textarea
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="e.g. Domain was taken before we could register it."
              className="w-full rounded-xl border border-slate-200 p-3 text-base text-slate-900"
            />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setRefundTarget(null)}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyKey !== null}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {busyKey ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>Confirm full refund</span>
            </button>
          </div>
        </form>
      </StallSheet>
    </section>
  );
}
