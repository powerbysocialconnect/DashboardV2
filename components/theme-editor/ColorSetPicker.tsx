"use client";

import { useState } from "react";
import { Check, Undo2 } from "lucide-react";
import type { ThemeColorPreset, ThemeTokenDefinition } from "@/lib/themes/types";
import { canUndoColorSet, colorSetValues, isColorSetSelected, usableColorSets } from "@/lib/themes/colorSets";

/**
 * One-click colour sets from the theme. Picking one only changes the colour settings
 * of the draft (the same fields listed below it), so every colour can still be changed
 * by hand afterwards. Available on every plan; nothing is saved until Publish.
 */
export function ColorSetPicker({
  presets,
  tokens,
  values,
  onApply,
  alsoReset = [],
  canEditColours = true,
}: {
  presets: ThemeColorPreset[] | undefined;
  tokens: ThemeTokenDefinition[];
  values: Record<string, unknown>;
  onApply: (next: Record<string, string>) => void;
  /** Other colour settings a set puts back to the theme's own value. */
  alsoReset?: readonly string[];
  /** False when the plan has no single colours below the sets. */
  canEditColours?: boolean;
}) {
  const sets = usableColorSets(presets);
  const [undo, setUndo] = useState<{ name: string; previous: Record<string, string>; applied: Record<string, string> } | null>(null);
  if (sets.length === 0) return null;

  const defaults = new Map(tokens.map((t) => [t.key, t.defaultValue]));

  function pick(preset: ThemeColorPreset) {
    const next = colorSetValues(preset, tokens, sets);
    for (const key of alsoReset) {
      if (!(key in next) && defaults.has(key)) next[key] = defaults.get(key) ?? "";
    }
    const previous: Record<string, string> = {};
    for (const key of Object.keys(next)) {
      previous[key] = String(values[key] ?? defaults.get(key) ?? "");
    }
    setUndo({ name: preset.name, previous, applied: next });
    onApply(next);
  }

  return (
    <div className="space-y-2" data-testid="color-sets">
      <div>
        <p className="text-sm font-medium">Colour sets</p>
        <p className="text-[11px] text-muted-foreground">
          Pick a ready-made set of colours.{canEditColours ? " You can still change any colour below." : ""}
        </p>
      </div>
      <div role="radiogroup" aria-label="Colour sets" className="grid grid-cols-2 gap-2">
        {sets.map((preset) => {
          const selected = isColorSetSelected(preset, tokens, values, sets);
          return (
            <button
              key={preset.name}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => pick(preset)}
              data-testid={`color-set-${preset.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`}
              className={`flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                selected
                  ? "border-foreground bg-muted/60 ring-2 ring-foreground/20"
                  : "border-border bg-background hover:border-foreground/50"
              }`}
            >
              <span className="flex shrink-0 overflow-hidden rounded-full border border-black/10" aria-hidden="true">
                {[preset.background, preset.surface || preset.background, preset.accent].map((c, i) => (
                  <span key={i} className="block h-6 w-3" style={{ backgroundColor: c }} />
                ))}
              </span>
              <span className="min-w-0 flex-1 break-words font-medium">{preset.name}</span>
              {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {undo && canUndoColorSet(undo.applied, tokens, values) && (
        <button
          type="button"
          onClick={() => {
            onApply(undo.previous);
            setUndo(null);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
          data-testid="color-set-undo"
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          Undo &ldquo;{undo.name}&rdquo;
        </button>
      )}
    </div>
  );
}
