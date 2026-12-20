"use client";

import { useEffect, useState } from "react";
import { defaultStallCountry, stallCountryName, stallCountryOptions } from "@/lib/stalls/places/countries";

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
  const options = stallCountryOptions();
  // An older stall may have a country that cannot sell yet: show it, and ask for a supported one.
  const unsupported = value !== "" && !options.some((c) => c.code === value);
  return (
    <div className="pc-sd-field">
      <label htmlFor="stall-country">Country</label>
      <select
        id="stall-country"
        required={required}
        disabled={disabled}
        value={value}
        autoComplete="country"
        aria-describedby={[unsupported ? "stall-country-note" : "", hint ? "stall-country-hint" : ""].filter(Boolean).join(" ") || undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {value === "" ? (
          <option value="" disabled>
            Choose a country
          </option>
        ) : null}
        {unsupported ? (
          <option value={value} disabled>
            {stallCountryName(value) || value}
          </option>
        ) : null}
        {options.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
      {unsupported ? (
        <p id="stall-country-note" className="pc-sd-hint" role="status">
          Stalls cannot sell from {stallCountryName(value) || value} yet. Pick a supported country to keep going.
        </p>
      ) : null}
      {hint ? (
        <p id="stall-country-hint" className="pc-sd-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
