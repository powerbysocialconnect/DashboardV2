"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type StallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney } from "@/lib/stalls/pricing";
import { useStall } from "./StallContext";
import { discountBoxMode, storeCodeDiscountMinor } from "./discountMode";
import { siteWords } from "@/lib/stalls/siteWords";

export interface DiscountCartItem {
  id: string;
  variantId?: string;
  quantity: number;
  offerToken?: string;
}

export interface AppliedDiscount {
  code: string;
  discountMinor: number;
}

/** Shown in the editor preview, samples and demos, where no code is ever checked. */
export const CODE_PREVIEW_NOTE = "Codes are checked on your live stall, not in this preview.";

/** Where the code box shows, and whether it talks to the server (see discountMode.ts). */
export function useStallDiscountMode() {
  const { stall, isPreview, isSample, isDemo } = useStall();
  return discountBoxMode({ stall, isPreview, isSample, isDemo });
}

const OFFER_MESSAGE = "This code can't be used with an accepted offer";

/** Messages the buyer sees, by the reason the server gives. The server text is the fallback. */
function messageFor(reason: unknown, fallback: unknown): string {
  if (reason === "OFFER_NO_STACK") return OFFER_MESSAGE;
  if (reason === "INVALID_CODE") return "That code isn't valid for this stall.";
  return typeof fallback === "string" && fallback ? fallback : "We could not check that code. Try again.";
}

/**
 * The cart's discount code. The server works out the discount (and checks the offer rule);
 * the cart only shows it, and checkout checks the code again.
 */
export function useStallDiscount({
  subdomain,
  items,
  shippingServiceId,
  enabled,
  live = true,
  storeId,
  subtotalMinor = 0,
}: {
  subdomain: string | undefined;
  items: DiscountCartItem[];
  /** The postage the buyer picked. The server prices it, after the code. */
  shippingServiceId?: string;
  /** Show the box at all. */
  enabled: boolean;
  /** Check codes on the server. False in the editor preview, samples and demos. */
  live?: boolean;
  /** Set on a store that was a stall: codes are the store's codes. */
  storeId?: string;
  subtotalMinor?: number;
}) {
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<AppliedDiscount | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const run = useRef(0);

  const key = useMemo(
    () => JSON.stringify(items.map((i) => [i.id, i.variantId ?? "", i.quantity, i.offerToken ?? ""]).concat([[shippingServiceId ?? ""]])),
    [items, shippingServiceId]
  );
  // A store code is worked out from the bag total, so a repriced bag asks again.
  const priceKey = storeId ? subtotalMinor : 0;

  const check = useCallback(
    async (candidate: string, quiet = false): Promise<AppliedDiscount | null> => {
      if (!candidate.trim()) return null;
      if (!live || !subdomain) {
        setError("");
        setNote(CODE_PREVIEW_NOTE);
        return null;
      }
      const id = ++run.current;
      if (!quiet) setBusy(true);
      try {
        if (storeId) {
          const res = await fetch(`/api/store/${storeId}/validate-discount?code=${encodeURIComponent(candidate.trim())}`);
          const json = await res.json().catch(() => ({}));
          if (id !== run.current) return null;
          const off = res.ok && json.valid === true ? storeCodeDiscountMinor(json.discount ?? {}, subtotalMinor) : null;
          if (off === null) {
            setApplied(null);
            setError(
              json.valid === true ? "Your bag is below the minimum for this code." : messageFor(null, json.error)
            );
            return null;
          }
          const next = { code: String(json.discount?.code ?? candidate).toUpperCase(), discountMinor: off };
          setApplied(next);
          setError("");
          setNote("");
          return next;
        }
        const res = await fetch(`/api/stalls/${encodeURIComponent(subdomain)}/discounts/validate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: candidate,
            items: items.map((it) => ({
              productId: it.id.split("|")[0],
              ...(it.variantId ? { variantId: it.variantId } : {}),
              quantity: it.quantity,
              ...(it.offerToken ? { offerToken: it.offerToken } : {}),
            })),
            ...(shippingServiceId ? { shippingServiceId } : {}),
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (id !== run.current) return null;
        if (!res.ok || json.valid !== true) {
          setApplied(null);
          setError(messageFor(json.reason, json.error));
          return null;
        }
        const next = { code: String(json.discount?.code ?? candidate).toUpperCase(), discountMinor: Number(json.discountMinor) || 0 };
        setApplied(next);
        setError("");
        setNote("");
        return next;
      } catch {
        if (id === run.current) setError(siteWords(Boolean(storeId))("We could not reach the stall. Check your connection and try again."));
        return null;
      } finally {
        if (id === run.current && !quiet) setBusy(false);
      }
    },
    [subdomain, items, shippingServiceId, live, storeId, subtotalMinor]
  );

  // The cart changed after a code was applied: ask again, so the discount follows the new total.
  const appliedCode = applied?.code;
  useEffect(() => {
    if (!enabled || !appliedCode) return;
    void check(appliedCode, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a changed cart or postage re-checks
  }, [key, priceKey]);

  const remove = useCallback(() => {
    run.current += 1;
    setApplied(null);
    setError("");
    setNote("");
    setCode("");
  }, []);

  return { code, setCode, applied, error, note, busy, live, apply: () => check(code), remove, enabled };
}

/** The "Have a discount code?" row in the cart. Shows only on stalls that can have codes. */
export function StallDiscountBox({
  state,
  currency,
}: {
  state: ReturnType<typeof useStallDiscount>;
  currency: StallCurrency;
}) {
  const [open, setOpen] = useState(false);
  if (!state.enabled) return null;
  if (state.applied) {
    return (
      <div className="pc-stall-discount" role="status">
        <p>
          <strong>{state.applied.code}</strong> applied, {formatStallMoney(state.applied.discountMinor, currency)} off
        </p>
        <button type="button" className="pc-stall-link-btn" onClick={state.remove}>
          Remove
        </button>
      </div>
    );
  }
  return (
    <div className="pc-stall-discount">
      {open ? (
        <form
          className="pc-stall-discount-form"
          onSubmit={(e) => {
            e.preventDefault();
            void state.apply();
          }}
        >
          <label>
            <span className="sr-only">Discount code</span>
            <input
              value={state.code}
              placeholder="Discount code"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={40}
              onChange={(e) => {
                state.setCode(e.target.value.toUpperCase());
              }}
            />
          </label>
          <button type="submit" className="pc-stall-btn" disabled={state.busy || !state.code.trim()}>
            {state.busy ? "Checking…" : "Apply"}
          </button>
        </form>
      ) : (
        <button type="button" className="pc-stall-link-btn" onClick={() => setOpen(true)}>
          Have a discount code?
        </button>
      )}
      {state.note && !state.error ? (
        <p className="pc-stall-discount-note" role="status">
          {state.note}
        </p>
      ) : null}
      {state.error ? (
        <p className="pc-stall-discount-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
