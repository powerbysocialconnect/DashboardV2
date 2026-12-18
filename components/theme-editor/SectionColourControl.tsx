"use client";

import React, { useState } from "react";
import { AlertTriangle, Palette, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  SECTION_COLOUR_GROUP_LABEL,
  SECTION_COLOUR_LOW_CONTRAST_WARNING,
  isSectionHexColour,
  sectionContrastStatus,
  toSwatchHex,
} from "@/lib/themes/sectionColours";

function SectionColourRow({
  id,
  label,
  value,
  fallbackHex,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  fallbackHex: string;
  onChange: (next: string) => void;
}) {
  // Non-null only while the user is typing an incomplete/invalid hex value.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const invalidDraft = draft !== null;
  const isCustom = value.trim().length > 0;

  const handleTextChange = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setDraft(null);
      onChange("");
      return;
    }
    if (isSectionHexColour(trimmed)) {
      setDraft(null);
      onChange(trimmed);
    } else {
      setDraft(raw);
    }
  };

  const handleBlur = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    setDraft(null);
    if (!trimmed && value) {
      onChange("");
    } else if (isSectionHexColour(trimmed) && trimmed !== value) {
      onChange(trimmed);
    }
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={`${id}-hex`} className="block text-xs font-medium text-foreground">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={toSwatchHex(value, fallbackHex)}
          onChange={(e) => {
            setDraft(null);
            onChange(e.target.value);
          }}
          aria-label={label}
          className="h-11 w-11 shrink-0 cursor-pointer rounded border border-border bg-background p-0.5 md:h-9 md:w-10"
        />
        <Input
          id={`${id}-hex`}
          value={shown}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          placeholder="Use theme colours"
          aria-label={`${label} (hex)`}
          aria-invalid={invalidDraft || undefined}
          className="h-11 min-w-0 flex-1 font-mono text-xs md:h-9"
        />
      </div>
      {invalidDraft ? (
        <p className="text-[11px] text-amber-700">Enter a full hex colour (for example #1a2b3c)</p>
      ) : !isCustom ? (
        <p className="text-[11px] text-muted-foreground">Use theme colours</p>
      ) : null}
    </div>
  );
}

/**
 * Shared "Section colours" control group for every section in both the owner
 * theme editor and the admin page section editor.
 *
 * - Both Background colour and Text colour are empty by default ("Use theme colours").
 * - Includes a "Reset to theme colours" button whenever either colour is set.
 * - Shows a plain WCAG AA (4.5:1) contrast warning when readability drops below 4.5:1.
 */
export function SectionColourControl({
  idPrefix,
  backgroundColor,
  textColor,
  fallbackBg = "#ffffff",
  fallbackFg = "#111111",
  onChange,
  onReset,
}: {
  idPrefix: string;
  backgroundColor: string;
  textColor: string;
  /** Resolved theme background hex, used for swatch preview & contrast checking. */
  fallbackBg?: string;
  /** Resolved theme text hex, used for swatch preview & contrast checking. */
  fallbackFg?: string;
  onChange: (next: { backgroundColor?: string; textColor?: string }) => void;
  onReset?: () => void;
}) {
  const bg = backgroundColor ?? "";
  const fg = textColor ?? "";
  const hasCustom = bg.trim().length > 0 || fg.trim().length > 0;
  const safeFallbackBg = toSwatchHex(fallbackBg, "#ffffff");
  const safeFallbackFg = toSwatchHex(fallbackFg, "#111111");

  const contrast = sectionContrastStatus({
    backgroundColor: bg,
    textColor: fg,
    fallbackBg: safeFallbackBg,
    fallbackFg: safeFallbackFg,
  });

  const handleReset = () => {
    if (onReset) {
      onReset();
    } else {
      onChange({ backgroundColor: "", textColor: "" });
    }
  };

  return (
    <div
      className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3"
      data-testid={`section-colours-${idPrefix}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Palette className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <span className="text-xs font-semibold text-foreground">
            {SECTION_COLOUR_GROUP_LABEL}
          </span>
        </div>
        {hasCustom && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            data-testid={`section-colours-reset-${idPrefix}`}
            className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="mr-1 h-3 w-3" aria-hidden="true" />
            Reset to theme colours
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SectionColourRow
          id={`${idPrefix}-sec-bg`}
          label="Background colour"
          value={bg}
          fallbackHex={safeFallbackBg}
          onChange={(nextBg) =>
            onChange({
              backgroundColor: nextBg,
              textColor: fg,
            })
          }
        />
        <SectionColourRow
          id={`${idPrefix}-sec-fg`}
          label="Text colour"
          value={fg}
          fallbackHex={safeFallbackFg}
          onChange={(nextFg) =>
            onChange({
              backgroundColor: bg,
              textColor: nextFg,
            })
          }
        />
      </div>

      {contrast.lowContrast && (
        <div
          className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900"
          role="status"
          data-testid={`section-colours-contrast-warning-${idPrefix}`}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {SECTION_COLOUR_LOW_CONTRAST_WARNING}{" "}
            {contrast.ratio !== null ? `(${contrast.ratio.toFixed(1)}:1)` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
