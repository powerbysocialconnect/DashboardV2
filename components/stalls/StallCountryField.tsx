"use client";

import { StallFieldSelect } from "@/components/stalls/StallFieldSelect";
import { useEffect, useState } from "react";
import { defaultStallCountry, stallCountryName, stallCountryOptions } from "@/lib/stalls/places/countries";

/** The browser's country guess (device time zone, then browser language, else United Kingdom). Runs after mount. */
export function useBrowserCountry(): string {
  const [code, setCode] = useState("GB");
  useEffect(() => {
    let timeZone: string | undefined;
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      timeZone = undefined;
    }
    const locales = typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- time zone and browser language are only known after mount
    setCode(defaultStallCountry(locales, timeZone));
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
  lockedNote,
}: {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  hint?: string;
  /** false lets an older stall with no saved country stay empty until the seller chooses. */
  required?: boolean;
  /** When set, the select is disabled and this note explains why (the country is locked after the first order). */
  lockedNote?: string;
}) {
  const options = stallCountryOptions();
  // An older stall may have a country that cannot sell yet: show it, and ask for a supported one.
  const unsupported = value !== "" && !options.some((c) => c.code === value);
  return (
    <div className="pc-sd-field">
      <label htmlFor="stall-country">Country</label>
      <StallFieldSelect
        id="stall-country"
        required={required}
        disabled={disabled || Boolean(lockedNote)}
        value={value}
        placeholder="Choose a country"
        aria-describedby={[lockedNote ? "stall-country-locked" : "", unsupported ? "stall-country-note" : "", hint ? "stall-country-hint" : ""].filter(Boolean).join(" ") || undefined}
        onValueChange={onChange}
        options={[
          ...(unsupported ? [{ value, label: stallCountryName(value) || value, disabled: true }] : []),
          ...options.map((c) => ({ value: c.code, label: c.name })),
        ]}
      />
      {lockedNote ? (
        <p id="stall-country-locked" className="pc-sd-hint" role="status">
          {lockedNote}
        </p>
      ) : null}
      {unsupported && !lockedNote ? (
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
