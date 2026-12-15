"use client";

import { ui } from "@/components/dashboard/dashboard-shell";
import { Field, type PartEditorProps } from "./shared";

export function SpaceEditor({ part, onChange }: PartEditorProps) {
  return (
    <Field label="How much room?" htmlFor={`${part.id}-sp`}>
      <select id={`${part.id}-sp`} className={ui.input} value={part.height ?? 48} onChange={(e) => onChange({ ...part, height: Number(e.target.value) })}>
        <option value={24}>A little</option>
        <option value={48}>Medium</option>
        <option value={96}>A lot</option>
      </select>
    </Field>
  );
}
