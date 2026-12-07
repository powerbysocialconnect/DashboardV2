"use client";

import React, { useId } from "react";
import { formatPrice } from "@/lib/currency";
import type { ProductModifier } from "@/lib/commerce/modifiers";

export type ModifierValues = Record<string, string | boolean>;

interface Props {
  modifiers: ProductModifier[];
  values: ModifierValues;
  onChange: (next: ModifierValues) => void;
  currency: string;
  error?: string | null;
}

function priceTag(delta: number | null | undefined, currency: string) {
  const n = Number(delta) || 0;
  return n > 0 ? ` (+${formatPrice(n, currency)})` : "";
}

/**
 * Shopper inputs for product add-ons. Uses theme tokens only, so every theme gets it for free.
 * Prices shown here are hints; checkout re-prices from the database.
 */
export default function ProductModifiers({ modifiers, values, onChange, currency, error }: Props) {
  const baseId = useId();
  if (!modifiers.length) return null;
  const sorted = [...modifiers].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const set = (id: string, v: string | boolean) => onChange({ ...values, [id]: v });

  const fieldClass =
    "w-full min-h-[44px] rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-surface)] px-3 py-2 text-[14px] text-[var(--pc-text)] focus:outline-none focus:ring-2 focus:ring-[var(--pc-accent)]";

  return (
    <div className="space-y-4" data-pc-modifiers="true">
      {sorted.map((m) => {
        const id = `${baseId}-${m.id}`;
        const helpId = m.help_text ? `${id}-help` : undefined;
        const label = (
          <>
            {m.label}
            {m.required ? <span aria-hidden="true"> *</span> : null}
            {m.kind !== "select" ? priceTag(m.price_delta, currency) : null}
          </>
        );

        if (m.kind === "checkbox") {
          return (
            <label key={m.id} htmlFor={id} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-[var(--pc-text)]">
              <input
                id={id}
                type="checkbox"
                className="h-5 w-5 accent-[var(--pc-accent)]"
                checked={values[m.id] === true}
                onChange={(e) => set(m.id, e.target.checked)}
                aria-describedby={helpId}
              />
              <span>{label}</span>
              {m.help_text && (
                <span id={helpId} className="sr-only">
                  {m.help_text}
                </span>
              )}
            </label>
          );
        }

        const current = typeof values[m.id] === "string" ? (values[m.id] as string) : "";
        return (
          <div key={m.id} className="space-y-1.5">
            <label htmlFor={id} className="block text-[13px] font-semibold text-[var(--pc-text)]">
              {label}
            </label>
            {m.kind === "select" ? (
              <select
                id={id}
                className={fieldClass}
                value={current}
                required={m.required}
                onChange={(e) => set(m.id, e.target.value)}
                aria-describedby={helpId}
              >
                <option value="">{m.required ? "Choose an option" : "None"}</option>
                {(m.options || []).map((o) => (
                  <option key={o.label} value={o.label}>
                    {o.label}
                    {priceTag(o.price_delta ?? m.price_delta, currency)}
                  </option>
                ))}
              </select>
            ) : m.kind === "textarea" ? (
              <textarea
                id={id}
                className={`${fieldClass} min-h-[88px]`}
                maxLength={m.max_length}
                value={current}
                required={m.required}
                onChange={(e) => set(m.id, e.target.value)}
                aria-describedby={helpId}
              />
            ) : (
              <input
                id={id}
                type="text"
                className={fieldClass}
                maxLength={m.max_length}
                value={current}
                required={m.required}
                onChange={(e) => set(m.id, e.target.value)}
                aria-describedby={helpId}
              />
            )}
            {m.help_text && (
              <p id={helpId} className="text-[12px] text-[var(--pc-muted)]">
                {m.help_text}
              </p>
            )}
          </div>
        );
      })}
      {error && (
        <p role="alert" className="text-[13px] font-semibold text-[var(--pc-sale,#b42318)]">
          {error}
        </p>
      )}
    </div>
  );
}
