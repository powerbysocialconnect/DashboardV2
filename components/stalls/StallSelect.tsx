"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSheetHost } from "@/components/stalls/sheetHost";

export interface StallSelectOption {
  value: string;
  label: string;
}

/** Our own dropdown for the stall dashboard, in place of the browser's. Opens inside the sheet it is in. */
export function StallSelect({
  value,
  onChange,
  options,
  labelledBy,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  options: StallSelectOption[];
  /** The id of the text that names this field. */
  labelledBy: string;
  disabled?: boolean;
}) {
  const host = useSheetHost();
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className="pc-sd-select" aria-labelledby={labelledBy}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="pc-sd-menu" container={host}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="pc-sd-menu-item">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
