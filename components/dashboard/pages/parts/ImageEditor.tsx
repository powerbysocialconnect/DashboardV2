"use client";

import { LinkPicker } from "@/components/theme-editor/LinkPicker";
import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { ui } from "@/components/dashboard/dashboard-shell";
import { Field, PICKED, PictureField, type PartEditorProps } from "./shared";

export function ImageEditor({ part, onChange, storeId }: PartEditorProps) {
  const w = useSiteWords();
  const pid = part.id;
  return (
    <div className="space-y-5">
      <PictureField part={part} onChange={onChange} />
      {part.image_url && (
        <Field label="Describe the picture" htmlFor={`${pid}-alt`} hint="Read out loud to people who cannot see it.">
          <input id={`${pid}-alt`} className={ui.input} value={part.image_alt || ""} onChange={(e) => onChange({ ...part, image_alt: e.target.value })} />
        </Field>
      )}
      <Field label="Heading" htmlFor={`${pid}-h`}>
        <input id={`${pid}-h`} className={ui.input} value={part.heading || ""} onChange={(e) => onChange({ ...part, heading: e.target.value })} />
      </Field>
      <Field label="Text" htmlFor={`${pid}-t`}>
        <textarea id={`${pid}-t`} rows={4} className={`${ui.input} min-h-28`} value={part.content || ""} onChange={(e) => onChange({ ...part, content: e.target.value })} />
      </Field>
      <fieldset>
        <legend className={ui.label}>Which side is the picture on?</legend>
        <div className="flex gap-2">
          {(["left", "right"] as const).map((side) => (
            <button
              key={side}
              type="button"
              aria-pressed={(part.image_position || "left") === side}
              onClick={() => onChange({ ...part, image_position: side })}
              className={`${ui.button} ${(part.image_position || "left") === side ? PICKED : ""}`}
            >
              {side === "left" ? "Left" : "Right"}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Button words (optional)" htmlFor={`${pid}-bl`}>
          <input id={`${pid}-bl`} className={ui.input} value={part.ctaLabel || ""} placeholder={w.imageButtonExample} onChange={(e) => onChange({ ...part, ctaLabel: e.target.value })} />
        </Field>
        <Field label="Where the button goes" htmlFor={`${pid}-bu`}>
          <LinkPicker storeId={storeId} value={part.ctaLink || ""} onChange={(v) => onChange({ ...part, ctaLink: String(typeof v === "string" ? v : v.url) })} />
        </Field>
      </div>
    </div>
  );
}
