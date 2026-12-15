"use client";

import { LinkPicker } from "@/components/theme-editor/LinkPicker";
import { ui } from "@/components/dashboard/dashboard-shell";
import { Field, type PartEditorProps } from "./shared";

export function ButtonEditor({ part, onChange, storeId }: PartEditorProps) {
  const pid = part.id;
  return (
    <div className="space-y-5">
      <Field label="Heading (optional)" htmlFor={`${pid}-h`}>
        <input id={`${pid}-h`} className={ui.input} value={part.cta_heading || ""} onChange={(e) => onChange({ ...part, cta_heading: e.target.value })} />
      </Field>
      <Field label="Short text (optional)" htmlFor={`${pid}-d`}>
        <input id={`${pid}-d`} className={ui.input} value={part.cta_description || ""} onChange={(e) => onChange({ ...part, cta_description: e.target.value })} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Button words" htmlFor={`${pid}-bl`}>
          <input id={`${pid}-bl`} className={ui.input} value={part.cta_button_text || ""} placeholder="Shop now" onChange={(e) => onChange({ ...part, cta_button_text: e.target.value })} />
        </Field>
        <Field label="Where the button goes" htmlFor={`${pid}-bu`}>
          <LinkPicker storeId={storeId} value={part.cta_button_url || ""} onChange={(v) => onChange({ ...part, cta_button_url: String(typeof v === "string" ? v : v.url) })} />
        </Field>
      </div>
    </div>
  );
}
