"use client";

import React, { useMemo } from "react";
import { countryName } from "@/lib/shipping/countries";

/** Native select of the countries this store ships to, named in the shopper's language. */
export default function ShipToCountrySelect({
  countries,
  value,
  onChange,
  id,
  className,
  label = "Ship to",
}: {
  countries: string[];
  value: string;
  onChange: (code: string) => void;
  id?: string;
  className?: string;
  label?: string;
}) {
  const options = useMemo(() => {
    const locale = typeof navigator !== "undefined" ? navigator.language : "en";
    const list = countries.includes(value) || !value ? countries : [value, ...countries];
    return list
      .map((code) => ({ code, name: countryName(code, locale) }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [countries, value]);

  if (options.length === 0) return null;
  return (
    <select
      id={id}
      aria-label={label}
      className={className}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      data-pc-ship-to
    >
      {options.map((o) => (
        <option key={o.code} value={o.code}>
          {o.name}
        </option>
      ))}
    </select>
  );
}
