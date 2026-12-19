"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { Plus, Star, Trash2 } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import {
  REVIEWS_MAX_ITEMS,
  REVIEW_HEADING_MAX,
  REVIEW_NAME_MAX,
  REVIEW_QUOTE_MAX,
  REVIEW_STARS,
  cleanReviewItems,
  type ReviewItem,
} from "@/lib/pages/reviewsPart";
import { Field, PICKED, type PartEditorProps } from "./shared";

export function ReviewsEditor({ part, onChange }: PartEditorProps) {
  const w = useSiteWords();
  const pid = part.id;
  const items = cleanReviewItems(part.review_items);
  const setItems = (next: ReviewItem[]) => onChange({ ...part, review_items: next });
  const setItem = (i: number, patch: Partial<ReviewItem>) => setItems(items.map((it, n) => (n === i ? { ...it, ...patch } : it)));

  return (
    <div className="space-y-5">
      <p className="rounded-lg bg-[#F5F3F1] p-3 text-sm text-[#3d3733]">
        Only add words your customers really said, with their permission. This part stays hidden on your {w.site} until you add a quote.
      </p>
      <Field label="Heading (optional)" htmlFor={`${pid}-rh`}>
        <input id={`${pid}-rh`} className={ui.input} value={part.review_heading || ""} maxLength={REVIEW_HEADING_MAX} placeholder="What customers say" onChange={(e) => onChange({ ...part, review_heading: e.target.value })} />
      </Field>
      <ul className="list-none space-y-4 p-0">
        {items.map((it, i) => (
          <li key={i} className="space-y-4 rounded-lg border border-[#E5E0DA] p-4">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold">Quote {i + 1}</h4>
              <button type="button" aria-label={`Remove quote ${i + 1}`} onClick={() => setItems(items.filter((_, n) => n !== i))} className="flex h-10 w-10 items-center justify-center rounded-md text-[#A32929] hover:bg-[#FBEAEA]">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <Field label="What they said" htmlFor={`${pid}-q${i}`} hint={`Up to ${REVIEW_QUOTE_MAX} characters.`}>
              <textarea id={`${pid}-q${i}`} className={`${ui.input} min-h-24`} value={it.quote} maxLength={REVIEW_QUOTE_MAX} onChange={(e) => setItem(i, { quote: e.target.value })} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Their name" htmlFor={`${pid}-n${i}`}>
                <input id={`${pid}-n${i}`} className={ui.input} value={it.name} maxLength={REVIEW_NAME_MAX} onChange={(e) => setItem(i, { name: e.target.value })} />
              </Field>
              <Field label="Who they are (optional)" htmlFor={`${pid}-r${i}`} hint="For example: Customer since 2024.">
                <input id={`${pid}-r${i}`} className={ui.input} value={it.role} maxLength={REVIEW_NAME_MAX} onChange={(e) => setItem(i, { role: e.target.value })} />
              </Field>
            </div>
            <fieldset>
              <legend className={ui.label}>Stars (optional)</legend>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={it.stars === 0} onClick={() => setItem(i, { stars: 0 })} className={`${ui.button} min-h-10 ${it.stars === 0 ? PICKED : ""}`}>
                  No stars
                </button>
                {REVIEW_STARS.map((n) => (
                  <button key={n} type="button" aria-pressed={it.stars === n} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} onClick={() => setItem(i, { stars: n })} className={`${ui.button} min-h-10 ${it.stars === n ? PICKED : ""}`}>
                    {n}
                    <Star className="h-4 w-4" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>
      <button type="button" className={ui.button} disabled={items.length >= REVIEWS_MAX_ITEMS} onClick={() => setItems([...items, { quote: "", name: "", role: "", stars: 0 }])}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add a quote
      </button>
      {items.length >= REVIEWS_MAX_ITEMS && <p className={ui.muted}>That is the most you can add ({REVIEWS_MAX_ITEMS}).</p>}
    </div>
  );
}
