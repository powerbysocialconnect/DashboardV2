"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MultiSelect } from "@/components/ui/multi-select";
import { REGION_PRESETS, REST_OF_WORLD, STRIPE_SHIPPING_COUNTRIES, countryName } from "@/lib/shipping/countries";
import { toFreeShippingRule } from "@/lib/discounts/freeShippingRule";

export interface FreeShippingRuleForm {
  scope: "all" | "selected";
  countries: string[];
  capOn: boolean;
  cap: string;
}

export const EMPTY_FREE_SHIPPING_RULE: FreeShippingRuleForm = { scope: "all", countries: [], capOn: false, cap: "" };

function locale() {
  return typeof navigator !== "undefined" && navigator.language ? navigator.language : "en";
}

/** Form state from a saved discount row. */
export function ruleFormFromRow(row: {
  free_shipping?: boolean | null;
  free_shipping_countries?: string[] | null;
  free_shipping_max_rate?: number | string | null;
}): FreeShippingRuleForm {
  const rule = toFreeShippingRule({ ...row, free_shipping: true });
  return {
    scope: rule?.countries ? "selected" : "all",
    countries: rule?.countries ?? [],
    capOn: rule?.maxRate !== null && rule?.maxRate !== undefined,
    cap: rule?.maxRate !== null && rule?.maxRate !== undefined ? String(rule.maxRate) : "",
  };
}

/** Why the rule can't be saved yet, or null. Incomplete restrictions must never save as "no restriction". */
export function freeShippingRuleError(freeShipping: boolean, f: FreeShippingRuleForm): string | null {
  if (!freeShipping) return null;
  if (f.scope === "selected" && f.countries.length === 0) return "Choose at least one country, or pick All countries.";
  if (f.capOn && (f.cap.trim() === "" || !Number.isFinite(Number(f.cap)) || Number(f.cap) < 0)) {
    return "Enter a maximum rate of 0 or more, or untick the rate limit.";
  }
  return null;
}

/** API payload columns. Call only when freeShippingRuleError() is null. */
export function ruleColumns(freeShipping: boolean, f: FreeShippingRuleForm) {
  if (!freeShipping) return { free_shipping_countries: null, free_shipping_max_rate: null };
  const cap = f.capOn && f.cap !== "" ? Number(f.cap) : null;
  return {
    free_shipping_countries: f.scope === "selected" && f.countries.length ? f.countries : null,
    free_shipping_max_rate: cap !== null && Number.isFinite(cap) && cap >= 0 ? cap : null,
  };
}

/** "Free shipping · United Kingdom only · rates up to £10.00", or null when the code has no free shipping. */
export function freeShippingSummary(
  row: { free_shipping?: boolean | null; free_shipping_countries?: string[] | null; free_shipping_max_rate?: number | string | null },
  formatMoney: (n: number) => string
): string | null {
  const rule = toFreeShippingRule(row);
  if (!rule) return null;
  const parts = ["Free shipping"];
  if (rule.countries) {
    const names = rule.countries.map((c) => countryName(c, locale()));
    parts.push(names.length === 1 ? `${names[0]} only` : names.length <= 3 ? names.join(", ") : `${names.length} countries`);
  }
  if (rule.maxRate !== null) parts.push(`rates up to ${formatMoney(rule.maxRate)}`);
  return parts.join(" · ");
}

export function FreeShippingRuleFields({
  idPrefix,
  value,
  onChange,
  currency,
}: {
  idPrefix: string;
  value: FreeShippingRuleForm;
  onChange: (next: FreeShippingRuleForm) => void;
  currency: string | null | undefined;
}) {
  const options = useMemo(() => {
    const l = locale();
    return STRIPE_SHIPPING_COUNTRIES.map((c) => ({ value: c, label: countryName(c, l) })).sort((a, b) => a.label.localeCompare(b.label, l));
  }, []);
  const presets = REGION_PRESETS.filter((p) => !p.countries.includes(REST_OF_WORLD));
  const capInvalid = value.capOn && (value.cap.trim() === "" || !Number.isFinite(Number(value.cap)) || Number(value.cap) < 0);
  const noCountries = value.scope === "selected" && value.countries.length === 0;

  return (
    <div className="col-span-2 space-y-4 rounded-lg border p-3">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Countries</legend>
        {(["all", "selected"] as const).map((scope) => (
          <label key={scope} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input
              type="radio"
              name={`${idPrefix}-fs-scope`}
              className="h-5 w-5"
              checked={value.scope === scope}
              onChange={() => onChange({ ...value, scope })}
            />
            {scope === "all" ? "All countries" : "Selected countries"}
          </label>
        ))}
        {value.scope === "selected" && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => onChange({ ...value, countries: Array.from(new Set([...value.countries, ...p.countries])) })}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <MultiSelect
              className="[&_.flex-wrap>div]:max-w-full [&_input]:min-w-0"
              options={options}
              selected={value.countries}
              onChange={(countries) => onChange({ ...value, countries })}
              placeholder="Select countries"
            />
            {noCountries && (
              <p className="text-sm font-medium text-destructive" role="alert">Choose at least one country, or pick All countries.</p>
            )}
          </div>
        )}
      </fieldset>
      <div className="space-y-2">
        <p className="text-sm font-medium">Shipping rates</p>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={value.capOn}
            onChange={(e) => onChange({ ...value, capOn: e.target.checked })}
          />
          Exclude shipping rates over a certain amount
        </label>
        {value.capOn && (
          <div className="space-y-1">
            <label htmlFor={`${idPrefix}-fs-cap`} className="text-sm">
              Maximum rate ({currency})
            </label>
            <Input
              id={`${idPrefix}-fs-cap`}
              type="number"
              min="0"
              step="0.01"
              className="min-h-11"
              value={value.cap}
              aria-invalid={capInvalid}
              onChange={(e) => onChange({ ...value, cap: e.target.value })}
            />
            {capInvalid && <p className="text-sm text-destructive">Enter an amount of 0 or more.</p>}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Local delivery and pickup aren&apos;t affected.</p>
    </div>
  );
}
