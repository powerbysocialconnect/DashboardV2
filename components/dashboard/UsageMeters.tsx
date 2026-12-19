"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2 } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import {
  METER_LABEL,
  TRAFFIC_PACK_OPTIONS,
  alertsFor,
  formatAmount,
  meterAlert,
  parseUsage,
  percentUsed,
  visibleMeters,
  type MeterKey,
  type StoreUsage,
  type TrafficPackSlug,
} from "@/lib/billing/usageUi";

const TITLE: Record<MeterKey, string> = { products: "Products", pages: "Pages", storageMb: "Storage", bandwidthGb: "Bandwidth" };

interface UsageMetersProps {
  storeId: string;
  /** "home" shows only the alert banners and a compact row; "plan" shows every meter in a card. */
  variant: "home" | "plan";
  /** A website sells nothing: no Products row. */
  isWebsite: boolean;
}

/** Plan usage from GET /api/dashboard/stores/[id]/usage. Shows nothing until the server route exists. */
export function UsageMeters({ storeId, variant, isWebsite }: UsageMetersProps) {
  const [usage, setUsage] = useState<StoreUsage | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/usage`, { cache: "no-store" });
      const parsed = res.ok ? parseUsage(await res.json().catch(() => null)) : null;
      setUsage(parsed);
      setState(parsed ? "ready" : "unavailable");
    } catch {
      setState("unavailable");
    }
  }, [storeId]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  if (state === "loading") {
    return variant === "plan" ? (
      <p role="status" className={`flex items-center gap-2 text-sm ${ui.muted}`}>
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading usage…
      </p>
    ) : null;
  }
  if (state === "unavailable" || !usage) {
    return variant === "plan" ? <p className={`text-sm ${ui.muted}`}>Usage isn&apos;t available right now.</p> : null;
  }

  const alerts = alertsFor(usage, isWebsite);
  const meters = visibleMeters(usage, isWebsite);

  return (
    <section aria-label="Plan usage" className="space-y-3">
      {alerts.map((alert) => (
        <AlertBanner key={alert.key} alert={alert} storeId={storeId} onBought={load} />
      ))}
      {(variant === "plan" || alerts.length > 0) && (
        <div className={`${ui.panel} grid gap-5 p-5 sm:grid-cols-2`}>
          {meters.map((key) => (
            <Meter key={key} meterKey={key} usage={usage} />
          ))}
        </div>
      )}
    </section>
  );
}

export function Meter({ meterKey, usage }: { meterKey: MeterKey; usage: StoreUsage }) {
  const metric = usage[meterKey];
  const pct = percentUsed(metric);
  const level = meterAlert(metric);
  const limitText = metric.limit === null ? "Unlimited" : formatAmount(meterKey, metric.limit);
  const bar = level === "limit" ? "bg-[#984A39]" : level === "warn" ? "bg-[#D99A2B]" : "bg-[#141312]";
  const label = `${TITLE[meterKey]}${metric.estimated ? " (estimated)" : ""}`;
  const isUnlimitedBandwidth = metric.limit === null && meterKey === "bandwidthGb";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className={`tabular-nums ${ui.muted}`}>
          {isUnlimitedBandwidth
            ? `${formatAmount(meterKey, metric.used)} this month · Unlimited`
            : `${formatAmount(meterKey, metric.used)} / ${limitText}${meterKey === "bandwidthGb" ? " this month" : ""}`}
        </span>
      </div>
      {!isUnlimitedBandwidth && (
        <div
          role="progressbar"
          aria-label={`${METER_LABEL[meterKey]} used`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct === null ? 0 : Math.min(pct, 100)}
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EDE9E5]"
        >
          <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct === null ? 0 : Math.min(pct, 100)}%` }} />
        </div>
      )}
    </div>
  );
}

function AlertBanner({ alert, storeId, onBought }: { alert: ReturnType<typeof alertsFor>[number]; storeId: string; onBought: () => void }) {
  const limit = alert.level === "limit";
  const tone = limit ? "border-[#984A39]/40 bg-[#F8E4DB]" : "border-[#D99A2B]/50 bg-[#FBF1DC]";
  return (
    <div role={limit ? "alert" : "status"} className={`flex flex-col gap-3 rounded-xl border p-4 ${tone}`}>
      <div className="flex items-start gap-3">
        <AlertTriangle className={`mt-0.5 h-5 w-5 shrink-0 ${limit ? "text-[#984A39]" : "text-[#9A6A12]"}`} aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold text-[#141312]">{alert.message}</p>
          <p className="text-sm text-[#504945]">
            {alert.key === "bandwidthGb"
              ? limit
                ? "Your site stays online. Add a traffic pack to cover the rest of this month, or upgrade."
                : "Add a traffic pack for the rest of this month, or upgrade your plan."
              : limit
                ? "You can't add more until you upgrade. Nothing you have is removed."
                : "Upgrade before you reach the limit."}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/dashboard/billing" className={ui.primary}>
          Upgrade plan
        </Link>
        {alert.key === "bandwidthGb" && <TrafficPackButtons storeId={storeId} onBought={onBought} />}
      </div>
    </div>
  );
}

function TrafficPackButtons({ storeId }: { storeId: string; onBought: () => void }) {
  const [busy, setBusy] = useState<TrafficPackSlug | null>(null);
  const [error, setError] = useState("");

  async function buy(pack: TrafficPackSlug) {
    if (busy) return;
    setBusy(pack);
    setError("");
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/traffic-pack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack }),
      });
      const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok) throw new Error(body?.error || "We couldn't start checkout. Please try again.");
      if (body?.url) {
        window.location.assign(body.url);
        return;
      }
      throw new Error("We couldn't start checkout. Please try again.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't start checkout. Please try again.");
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Add traffic pack">
      <span className="text-sm font-medium text-[#141312]">Add traffic pack:</span>
      {TRAFFIC_PACK_OPTIONS.map((pack) => (
        <button key={pack.slug} type="button" disabled={Boolean(busy)} onClick={() => void buy(pack.slug)} className={ui.button}>
          {busy === pack.slug && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {pack.gb} GB £{pack.priceGbp}
        </button>
      ))}
      {error && (
        <p role="alert" className="w-full text-sm text-[#A32929]">
          {error}
        </p>
      )}
    </div>
  );
}
