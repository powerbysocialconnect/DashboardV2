"use client"

import * as React from "react"
import * as SelectPrimitive from "@radix-ui/react-select"
import "./stall-field-select.css"

export type StallFieldSelectOption = { value: string; label: string; disabled?: boolean }

type Props = {
  value: string
  onValueChange: (value: string) => void
  options: StallFieldSelectOption[]
  placeholder?: string
  id?: string
  name?: string
  required?: boolean
  disabled?: boolean
  "aria-label"?: string
  "aria-describedby"?: string
}

/** One styled dropdown for stall screens and admin: closed and open states, no browser default. */
export function StallFieldSelect({ value, onValueChange, options, placeholder, id, name, required, disabled, ...rest }: Props) {
  return (
    <SelectPrimitive.Root value={value || undefined} onValueChange={onValueChange} name={name} required={required} disabled={disabled}>
      <SelectPrimitive.Trigger id={id} className="pc-fs-trigger" aria-label={rest["aria-label"]} aria-describedby={rest["aria-describedby"]}>
        <SelectPrimitive.Value placeholder={placeholder ?? "Choose"} />
        <SelectPrimitive.Icon asChild>
          <svg className="pc-fs-chevron" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M3 5.25 7 9l4-3.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
          </svg>
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content className="pc-fs-content" position="popper" sideOffset={4} align="start">
          <SelectPrimitive.Viewport className="pc-fs-viewport">
            {options.map((o) => (
              <SelectPrimitive.Item key={o.value} value={o.value} disabled={o.disabled} className="pc-fs-item">
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="pc-fs-check">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                    <path d="m2.75 7.25 2.8 2.8 5.7-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
                  </svg>
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}
