"use client";

import { useEffect, useState } from "react";
import { defaultStallCountry, STALL_COUNTRY_OPTIONS } from "@/lib/stalls/places/countries";

/** The browser's region as a country code (United Kingdom when it has none). Runs after mount. */
export function useBrowserCountry(): string {
  const [code, setCode] = useState("GB");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser language is only known after mount
    setCode(defaultStallCountry(typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language]));
  }, []);
  return code;
}

/** Required country select with full country names. */
export function StallCountryField({
  value,
  onChange,
  disabled,
  hint,
  required = true,
}: {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  hint?: string;
  /** false lets an older stall with no saved country stay empty until the seller chooses. */
  required?: boolean;
}) {
  return (
    <div className="pc-sd-field">
      <label htmlFor="stall-country">Country</label>
      <select
        id="stall-country"
        required={required}
        disabled={disabled}
        value={value}
        autoComplete="country"
        aria-describedby={hint ? "stall-country-hint" : undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {value === "" ? (
          <option value="" disabled>
            Choose a country
          </option>
        ) : null}
        {STALL_COUNTRY_OPTIONS.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
      {hint ? (
        <p id="stall-country-hint" className="pc-sd-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
