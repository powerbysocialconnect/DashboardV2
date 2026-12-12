"use client";

import React, { useId } from "react";
import { ORDER_NOTE_MAX } from "@/lib/orders/orderNote";

interface OrderNoteFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  /** Hide the visible label (the drawer shows it on its toggle button). */
  hideLabel?: boolean;
  rows?: number;
  className?: string;
  /** Optional theme overrides; the defaults keep every other theme unchanged. */
  placeholder?: string;
  hint?: string;
  /** Characters-left text, {count} is filled in. */
  leftTemplate?: string;
}

/**
 * Shopper order note (delivery instructions, gift note). Plain text, max 500 characters.
 * The store owner sees it on the order page and in the new-order email.
 */
export default function OrderNoteField({
  value,
  onChange,
  label = "Order note",
  hideLabel,
  rows = 3,
  className = "",
  placeholder = "Add delivery instructions or a gift note...",
  hint = "The store will see this with your order.",
  leftTemplate = "{count} left",
}: OrderNoteFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const left = ORDER_NOTE_MAX - value.length;
  return (
    <div className={`space-y-1.5 ${className}`} data-order-note-field>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "block text-[11px] uppercase font-bold tracking-widest text-[var(--pc-text)]"}>
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        maxLength={ORDER_NOTE_MAX}
        onChange={(e) => onChange(e.target.value.slice(0, ORDER_NOTE_MAX))}
        aria-describedby={hintId}
        placeholder={placeholder || undefined}
        className="w-full border border-[var(--pc-border)] rounded-[var(--pc-radius)] bg-transparent p-3 text-[16px] md:text-[13px] text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] focus:outline-none focus:border-[var(--pc-text)]"
      />
      <p id={hintId} className="flex justify-between gap-3 text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
        <span>{hint}</span>
        <span aria-live="polite">{left < 100 ? leftTemplate.replace("{count}", String(left)) : ""}</span>
      </p>
    </div>
  );
}
