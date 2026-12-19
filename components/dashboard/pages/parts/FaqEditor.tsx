"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Minus, Plus, Trash2 } from "lucide-react";
import { FAQ_MAX_ANSWER, FAQ_MAX_QUESTION, FAQ_MAX_ROWS, newFaqRow, type FaqRow } from "@/lib/pages/parts/faq";
import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { ui } from "@/components/dashboard/dashboard-shell";
import type { PartEditorProps, Part } from "./shared";

/** Editor for the FAQ part. Rows open and close; the first row starts open and the rest start closed. */
export function FaqEditor({ part, onChange }: PartEditorProps) {
  const w = useSiteWords();
  const rows: FaqRow[] = Array.isArray(part.items) ? (part.items as FaqRow[]) : [];
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(rows[0] ? [rows[0].id] : []));

  function setRows(next: FaqRow[]) {
    onChange({ ...part, items: next } as Part);
  }

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function add() {
    if (rows.length >= FAQ_MAX_ROWS) return;
    const row = newFaqRow();
    setRows([...rows, row]);
    setOpenIds((prev) => new Set(prev).add(row.id));
  }

  function update(index: number, patch: Partial<FaqRow>) {
    setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function move(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[index], next[j]] = [next[j], next[index]];
    setRows(next);
  }

  function remove(index: number) {
    setRows(rows.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-4">
      {rows.length === 0 && <p className={ui.muted}>No questions yet. Add the first one below.</p>}
      {rows.map((row, index) => {
        const open = openIds.has(row.id);
        const panelId = `${part.id}-faq-${row.id}`;
        const title = row.question.trim() || "Question without words yet";
        return (
          <div key={row.id} className={`${ui.panel} overflow-hidden`}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => toggle(row.id)}
              className="flex min-h-12 w-full min-w-0 items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span className="truncate text-sm font-semibold">
                {index + 1}. {title}
              </span>
              {open ? <Minus className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />}
            </button>
            {open && (
              <div id={panelId} className="space-y-4 border-t border-[#E5E0DA] p-4 sm:p-5">
                <div>
                  <label htmlFor={`${panelId}-q`} className={ui.label}>
                    Question
                  </label>
                  <input
                    id={`${panelId}-q`}
                    className={ui.input}
                    value={row.question}
                    maxLength={FAQ_MAX_QUESTION}
                    placeholder={`For example: ${index === 0 ? w.faqExamples[0] : w.faqExamples[1]}`}
                    onChange={(e) => update(index, { question: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor={`${panelId}-a`} className={ui.label}>
                    Answer
                  </label>
                  <textarea
                    id={`${panelId}-a`}
                    rows={4}
                    className={`${ui.input} min-h-28`}
                    value={row.answer}
                    maxLength={FAQ_MAX_ANSWER}
                    onChange={(e) => update(index, { answer: e.target.value })}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-label={`Move question ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} className={ui.button}>
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    Move up
                  </button>
                  <button
                    type="button"
                    aria-label={`Move question ${index + 1} down`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                    className={ui.button}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    Move down
                  </button>
                  <button type="button" aria-label={`Remove question ${index + 1}`} onClick={() => remove(index)} className={`${ui.button} text-[#A32929]`}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={ui.button} onClick={add} disabled={rows.length >= FAQ_MAX_ROWS}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add a question
        </button>
        <p className={`text-sm ${ui.muted}`}>Up to {FAQ_MAX_ROWS} questions. Visitors see a question only when it has words and an answer.</p>
      </div>
    </div>
  );
}
