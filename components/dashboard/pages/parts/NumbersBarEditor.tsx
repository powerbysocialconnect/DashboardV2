"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { ArrowDown, ArrowUp, Hash, Plus, Trash2 } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import {
  filledNumberItems,
  NUMBERS_BAR_MAX,
  NUMBERS_BAR_MIN,
  readNumbersBar,
  type NumbersBarItem,
} from "@/lib/pages/parts/numbers_bar";
import { Field, PICKED, type PartEditorProps } from "./shared";

function newNumberItem(): NumbersBarItem {
  return {
    id: `num_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    value: "",
    label: "",
  };
}

const SAMPLE_PLACEHOLDERS = [
  { value: "8 years", label: "In business" },
  { value: "4.9/5", label: "Customer rating" },
  { value: "15,000+", label: "Orders shipped" },
  { value: "24h", label: "Dispatch time" },
];

export function NumbersBarEditor({ part, onChange }: PartEditorProps) {
  const w = useSiteWords();
  const pid = part.id;
  const data = readNumbersBar(part);
  const items = data.items.length >= NUMBERS_BAR_MIN ? data.items : [
    ...data.items,
    ...Array.from({ length: NUMBERS_BAR_MIN - data.items.length }, () => newNumberItem()),
  ];

  const setItems = (next: NumbersBarItem[]) => onChange({ ...part, numbers: next });
  const updateItem = (idx: number, patch: Partial<NumbersBarItem>) =>
    setItems(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
  };
  const removeItem = (idx: number) => {
    if (items.length <= NUMBERS_BAR_MIN) return;
    setItems(items.filter((_, i) => i !== idx));
  };
  const addItem = () => {
    if (items.length >= NUMBERS_BAR_MAX) return;
    setItems([...items, newNumberItem()]);
  };

  const filled = filledNumberItems(items);

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className={ui.label}>Animation</legend>
        <button
          type="button"
          aria-pressed={data.countUp}
          onClick={() => onChange({ ...part, numbers_count_up: !data.countUp })}
          className={`${ui.button} min-h-10 ${data.countUp ? PICKED : ""}`}
        >
          Count up when scrolled into view
        </button>
        <p className="mt-1.5 text-sm text-[#6B625D]">
          Turns off automatically for visitors who prefer reduced motion.
        </p>
      </fieldset>

      <div className="space-y-3">
        <span className={ui.label}>Numbers ({items.length} of {NUMBERS_BAR_MAX})</span>
        {items.map((item, idx) => {
          const sample = SAMPLE_PLACEHOLDERS[idx % SAMPLE_PLACEHOLDERS.length];
          return (
            <div key={item.id} className="rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#6B625D]">Item {idx + 1}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move item ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move item ${idx + 1} down`}
                    disabled={idx === items.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove item ${idx + 1}`}
                    disabled={items.length <= NUMBERS_BAR_MIN}
                    onClick={() => removeItem(idx)}
                    className="flex h-9 w-9 items-center justify-center rounded-md text-[#A32929] hover:bg-[#FBEAEA] disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Number or short text" htmlFor={`${pid}-num-val-${idx}`}>
                  <input
                    id={`${pid}-num-val-${idx}`}
                    className={ui.input}
                    maxLength={24}
                    value={item.value}
                    placeholder={sample.value}
                    onChange={(e) => updateItem(idx, { value: e.target.value })}
                  />
                </Field>
                <Field label="Small label under it" htmlFor={`${pid}-num-lbl-${idx}`}>
                  <input
                    id={`${pid}-num-lbl-${idx}`}
                    className={ui.input}
                    maxLength={60}
                    value={item.label}
                    placeholder={sample.label}
                    onChange={(e) => updateItem(idx, { label: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          );
        })}
        {items.length < NUMBERS_BAR_MAX && (
          <button type="button" className={ui.button} onClick={addItem}>
            <Plus className="h-4 w-4" />
            Add another number
          </button>
        )}
      </div>

      <div>
        <span className={ui.label}>Preview</span>
        <div className="overflow-hidden rounded-lg border border-[#E5E0DA] bg-white p-5 sm:p-6">
          {filled.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-4 text-center text-[#756D67]">
              <Hash className="mb-2 h-5 w-5" aria-hidden="true" />
              <p className="text-sm">Fill in at least one number or label above to show this bar.</p>
              <p className="mt-1 text-xs">Hidden on your live {w.site} until you add your own numbers.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-6 text-center sm:grid-cols-4">
              {filled.map((item) => (
                <div key={item.id}>
                  <p className="text-2xl font-black tracking-tight text-[#141312]">{item.value || "—"}</p>
                  {item.label && <p className="mt-1 text-xs font-medium text-[#6B625D]">{item.label}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
