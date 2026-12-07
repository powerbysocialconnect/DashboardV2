"use client";

import { useMemo } from "react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STRIPE_SHIPPING_COUNTRIES, countryName } from "@/lib/shipping/countries";
import { browserLocale } from "./shippingData";

const NONE = "__none";

/**
 * Country picker using the countries Stripe can ship to, named in the merchant's language.
 * `priority` codes are listed first (e.g. the countries the store already ships to).
 */
export function CountrySelect({
  value,
  onChange,
  id,
  ariaLabel,
  placeholder = "Choose a country",
  allowNone = false,
  noneLabel = "Not set",
  priority,
  priorityLabel = "Your shipping countries",
  className = "min-h-11",
}: {
  value: string;
  onChange: (code: string) => void;
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
  allowNone?: boolean;
  noneLabel?: string;
  priority?: string[];
  priorityLabel?: string;
  className?: string;
}) {
  const locale = browserLocale();
  const { top, rest } = useMemo(() => {
    const named = (codes: readonly string[]) =>
      codes.map((c) => ({ code: c, name: countryName(c, locale) })).sort((a, b) => a.name.localeCompare(b.name, locale));
    const prio = new Set((priority || []).filter((c) => STRIPE_SHIPPING_COUNTRIES.includes(c)));
    return { top: named(Array.from(prio)), rest: named(STRIPE_SHIPPING_COUNTRIES.filter((c) => !prio.has(c))) };
  }, [locale, priority]);

  return (
    <Select value={value || (allowNone ? NONE : "")} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <SelectTrigger id={id} aria-label={ariaLabel} className={`flex w-full items-center justify-between text-left ${className}`}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {allowNone && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
        {top.length > 0 && rest.length > 0 ? (
          <>
            <SelectGroup>
              <SelectLabel>{priorityLabel}</SelectLabel>
              {top.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Other countries</SelectLabel>
              {rest.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </>
        ) : (
          [...top, ...rest].map((c) => (
            <SelectItem key={c.code} value={c.code}>
              {c.name}
            </SelectItem>
          ))
        )}
      </SelectContent>
    </Select>
  );
}
