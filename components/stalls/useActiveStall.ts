"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { StallCurrency } from "@/lib/stalls/currencies";
import { siteWords } from "@/lib/stalls/siteWords";
import type { StallItemRoom } from "@/lib/stalls/plans";
import {
  getStallDataCacheVersion,
  invalidateStallDataCache,
  resolveInitialStallData,
  setCachedStallData,
} from "@/lib/stalls/stallDataCache";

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
  /** A co-owner of a store that was a stall: the Store plan's item room. */
  itemRoom?: StallItemRoom;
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
  /** A stall that is a store now, opening the chats it had. */
  upgraded?: boolean;
}

export const ActiveStallContext = createContext<ActiveStall | null>(null);

export function useActiveStall(): ActiveStall {
  const stall = useContext(ActiveStallContext);
  if (!stall) throw new Error("useActiveStall must be used inside the stall dashboard.");
  return stall;
}

/** Our own wording on stall screens: "store" once the stall is a store. Never pass typed words through it. */
export function useStallSay() {
  return siteWords(Boolean(useContext(ActiveStallContext)?.upgraded));
}

/**
 * Loads one of the stall's own endpoints, such as "stall-items" or "stall-settings".
 * Cache is opt-in ({ cache: true }) for read-only views only; forms and editors always
 * load fresh so stale cached values never seed useDraft or overwrite newer edits.
 * Drops out-of-order replies and clears the key on reload (after saves).
 */
export function useStallData<T>(
  stallId: string,
  endpoint: string,
  options?: { cache?: boolean }
) {
  const useCache = options?.cache === true;
  const [data, setData] = useState<T | null>(() =>
    resolveInitialStallData<T>(stallId, endpoint, useCache)
  );
  const [error, setError] = useState<string | null>(null);
  const say = useStallSay();
  const seqRef = useRef(0);
  const activeKeyRef = useRef(`${stallId}::${endpoint}`);
  activeKeyRef.current = `${stallId}::${endpoint}`;

  const fetchFresh = useCallback(
    async (opts?: { invalidateFirst?: boolean }) => {
      const requestKey = `${stallId}::${endpoint}`;
      if (opts?.invalidateFirst) {
        invalidateStallDataCache(stallId, endpoint);
      }
      const seq = ++seqRef.current;
      const startedAtVersion = getStallDataCacheVersion(stallId, endpoint);
      try {
        const res = await fetch(`/api/dashboard/stores/${stallId}/${endpoint}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error);
        const fresh = json as T;
        // Ignore replies from an older request or a previous stall/endpoint.
        if (seq !== seqRef.current || activeKeyRef.current !== requestKey) return;
        if (useCache) {
          setCachedStallData(stallId, endpoint, fresh, startedAtVersion);
        }
        setError(null);
        setData(fresh);
      } catch (cause) {
        if (seq !== seqRef.current || activeKeyRef.current !== requestKey) return;
        const message =
          cause instanceof Error && cause.message !== "Failed to fetch" ? cause.message : "";
        setError(message || "We could not load this. Check your connection and try again.");
      }
    },
    [stallId, endpoint, useCache]
  );

  const reload = useCallback(async () => {
    await fetchFresh({ invalidateFirst: true });
  }, [fetchFresh]);

  useEffect(() => {
    // Switch immediately to this stall/endpoint's cached data (read-only views only) or null.
    setData(resolveInitialStallData<T>(stallId, endpoint, useCache));
    setError(null);
    void fetchFresh();
    return () => {
      // Invalidate any in-flight request for the previous key on unmount or key change.
      seqRef.current += 1;
    };
  }, [stallId, endpoint, useCache, fetchFresh]);

  return { data, error: error ? say(error) : error, loading: !data && !error, reload };
}
