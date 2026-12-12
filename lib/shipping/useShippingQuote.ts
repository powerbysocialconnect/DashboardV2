"use client";

import { useEffect, useMemo, useState } from "react";
import { toCheckoutItem, type CartLineLike } from "@/lib/commerce/cartLine";

export interface ClientShippingOption {
  rateId: string;
  name: string;
  amount: number;
  estimatedDays: string | null;
  kind: string;
}

export interface ShippingQuoteState {
  loading: boolean;
  options: ClientShippingOption[];
  freeShipping: { threshold: number; remaining: number } | null;
  /** Countries the store ships to. */
  countries: string[];
  /** Countries where the price depends on the postcode. */
  postcodeCountries: string[];
  /** Country that was quoted (the shopper's choice, else the store's own country). */
  destCountry: string | null;
  /** Set when the destination can't be served (e.g. "We don't ship to this address yet."). */
  error: string | null;
  /** Nothing in the bag needs delivery (digital only). */
  nothingToShip: boolean;
  /** True only when the quote on screen was made for the bag as it is right now. Pay waits for it. */
  settled: boolean;
}

const EMPTY: ShippingQuoteState = { loading: false, options: [], freeShipping: null, countries: [], postcodeCountries: [], destCountry: null, error: null, nothingToShip: false, settled: false };

/**
 * Live shipping quote from /api/headless/stores/:id/shipping-quote — the same
 * engine checkout uses to charge. Debounced; ignores stale responses.
 */
export function useShippingQuote(input: {
  storeId: string | null | undefined;
  items: CartLineLike[];
  country?: string | null;
  postcode?: string | null;
  discountCode?: string | null;
  enabled?: boolean;
}): ShippingQuoteState {
  const [state, setState] = useState<ShippingQuoteState>(EMPTY);
  const [doneFor, setDoneFor] = useState<string | null>(null);
  const body = useMemo(
    () =>
      JSON.stringify({
        items: input.items.map((i) => toCheckoutItem(i)),
        dest: input.country ? { country: input.country, postcode: input.postcode || null } : null,
        discount_code: input.discountCode || null,
      }),
    [input.items, input.country, input.postcode, input.discountCode]
  );

  // The request carries no prices, but a repriced bag can change the delivery fee (free-over limits),
  // so a price change must count as a new bag and ask for a fresh quote.
  const key = useMemo(() => body + "|" + input.items.map((i) => i.price ?? "").join(","), [body, input.items]);

  useEffect(() => {
    if (!input.storeId || input.enabled === false) return;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/headless/stores/${input.storeId}/shipping-quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data?.ok) {
          setState({ loading: false, options: data.options || [], freeShipping: data.freeShipping ?? null, countries: data.countries || [], postcodeCountries: data.postcodeCountries || [], destCountry: data.dest?.country || null, error: null, nothingToShip: false, settled: false });
        } else {
          setState({
            loading: false,
            options: [],
            freeShipping: null,
            countries: data?.countries || [],
            postcodeCountries: data?.postcodeCountries || [],
            destCountry: data?.dest?.country || null,
            error: data?.reason === "nothing_to_ship" ? null : data?.message || data?.error?.message || "Could not calculate delivery.",
            nothingToShip: data?.reason === "nothing_to_ship",
            settled: false,
          });
        }
        setDoneFor(key);
      } catch {
        if (!cancelled) {
          setState({ ...EMPTY, error: "Could not calculate delivery." });
          setDoneFor(key);
        }
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [input.storeId, input.enabled, body, key]);

  return { ...state, settled: doneFor === key && !state.loading };
}
