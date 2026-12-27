"use client";

import React, { useId } from "react";
import ShipToCountrySelect from "./ShipToCountrySelect";
import type { DrawerCheckout } from "@/lib/commerce/useDrawerCheckout";

const SOFT = "text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]";
const FIELD =
  "w-full min-h-[44px] px-3 bg-[var(--pc-bg)] text-[var(--pc-text)] border border-[var(--pc-border)] rounded-[var(--pc-radius)] text-[13px] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]";

/**
 * Delivery choices in the bag, shown only when the shopper has something to choose:
 * a country when the store ships to several, a postcode when the price depends on it,
 * and the delivery option when there are several. One option is just stated; nothing to
 * ship (digital only) shows nothing. The server stays the authority on the final price.
 */
export default function DeliveryPicker({
  checkout,
  money,
  className = "",
  hideChooseNote = false,
  heading,
}: {
  checkout: DrawerCheckout;
  money: (n: number) => string;
  className?: string;
  /** The bag already says it on the checkout button. */
  hideChooseNote?: boolean;
  heading?: string;
}) {
  const uid = useId();
  const { quote, options, selected, mustChoose, country, needsPostcode, postcode, postcodeMissing } = checkout;
  if (quote.nothingToShip) return null;

  const showCountry = quote.countries.length > 1;
  const row = "flex items-center justify-between gap-3 text-[12px] text-[var(--pc-text)]";

  let body: React.ReactNode = null;
  if (postcodeMissing) {
    body = <div className={`text-[12px] ${SOFT}`}>Enter your postcode to see delivery.</div>;
  } else if (!quote.settled) {
    body = (
      <div className={`text-[12px] ${SOFT}`} aria-live="polite">
        Calculating delivery...
      </div>
    );
  } else if (quote.error) {
    body = (
      <div role="alert" className="text-[12px] font-medium text-[var(--pc-text)]" data-testid="delivery-error">
        {quote.error}
      </div>
    );
  } else if (options.length > 1) {
    body = (
      <fieldset className="space-y-2 min-w-0" data-testid="delivery-options">
        <legend className={`text-[11px] font-bold uppercase tracking-[0.15em] mb-2 ${SOFT}`}>{heading || "Delivery"}</legend>
        {options.map((o) => {
          const checked = selected?.rateId === o.rateId;
          return (
            <label
              key={o.rateId}
              className={`flex items-center gap-3 min-h-[44px] px-3 py-2 border rounded-[var(--pc-radius)] cursor-pointer ${
                checked ? "border-[var(--pc-text)]" : "border-[var(--pc-border)]"
              }`}
            >
              <input
                type="radio"
                name={`${uid}-delivery`}
                value={o.rateId}
                checked={checked}
                onChange={() => checkout.setRateId(o.rateId)}
                className="accent-[var(--pc-accent)] w-4 h-4 shrink-0"
              />
              <span className="flex-1 min-w-0 text-[12px] text-[var(--pc-text)]">
                <span className="block font-medium">{o.name}</span>
                {o.estimatedDays ? <span className={`block text-[11px] ${SOFT}`}>{o.estimatedDays}</span> : null}
              </span>
              <span className="text-[12px] font-bold tabular-nums text-[var(--pc-text)]">
                {o.amount > 0 ? money(o.amount) : "Free"}
              </span>
            </label>
          );
        })}
        {mustChoose && !hideChooseNote ? (
          <p className="text-[12px] font-medium text-[var(--pc-text)]" data-testid="delivery-choose">
            Choose a delivery option
          </p>
        ) : null}
      </fieldset>
    );
  } else if (selected) {
    body = (
      <div className={row} data-testid="delivery-single">
        <span>
          <span className="font-medium">{selected.name}</span>
          {selected.estimatedDays ? <span className={`block text-[11px] ${SOFT}`}>{selected.estimatedDays}</span> : null}
        </span>
        <span className="font-bold tabular-nums">{selected.amount > 0 ? money(selected.amount) : "Free"}</span>
      </div>
    );
  }

  if (!showCountry && !needsPostcode && !body) return null;
  return (
    <div className={`space-y-3 ${className}`} data-testid="delivery-picker">
      {showCountry || needsPostcode ? (
        <div className={`grid gap-2 ${showCountry && needsPostcode ? "grid-cols-[1fr_130px]" : "grid-cols-1"}`}>
          {showCountry ? (
            <ShipToCountrySelect
              countries={quote.countries}
              value={country}
              onChange={(c) => checkout.setCountry(c)}
              id={`${uid}-country`}
              className={FIELD}
            />
          ) : null}
          {needsPostcode ? (
            <input
              type="text"
              inputMode="text"
              autoComplete="postal-code"
              aria-label="Postcode"
              placeholder="Postcode"
              value={postcode}
              onChange={(e) => checkout.setPostcode(e.target.value)}
              className={FIELD}
              data-testid="delivery-postcode"
            />
          ) : null}
        </div>
      ) : null}
      {body}
    </div>
  );
}
