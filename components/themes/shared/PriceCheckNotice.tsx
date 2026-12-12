"use client";

import { Info, Loader2, X } from "lucide-react";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { formatPrice } from "@/lib/currency";

/**
 * What the price check found, in plain words, before the shopper pays: a price that changed,
 * a discount code that no longer fits, or a check that failed (with Try again). The wrapper is
 * always on the page so screen readers announce each notice when it appears.
 */
export default function PriceCheckNotice({ currency, className = "" }: { currency: string; className?: string }) {
  const { priceNotices, dismissPriceNotice, priceStatus, priceError, refreshPrices, discountIssue } = useCart();

  const box =
    "flex items-start gap-3 border border-[var(--pc-border)] bg-[var(--pc-bg)] text-[var(--pc-text)] rounded-[var(--pc-radius)] p-3 text-[12px] leading-snug";

  const discountText = discountIssue
    ? discountIssue.minOrderAmount != null
      ? `The code ${discountIssue.code} needs a minimum spend of ${formatPrice(discountIssue.minOrderAmount, currency)}, so it is not applied right now.`
      : `The code ${discountIssue.code} can no longer be used. ${discountIssue.message ? discountIssue.message + "." : ""}`.trim()
    : null;

  return (
    <div className={`space-y-2 ${className}`} data-testid="price-check-notice">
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
