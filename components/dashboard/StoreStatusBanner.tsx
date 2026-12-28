"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CreditCard, LockKeyhole, PauseCircle, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getEffectiveState } from "@/lib/stores/storeState";
import { isStallBlocked } from "@/lib/stalls/moderation";
import type { Store } from "@/types/database";
import { toast } from "sonner";

export type MerchantStoreStatusPatch = Partial<Pick<Store,
  "is_disabled" | "disabled_reason" | "disabled_at" | "billing_status" | "public_status" | "trashed_at" | "purge_after"
>> & {
  access_mode?: "public" | "password";
  storefront_page?: { headline?: string; message?: string };
};

const storeStatusChangeEvent = "pixeo:merchant-store-status";

export function publishStoreStatusChange(storeId: string, patch: MerchantStoreStatusPatch) {
  window.dispatchEvent(new CustomEvent(storeStatusChangeEvent, { detail: { storeId, patch } }));
}

export function subscribeToStoreStatusChanges(
  onChange: (storeId: string, patch: MerchantStoreStatusPatch) => void,
) {
  function handleChange(event: Event) {
    const { storeId, patch } = (event as CustomEvent<{ storeId: string; patch: MerchantStoreStatusPatch }>).detail;
    onChange(storeId, patch);
  }

  window.addEventListener(storeStatusChangeEvent, handleChange);
  return () => window.removeEventListener(storeStatusChangeEvent, handleChange);
}

/** The answer of the restore action on /api/dashboard/stores/[id]/disable. */
type RestoreAnswer = Pick<MerchantStoreStatusPatch, "is_disabled" | "disabled_reason" | "billing_status"> & {
  offline?: boolean;
  droppedPlanChange?: boolean;
};

export function restoredPatch(data: RestoreAnswer): MerchantStoreStatusPatch {
  return {
    public_status: "active",
    trashed_at: null,
    purge_after: null,
    ...(data.offline
      ? { is_disabled: data.is_disabled, disabled_reason: data.disabled_reason, billing_status: data.billing_status }
      : {}),
  };
}

export function showRestored(Site: string, data: RestoreAnswer) {
  if (data.offline) {
    toast.success(`${Site} restored. It stays offline until you choose a plan in Billing.`);
  } else if (data.droppedPlanChange) {
    toast.success(`${Site} restored and your plan renews again. The plan change you had booked was dropped, so book it again in Billing.`);
  } else {
    toast.success(`${Site} restored from trash.`);
  }
}

interface StoreStatusBannerProps {
  store: Store | null;
  onStoreUpdated?: (patch: Partial<Store>) => void;
}

function formatShortDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function StoreStatusBanner({ store, onStoreUpdated }: StoreStatusBannerProps) {
  const w = useSiteWords();
  const [busy, setBusy] = useState(false);
  const storeId = store?.id;

  useEffect(() => subscribeToStoreStatusChanges((changedStoreId, patch) => {
    if (changedStoreId === storeId) onStoreUpdated?.(patch);
  }), [storeId, onStoreUpdated]);

  if (!store) return null;

  const state = getEffectiveState(store);
  const isPastDue = store.billing_status === "past_due" && (state === "active" || state === "password_locked");

  if (state === "active" && !isPastDue) {
    return null;
  }

  // Our own pause or close. The owner cannot lift it, so no "re-open" button and never "you paused".
  if (isStallBlocked(store) && state !== "trashed" && state !== "suspended_unpaid") {
    const closed = Boolean(store.stall_closed_at);
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-950">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          <div className="text-sm">
            <p className="font-medium">{`${w.Site} ${closed ? "closed" : "paused"} by PixeoCommerce`}</p>
            <p className="text-xs text-red-800">
              {closed && store.stall_closed_reason
                ? store.stall_closed_reason
                : `Your ${w.site} is offline while our team reviews it. ${w.People} cannot place orders until we reopen it.`}
            </p>
          </div>
        </div>
        <Button asChild size="sm" variant="outline" className="border-red-300 bg-white">
          <Link href="/dashboard/messages">Contact Support</Link>
        </Button>
      </div>
    );
  }

  async function handleOwnerAction(action: "enable" | "restore") {
    if (!store) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/dashboard/stores/${store.id}/disable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Could not update ${w.site} status.`);
      }
      if (action === "enable") {
        const patch = { is_disabled: false, disabled_reason: null, disabled_at: null };
        publishStoreStatusChange(store.id, patch);
        toast.success(`${w.Site} re-opened.`);
      } else {
        publishStoreStatusChange(store.id, restoredPatch(data));
        showRestored(w.Site, data);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to update ${w.site}.`);
    } finally {
      setBusy(false);
    }
  }

  if (isPastDue) {
    const deadline = formatShortDate(store.grace_ends_at);
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
        <div className="flex items-start gap-3">
          <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="text-sm">
            <p className="font-medium">Payment past due</p>
            <p className="text-xs text-amber-800">
              {deadline
                ? `Update your payment method by ${deadline} to keep your store online.`
                : `Update your payment method to keep your ${w.site} online.`}
            </p>
          </div>
        </div>
        <Button asChild size="sm" variant="outline" className="border-amber-400 bg-white">
          <Link href="/dashboard/billing">Manage Billing</Link>
        </Button>
      </div>
    );
  }

  if (state === "suspended_unpaid") {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-950">
        <div className="flex items-start gap-3">
          <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          <div className="text-sm">
            <p className="font-medium">{w.Site} offline: payment required</p>
            <p className="text-xs text-red-800">
              Your {w.site} is currently unavailable to {w.people} because it has no paid plan right now. Pay, update your card or choose a plan in Billing to bring it back.
            </p>
          </div>
        </div>
        <Button asChild size="sm" variant="destructive">
          <Link href="/dashboard/billing">Go to Billing</Link>
        </Button>
      </div>
    );
  }

  if (state === "disabled") {
    // A disable with no reason is ours too; undefined means this screen did not load the reason.
    const ownerCanReopen =
      store.disabled_reason === undefined || store.disabled_reason === "owner_request";
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-950">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          <div className="text-sm">
            <p className="font-medium">{w.Site} disabled</p>
            <p className="text-xs text-red-800">
              {ownerCanReopen
                ? `You disabled this ${w.site}. ${w.People} see the ${w.Site} Unavailable page until you re-open it.`
                : `This ${w.site} has been disabled by PixeoCommerce support. Contact support for assistance.`}
            </p>
          </div>
        </div>
        {ownerCanReopen ? (
          <Button
            size="sm"
            variant="outline"
            className="border-red-300 bg-white"
            disabled={busy}
            onClick={() => handleOwnerAction("enable")}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            {busy ? "Re-opening..." : `Re-open ${w.site}`}
          </Button>
        ) : (
          <Button asChild size="sm" variant="outline" className="border-red-300 bg-white">
            <Link href="/dashboard/messages">Contact Support</Link>
          </Button>
        )}
      </div>
    );
  }

  if (state === "trashed") {
    const purgeDate = formatShortDate(store.purge_after);
    // Restoring would lift our pause, so a paused site comes back through support.
    const ownerCanRestore =
      !store.paused_at && (!store.disabled_reason || ["owner_request", "unpaid"].includes(store.disabled_reason));
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-950">
        <div className="flex items-start gap-3">
          <Trash2 className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          <div className="text-sm">
            <p className="font-medium">{w.Site} closed (in Trash)</p>
            <p className="text-xs text-red-800">
              {store.paused_at
                ? `Your ${w.site} is closed, and it was paused by PixeoCommerce. Contact support to restore it.`
                : purgeDate
                ? `Your ${w.site} is closed and eligible for permanent removal after ${purgeDate}. Export your data or restore it before then.`
                : `Your ${w.site} is closed. Export your data or restore it from Settings.`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {ownerCanRestore && (
            <Button
              size="sm"
              variant="outline"
              className="border-red-300 bg-white"
              disabled={busy}
              onClick={() => handleOwnerAction("restore")}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              {busy ? "Restoring..." : `Restore ${w.site}`}
            </Button>
          )}
          <Button asChild size="sm" variant="outline" className="border-red-300 bg-white">
            <Link href="/dashboard/settings">Export / Settings</Link>
          </Button>
          {store.paused_at ? (
            <Button asChild size="sm" variant="outline" className="border-red-300 bg-white">
              <Link href="/dashboard/messages">Contact Support</Link>
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (state === "password_locked") {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted px-4 py-3 text-foreground">
        <div className="flex min-w-0 items-start gap-3">
          <LockKeyhole aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-sm font-medium">
            Password protected: only people with the password can see your {w.site}
          </p>
        </div>
        <Button asChild variant="outline" className="min-h-12 bg-background">
          <Link href="/dashboard/settings#store-access">Manage {w.site} access</Link>
        </Button>
      </div>
    );
  }

  // paused_full or paused_checkout
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
      <div className="flex items-start gap-3">
        <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="text-sm">
          <p className="font-medium">
            {state === "paused_full" ? `${w.Site} paused` : "Checkout paused (browse-only)"}
          </p>
          <p className="text-xs text-amber-800">
            {store.pause_reason
              ? store.pause_reason
              : state === "paused_full"
              ? `Your ${w.site} is showing a Back Soon notice to ${w.people}.`
              : "Shoppers can browse products, but checkout is temporarily disabled."}
          </p>
        </div>
      </div>
      <Button asChild size="sm" variant="outline" className="border-amber-400 bg-white">
        <Link href="/dashboard/messages">Contact Support</Link>
      </Button>
    </div>
  );
}
