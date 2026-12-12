"use client";

import { Info, Loader2, X } from "lucide-react";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { formatPrice } from "@/lib/currency";

/**
 * What the price check found, in plain words, before the shopper pays: a price that changed,
 * a discount code that no longer fits, or a check that failed (with Try again). The wrapper is
 * always on the page so screen readers announce each notice when it appears.
 */
/** Bring the notice into view and put keyboard focus on it (after a price change at pay time). */
export function focusPriceCheckNotice() {
  const el = document.querySelector<HTMLElement>('[data-testid="price-check-notice"]');
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.focus({ preventScroll: true });
}

function problemText(name: string, p: { code: string; available?: number | null }) {
  if (p.code === "OUT_OF_STOCK") {
    return p.available && p.available > 0
      ? `Only ${p.available} of ${name} left. Lower the quantity or remove it to continue.`
      : `${name} is out of stock. Remove it to continue.`;
  }
  if (p.code === "UNAVAILABLE") return `${name} is no longer available. Remove it to continue.`;
  return `${name} cannot be bought right now. Remove it to continue.`;
}

export default function PriceCheckNotice({ currency, className = "" }: { currency: string; className?: string }) {
  const {
    priceNotices, dismissPriceNotice, priceStatus, priceError, refreshPrices, discountIssue,
    items, lineProblems, removeItem, discountNotice, dismissDiscountNotice,
  } = useCart();
  const problemLines = items.filter((i) => lineProblems[i.id]);

  const box =
    "flex items-start gap-3 border border-[var(--pc-border)] bg-[var(--pc-bg)] text-[var(--pc-text)] rounded-[var(--pc-radius)] p-3 text-[12px] leading-snug";

  const discountText = discountIssue
    ? discountIssue.minOrderAmount != null
      ? `The code ${discountIssue.code} needs a minimum spend of ${formatPrice(discountIssue.minOrderAmount, currency)}, so it is not applied right now.`
      : `The code ${discountIssue.code} can no longer be used. ${discountIssue.message ? discountIssue.message + "." : ""}`.trim()
    : null;

  return (
    <div className={`space-y-2 outline-none ${className}`} data-testid="price-check-notice" tabIndex={-1}>
      <div role="status" aria-live="polite" className="space-y-2">
        {priceNotices.map((n) => (
          <p key={n.id} className={box} data-testid="price-change-notice">
            <Info className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">
              The price of {n.name} changed from {formatPrice(n.from, currency)} to {formatPrice(n.to, currency)}.
            </span>
            <button
              type="button"
              onClick={() => dismissPriceNotice(n.id)}
              aria-label={`Dismiss the price notice for ${n.name}`}
              className="min-w-[44px] min-h-[44px] -m-3 inline-flex items-center justify-center shrink-0 opacity-60 hover:opacity-100"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </p>
        ))}
        {problemLines.map((i) => (
          <p key={`problem-${i.id}`} className={`${box} flex-wrap`} data-testid="line-problem">
            <Info className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-[12rem]">{problemText(i.name, lineProblems[i.id])}</span>
            <button
              type="button"
              onClick={() => removeItem(i.id)}
              aria-label={`Remove ${i.name} from your bag`}
              className="min-h-[44px] px-4 -my-2 border border-current rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-wider"
            >
              Remove
            </button>
          </p>
        ))}
        {discountNotice ? (
          <p className={box} data-testid="discount-rate-notice">
            <Info className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">{discountNotice}</span>
            <button
              type="button"
              onClick={dismissDiscountNotice}
              aria-label="Dismiss the discount notice"
              className="min-w-[44px] min-h-[44px] -m-3 inline-flex items-center justify-center shrink-0 opacity-60 hover:opacity-100"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </p>
        ) : null}
        {discountText ? (
          <p className={box} data-testid="discount-notice">
            <Info className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">{discountText}</span>
          </p>
        ) : null}
      </div>
      {priceStatus === "checking" ? (
        <p className="flex items-center gap-2 text-[11px] opacity-60" data-testid="price-checking">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          Checking the latest prices
        </p>
      ) : null}
      {priceStatus === "error" ? (
        <div role="alert" className={`${box} flex-wrap`} data-testid="price-check-error">
          <Info className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />
          <span className="flex-1 min-w-[12rem]">{priceError}</span>
          <button
            type="button"
            onClick={() => void refreshPrices()}
            className="min-h-[44px] px-4 -my-2 border border-current rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-wider"
          >
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
