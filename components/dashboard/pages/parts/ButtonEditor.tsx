"use client";

import { ArrowRight } from "lucide-react";
import { LinkPicker } from "@/components/theme-editor/LinkPicker";
import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { ui } from "@/components/dashboard/dashboard-shell";
import { BUTTON_SHAPES, BUTTON_SIZES, BUTTON_STYLES, buttonStyleClasses, readButtonStyle, type ButtonShape, type ButtonSize, type ButtonStyle } from "@/lib/pages/parts/buttonStyle";
import { ChoiceRow, Field, type PartEditorProps } from "./shared";

const STYLE_LABELS: Record<ButtonStyle, string> = { solid: "Solid", outline: "Outline", text: "Text link" };
const SHAPE_LABELS: Record<ButtonShape, string> = { square: "Square", rounded: "Rounded", pill: "Pill" };
const SIZE_LABELS: Record<ButtonSize, string> = { s: "Small", m: "Medium", l: "Large" };

export function ButtonEditor({ part, onChange, storeId }: PartEditorProps) {
  const w = useSiteWords();
  const pid = part.id;
  const style = readButtonStyle(part);
  const set = (patch: Record<string, unknown>) => onChange({ ...part, ...patch });
  return (
    <div className="space-y-5">
      <Field label="Heading (optional)" htmlFor={`${pid}-h`}>
        <input id={`${pid}-h`} className={ui.input} value={part.cta_heading || ""} onChange={(e) => onChange({ ...part, cta_heading: e.target.value })} />
      </Field>
      <Field label="Short text (optional)" htmlFor={`${pid}-d`}>
        <input id={`${pid}-d`} className={ui.input} value={part.cta_description || ""} onChange={(e) => onChange({ ...part, cta_description: e.target.value })} />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Button words" htmlFor={`${pid}-bl`}>
          <input id={`${pid}-bl`} className={ui.input} value={part.cta_button_text || ""} placeholder={w.buttonExample} onChange={(e) => onChange({ ...part, cta_button_text: e.target.value })} />
        </Field>
        <Field label="Where the button goes" htmlFor={`${pid}-bu`}>
          <LinkPicker storeId={storeId} value={part.cta_button_url || ""} onChange={(v) => onChange({ ...part, cta_button_url: String(typeof v === "string" ? v : v.url) })} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ChoiceRow<ButtonStyle>
          legend="Look"
          value={style.style}
          options={BUTTON_STYLES.map((s) => ({ value: s, label: STYLE_LABELS[s] }))}
          onPick={(v) => set({ cta_button_style: v })}
        />
        <ChoiceRow<ButtonShape>
          legend="Corners"
          value={style.shape}
          options={BUTTON_SHAPES.map((s) => ({ value: s, label: SHAPE_LABELS[s] }))}
          onPick={(v) => set({ cta_button_shape: v })}
        />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ChoiceRow<ButtonSize>
          legend="Size"
          value={style.size}
          options={BUTTON_SIZES.map((s) => ({ value: s, label: SIZE_LABELS[s] }))}
          onPick={(v) => set({ cta_button_size: v })}
        />
        <div>
          <span className={ui.label}>Arrow</span>
          <button
            type="button"
            aria-pressed={style.arrow}
            onClick={() => set({ cta_button_arrow: !style.arrow })}
            className={`${ui.button} min-h-10 ${style.arrow ? "!border-[#141312] !bg-[#141312] !text-white" : ""}`}
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            Show an arrow after the words
          </button>
        </div>
      </div>

      <div>
        <span className={ui.label}>Preview</span>
        <div className="flex min-h-24 items-center justify-center overflow-hidden rounded-lg border border-[#E5E0DA] bg-white p-5 text-[#141312]">
          <span className={buttonStyleClasses(part)}>
            {part.cta_button_text || "Button words"}
            {style.arrow && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </span>
        </div>
      </div>
    </div>
  );
}
