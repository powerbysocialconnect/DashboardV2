"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type StallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney } from "@/lib/stalls/pricing";

export interface DiscountCartItem {
  id: string;
  quantity: number;
  offerToken?: string;
}

export interface AppliedDiscount {
  code: string;
  discountMinor: number;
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
  postageMinor,
  enabled,
}: {
  subdomain: string | undefined;
  items: DiscountCartItem[];
  postageMinor: number;
  enabled: boolean;
}) {
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<AppliedDiscount | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useRef(0);

  const key = useMemo(
    () => JSON.stringify(items.map((i) => [i.id, i.quantity, i.offerToken ?? ""]).concat([[postageMinor]] as never)),
    [items, postageMinor]
  );

  const check = useCallback(
    async (candidate: string, quiet = false): Promise<AppliedDiscount | null> => {
      if (!subdomain || !candidate.trim()) return null;
      const id = ++run.current;
      if (!quiet) setBusy(true);
      try {
        const res = await fetch(`/api/stalls/${encodeURIComponent(subdomain)}/discounts/validate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: candidate,
            items: items.map((it) => ({
              productId: it.id.split("|")[0],
              quantity: it.quantity,
              ...(it.offerToken ? { offerToken: it.offerToken } : {}),
            })),
            postageMinor,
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
        return next;
      } catch {
        if (id === run.current) setError("We could not reach the shop. Check your connection and try again.");
        return null;
      } finally {
        if (id === run.current && !quiet) setBusy(false);
      }
    },
    [subdomain, items, postageMinor]
  );

  // The cart changed after a code was applied: ask again, so the discount follows the new total.
  const appliedCode = applied?.code;
  useEffect(() => {
    if (!enabled || !appliedCode) return;
    void check(appliedCode, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a changed cart or postage re-checks
  }, [key]);

  const remove = useCallback(() => {
    run.current += 1;
    setApplied(null);
    setError("");
    setCode("");
  }, []);

  return { code, setCode, applied, error, busy, apply: () => check(code), remove, enabled };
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
              onChange={(e) => state.setCode(e.target.value.toUpperCase())}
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
      {state.error ? (
        <p className="pc-stall-discount-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
