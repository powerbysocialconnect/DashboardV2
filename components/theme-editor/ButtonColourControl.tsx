"use client";

import React from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LOW_CONTRAST_WARNING,
  buttonColourKeys,
  isReadablePair,
  parseHex,
} from "@/lib/themes/buttonColours";

/** A valid 6-digit hex for <input type="color">, or the fallback. */
function swatch(value: unknown, fallback: string): string {
  const rgb = parseHex(value);
  if (!rgb) return fallback;
  return `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function ColourRow({
  id,
  label,
  value,
  fallback,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  fallback: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="color"
        value={swatch(value, fallback)}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="h-11 w-11 shrink-0 cursor-pointer rounded border bg-background p-0.5 md:h-9 md:w-11"
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="mb-1.5 block text-[11px] text-muted-foreground">
          {label}
        </label>
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={fallback}
          aria-label={`${label} (hex)`}
          className="h-9 max-w-[140px] font-mono text-xs"
        />
      </div>
    </div>
  );
}

/**
 * One button's colour choice, shown under the button's text field.
 * "Use theme colours" is the default and shows nothing more; "Custom" opens a fill and a
 * text picker for this button only. A low-contrast pair gets a plain warning, never a block.
 */
export function ButtonColourControl({
  labelKey,
  values,
  onChange,
  idPrefix,
  defaults,
}: {
  labelKey: string;
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  idPrefix: string;
  /** Hex colours to start from when the owner picks Custom. */
  defaults?: { fill?: string; text?: string };
}) {
  const keys = buttonColourKeys(labelKey);
  const custom = values[keys.mode] === "custom";
  const fill = typeof values[keys.fill] === "string" ? (values[keys.fill] as string) : "";
  const text = typeof values[keys.text] === "string" ? (values[keys.text] as string) : "";
  const startFill = swatch(defaults?.fill, "#111111");
  const startText = swatch(defaults?.text, "#ffffff");
  const shownFill = fill || startFill;
  const shownText = text || startText;
  const readable = isReadablePair(shownFill, shownText);
  const base = `${idPrefix}-${labelKey}`;

  return (
    <div className="mt-2 space-y-2" data-testid={`button-colour-${labelKey}`}>
      <div className="flex items-center justify-between gap-3">
        <span id={`${base}-lbl`} className="text-[11px] font-medium text-muted-foreground">
          Button colour
        </span>
        <Select
          value={custom ? "custom" : "theme"}
          onValueChange={(v) => {
            if (v === "custom") {
              if (!fill) onChange(keys.fill, startFill);
              if (!text) onChange(keys.text, startText);
              onChange(keys.mode, "custom");
            } else {
              onChange(keys.mode, "");
            }
          }}
        >
          <SelectTrigger
            aria-labelledby={`${base}-lbl`}
            className="h-11 w-[170px] text-xs md:h-8"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="theme">Use theme colours</SelectItem>
            <SelectItem value="custom">Custom</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {custom && (
        <div className="space-y-2 rounded-md border border-border/70 bg-muted/30 p-2.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ColourRow
              id={`${base}-fill`}
              label="Button fill"
              value={shownFill}
              fallback={startFill}
              onChange={(v) => onChange(keys.fill, v)}
            />
            <ColourRow
              id={`${base}-text`}
              label="Button text"
              value={shownText}
              fallback={startText}
              onChange={(v) => onChange(keys.text, v)}
            />
          </div>
          {!readable && (
            <p className="text-[11px] text-amber-800" role="status" data-testid={`button-colour-warning-${labelKey}`}>
              {LOW_CONTRAST_WARNING}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
