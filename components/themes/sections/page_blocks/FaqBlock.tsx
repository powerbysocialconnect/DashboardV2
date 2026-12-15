"use client";

import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PageSection } from "@/types/database";
import { publicFaqRows } from "@/lib/pages/parts/faq";

/** Store view of the owner FAQ part. The first question starts open; the rest start closed. */
export function FaqBlock({ section }: { section: PageSection & Record<string, any> }) {
  const rows = publicFaqRows(section.items);
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(rows[0] ? [rows[0].id] : []));

  if (rows.length === 0) return null;

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="mx-auto max-w-3xl px-5 py-8 md:py-12">
      <div className="divide-y divide-[var(--pc-border)] border-y border-[var(--pc-border)]">
        {rows.map((row) => {
          const open = openIds.has(row.id);
          const panelId = `faq-panel-${row.id}`;
          return (
            <div key={row.id}>
              <h3 className="m-0 text-base font-normal">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => toggle(row.id)}
                  className="flex min-h-12 w-full items-center justify-between gap-4 py-4 text-left text-[var(--pc-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className="text-base font-semibold leading-snug">{row.question}</span>
                  {open ? (
                    <Minus className="h-5 w-5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
                  )}
                </button>
              </h3>
              <div id={panelId} hidden={!open} className="pb-5">
                <p className="whitespace-pre-line text-[15px] leading-7 text-[var(--pc-muted)]">{row.answer}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
