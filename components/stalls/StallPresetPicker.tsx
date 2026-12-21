"use client";

import { Footprints, Laptop, Shirt, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { STALL_ITEM_PRESETS, STALL_PRESET_CONFIG, type StallItemPreset } from "@/lib/stalls/itemPresets";

const ICONS: Record<StallItemPreset, LucideIcon> = {
  clothing: Shirt,
  shoes: Footprints,
  electronics: Laptop,
  custom: SlidersHorizontal,
};

/** Four tiles that choose which fields the item form shows. They never fill anything in. */
export function StallPresetPicker({ value, onChange }: { value: StallItemPreset; onChange: (preset: StallItemPreset) => void }) {
  return (
    <div className="pc-sd-presets" role="radiogroup" aria-label="What are you selling?">
      {STALL_ITEM_PRESETS.map((preset) => {
        const Icon = ICONS[preset];
        const config = STALL_PRESET_CONFIG[preset];
        return (
          <label key={preset} className={`pc-sd-preset${value === preset ? " is-selected" : ""}`}>
            <input
              type="radio"
              name="stall-item-preset"
              className="sr-only"
              checked={value === preset}
              onChange={() => onChange(preset)}
            />
            <Icon size={22} strokeWidth={1.6} aria-hidden />
            <strong>{config.label}</strong>
            <small>{config.hint}</small>
          </label>
        );
      })}
    </div>
  );
}
