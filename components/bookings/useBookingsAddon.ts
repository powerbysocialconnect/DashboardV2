"use client";

import { useState } from "react";
import type { BookingsAddonInterval, BookingsAddonState } from "@/lib/bookings/addon";

/** Buying, cancelling and keeping the Bookings add-on, for the Bookings page and for Billing. */
export function useBookingsAddon(storeId: string, onState: (state: BookingsAddonState) => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send<T>(name: string, method: string, failed: string, body?: unknown): Promise<T | null> {
    if (busy) return null;
    setBusy(name);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/bookings-addon`, {
        method,
        ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || failed);
      return json as T;
    } catch (err) {
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : failed);
      return null;
    } finally {
      setBusy(null);
    }
  }

  return {
    busy,
    error,
    async buy(interval: BookingsAddonInterval) {
      const result = await send<{ url: string }>(interval, "POST", "Could not open the payment page. Please try again.", { interval });
      if (result?.url) window.location.assign(result.url);
    },
    async cancel() {
      const state = await send<BookingsAddonState>("cancel", "DELETE", "Could not cancel. Please try again.");
      if (state) onState(state);
      return Boolean(state);
    },
    async keep() {
      const state = await send<BookingsAddonState>("keep", "PUT", "Could not keep the add-on. Please try again.");
      if (state) onState(state);
    },
  };
}
