"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useState } from "react";
import { Check } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import {
  ICON_ROW_ICONS,
  ICON_ROW_MAX_ITEMS,
  ICON_ROW_MIN_ITEMS,
  ICON_ROW_TEXT_MAX,
  ICON_ROW_TITLE_MAX,
  readIconRow,
  type IconRowItem,
} from "@/lib/pages/parts/iconRow";
import { ChoiceRow, Field, type PartEditorProps } from "./shared";
import { IconRowGlyph } from "@/components/themes/sections/page_blocks/IconRowBlock";

const COUNT_OPTIONS: { value: string; label: string }[] = [
  { value: "2", label: "2 icons" },
  { value: "3", label: "3 icons" },
  { value: "4", label: "4 icons" },
];

const SUGGESTED = ["truck", "rotate-ccw", "headphones", "shield-check"];

export function IconRowEditor({ part, onChange }: PartEditorProps) {
  const w = useSiteWords();
  const pid = part.id;
  const items = readIconRow(part);
  const [openPicker, setOpenPicker] = useState<number | null>(null);

  const setItems = (next: IconRowItem[]) => onChange({ ...part, items: next } as unknown as PartEditorProps["part"]);

  const setCount = (count: number) => {
    const next = items.slice(0, count);
    while (next.length < count) {
      const icon = SUGGESTED[next.length] || "star";
      next.push({ icon, title: "", text: "" });
    }
    setOpenPicker(null);
    setItems(next);
  };

  const patchItem = (index: number, patch: Partial<IconRowItem>) => {
    setItems(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  return (
    <div className="space-y-5">
      <p className={ui.muted}>
        Write your own words. The grey text in the boxes is only an example and is never saved or shown on your {w.site}.
      </p>
      <ChoiceRow
        legend="How many icons?"
        value={String(items.length)}
        options={COUNT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        onPick={(v) => setCount(Number(v))}
      />
      <ol className="space-y-4">
        {items.map((item, index) => {
          const iconLabel = ICON_ROW_ICONS.find((i) => i.id === item.icon)?.label || "Star";
          return (
            <li key={index} className="rounded-lg border border-[#E5E0DA] bg-white p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold">Item {index + 1}</span>
                <button
                  type="button"
                  className={ui.button}
                  aria-expanded={openPicker === index}
                  onClick={() => setOpenPicker(openPicker === index ? null : index)}
                >
                  <IconRowGlyph id={item.icon} className="h-4 w-4" />
                  {iconLabel}
                </button>
              </div>
              {openPicker === index && (
                <div className="mb-4 rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-3">
                  <p className="mb-2 text-xs font-semibold text-[#6B625D]">Choose an icon (icons only, no emojis)</p>
                  <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
                    {ICON_ROW_ICONS.map((choice) => {
                      const picked = choice.id === item.icon;
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          title={choice.label}
                          aria-label={choice.label}
                          aria-pressed={picked}
                          onClick={() => {
                            patchItem(index, { icon: choice.id });
                            setOpenPicker(null);
                          }}
                          className={`relative flex h-10 items-center justify-center rounded-md border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141312] ${
                            picked ? "border-[#141312] bg-[#141312] text-white" : "border-transparent bg-white text-[#3d3733] hover:bg-[#EDE9E5]"
                          }`}
                        >
                          <IconRowGlyph id={choice.id} className="h-5 w-5" />
                          {picked && <Check className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-white text-[#141312]" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="space-y-4">
                <Field label="Short title" htmlFor={`${pid}-it-${index}`} hint={`Up to ${ICON_ROW_TITLE_MAX} characters.`}>
                  <input
                    id={`${pid}-it-${index}`}
                    className={ui.input}
                    value={item.title}
                    maxLength={ICON_ROW_TITLE_MAX}
                    placeholder={index === 0 ? "Free delivery" : index === 1 ? "Easy returns" : "Here to help"}
                    onChange={(e) => patchItem(index, { title: e.target.value })}
                  />
                </Field>
                <Field label="One line of text" htmlFor={`${pid}-ix-${index}`} hint={`Up to ${ICON_ROW_TEXT_MAX} characters. Keep it short.`}>
                  <input
                    id={`${pid}-ix-${index}`}
                    className={ui.input}
                    value={item.text}
                    maxLength={ICON_ROW_TEXT_MAX}
                    placeholder="On orders over GBP 40"
                    onChange={(e) => patchItem(index, { text: e.target.value })}
                  />
                </Field>
              </div>
            </li>
          );
        })}
      </ol>
      <p className={ui.muted}>
        {items.length === ICON_ROW_MIN_ITEMS ? "You can add up to four icons." : `You can have between ${ICON_ROW_MIN_ITEMS} and ${ICON_ROW_MAX_ITEMS} icons.`}
      </p>
    </div>
  );
}
