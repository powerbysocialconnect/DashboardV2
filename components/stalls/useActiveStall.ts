"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { StallCurrency } from "@/lib/stalls/currencies";

/**
 * The stall the dashboard is open on. app/dashboard/layout.tsx works it out from the
 * site switcher (or the admin "Edit this store" session), so no page looks up a stall itself.
 */
export interface ActiveStall {
  id: string;
  name: string;
  planName: string | null;
  planSource?: string | null;
  giftedUntil?: string | null;
  /** An admin lifted the item cap for this stall (stores.unlimited_items). */
  unlimitedItems?: boolean;
  /** Admin switch (stores.buyer_protection_enabled). false: no fee and no Buyer Protection wording. */
  buyerProtection?: boolean;
  /** The currency buyers pay in (from the seller country); GBP when unknown. */
  currency?: StallCurrency;
  /** Public address, or undefined when the stall has no link yet. */
  url?: string;
  /** True while a platform admin is editing this stall via admin edit mode. */
  adminEditing?: boolean;
  /** True when the signed-in person is a co-owner, not the owner. Owner-only screens stay hidden. */
  coOwner?: boolean;
}

export const ActiveStallContext = createContext<ActiveStall | null>(null);

export function useActiveStall(): ActiveStall {
  const stall = useContext(ActiveStallContext);
  if (!stall) throw new Error("useActiveStall must be used inside the stall dashboard.");
  return stall;
}

/** Loads one of the stall's own endpoints, such as "stall-items" or "stall-settings". */
export function useStallData<T>(stallId: string, endpoint: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/dashboard/stores/${stallId}/${endpoint}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error);
      return { data: json as T, error: null };
    } catch (cause) {
      const message = cause instanceof Error && cause.message !== "Failed to fetch" ? cause.message : "";
      return { data: null, error: message || "We could not load this. Check your connection and try again." };
    }
  }, [stallId, endpoint]);

  const reload = useCallback(async () => {
    const result = await load();
    setError(result.error);
    if (result.data) setData(result.data);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    void load().then((result) => {
      if (cancelled) return;
      setError(result.error);
      if (result.data) setData(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  return { data, error, loading: !data && !error, reload };
}
