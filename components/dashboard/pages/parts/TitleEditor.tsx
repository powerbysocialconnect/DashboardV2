"use client";

import { readTitle, TITLE_MAX_CHARS, TITLE_SIZES, titleSizeClass, type TitleAlign, type TitleLevel, type TitleSize } from "@/lib/pages/titlePart";
import { ui } from "@/components/dashboard/dashboard-shell";
import { ChoiceRow, Field, type PartEditorProps } from "./shared";

export function TitleEditor({ part, onChange }: PartEditorProps) {
  const pid = part.id;
  const t = readTitle(part);
  const set = (patch: Record<string, unknown>) => onChange({ ...part, ...patch });
  return (
    <div className="space-y-5">
      <Field label="Title" htmlFor={`${pid}-tt`} hint={`Up to ${TITLE_MAX_CHARS} characters. Leave it empty to hide the title.`}>
        <input id={`${pid}-tt`} className={ui.input} value={part.title_text || ""} maxLength={TITLE_MAX_CHARS} placeholder="Your page title" onChange={(e) => set({ title_text: e.target.value })} />
      </Field>
      <Field label="Small label above (optional)" htmlFor={`${pid}-tl`} hint="For example: a season name or a short tag.">
        <input id={`${pid}-tl`} className={ui.input} value={part.title_label || ""} maxLength={TITLE_MAX_CHARS} placeholder="Your label" onChange={(e) => set({ title_label: e.target.value })} />
      </Field>
      <Field label="Second line (optional)" htmlFor={`${pid}-ts`} hint="A softer line under the title.">
        <input id={`${pid}-ts`} className={ui.input} value={part.title_subtitle || ""} maxLength={TITLE_MAX_CHARS} placeholder="A short line of text" onChange={(e) => set({ title_subtitle: e.target.value })} />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ChoiceRow<TitleSize>
          legend="Size"
          value={t.size}
          options={TITLE_SIZES.map((s) => ({ value: s, label: s.toUpperCase() }))}
          onPick={(v) => set({ title_size: v })}
        />
        <ChoiceRow<TitleAlign>
          legend="Alignment"
          value={t.align}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Centre" },
          ]}
          onPick={(v) => set({ title_align: v })}
        />
      </div>
      <ChoiceRow<TitleLevel>
        legend="Google heading level"
        value={t.level}
        options={[
          { value: "h1", label: "Main heading (H1)" },
          { value: "h2", label: "Section heading (H2)" },
        ]}
        onPick={(v) => set({ title_level: v })}
      />
      <p className={ui.muted}>
        Use one main heading (H1) per page. Google reads it as the page&apos;s main topic. Pick H2 for a title further down the page.
      </p>
      <div>
        <span className={ui.label}>Preview</span>
        <div className="overflow-hidden rounded-lg border border-[#E5E0DA] bg-white p-5 sm:p-8">
          <div className={t.align === "center" ? "text-center" : ""}>
            {t.label && <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[#6B625D]">{t.label}</p>}
            {t.text ? (
              <p className={`font-black uppercase tracking-tight text-[#141312] ${titleSizeClass(t.size)}`}>{t.text}</p>
            ) : (
              <p className="text-sm text-[#756D67]">Your title shows here.</p>
            )}
            {t.subtitle && <p className="mt-4 text-[16px] leading-[1.7] text-[#6B625D]">{t.subtitle}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
