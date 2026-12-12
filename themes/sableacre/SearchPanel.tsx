"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { SearchMore, SearchPrice, SearchStates, SearchThumb } from "@/components/themes/shared/SearchParts";

const HEADING = { fontFamily: "var(--pc-font-heading)" } as const;
const BUTTON =
  "inline-flex min-h-[44px] items-center justify-center border border-[var(--pc-text)] px-7 text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--pc-text)] transition-colors hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] disabled:opacity-50";
const ARROW =
  "inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--pc-text)] text-[var(--pc-text)] transition-colors hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] disabled:pointer-events-none disabled:opacity-30";

/**
 * Sable Acre search: a sand-coloured block drops from the top with a centred serif field. The results
 * are one sideways row of tall photos with round arrow buttons. Each photo is a link, so the keyboard
 * reaches all of them, and the row scrolls inside its own box so the page never scrolls sideways.
 */
export default function SableAcreSearchPanel() {
  const s = useSearchPanel();
  const { t, view, items } = s;
  const inputId = useId();
  const statusId = useId();
  const titleId = useId();
  const rowRef = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const measure = () => {
    const el = rowRef.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
  }, [items.length, view.kind, s.open]);

  if (!s.open) return null;

  const step = (dir: 1 | -1) => {
    const el = rowRef.current;
    if (!el) return;
    const card = el.querySelector("li");
    const w = card ? (card as HTMLElement).offsetWidth + 20 : el.clientWidth * 0.8;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * w, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div ref={s.panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-search-panel="sableacre" className="fixed inset-0 z-[100] flex flex-col">
      <div
        className={cn("shrink-0 bg-[var(--pc-surface)] text-[var(--pc-text)] transition-transform duration-300 ease-out motion-reduce:transition-none", s.entered ? "translate-y-0" : "-translate-y-4")}
      >
        <div className="mx-auto flex w-full max-w-[1280px] flex-col items-center px-5 pb-8 pt-4 md:px-12 md:pb-12 md:pt-6">
          <div className="flex w-full items-center justify-between">
            <h2 id={titleId} className="text-[12px] font-medium uppercase tracking-[0.18em]">
              {t.search}
            </h2>
            <button type="button" onClick={s.close} aria-label={t.close} className="-mr-2 inline-flex h-11 w-11 items-center justify-center transition-opacity hover:opacity-60">
              <X className="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
            </button>
          </div>
          <form role="search" onSubmit={(e) => e.preventDefault()} className="mt-3 w-full max-w-[760px] text-center md:mt-6">
            <label htmlFor={inputId} className="sr-only">
              {t.searchProducts}
            </label>
            <input
              ref={s.inputRef}
              id={inputId}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              placeholder={t.searchPlaceholder}
              aria-describedby={statusId}
              value={s.query}
              onChange={(e) => s.setQuery(e.target.value)}
              style={HEADING}
              className="w-full border-0 border-b border-[var(--pc-text)] bg-transparent pb-3 text-center text-[28px] normal-case tracking-normal text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] focus:outline-none md:text-[48px] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            <p id={statusId} role="status" aria-live="polite" className="mt-3 min-h-[18px] text-[12px] uppercase tracking-[0.14em] text-[var(--pc-text)]">
              {s.countText}
            </p>
          </form>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--pc-bg)] text-[var(--pc-text)]">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 md:px-12 md:py-10">
          <SearchStates s={s} textClass="text-[16px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" buttonClass={BUTTON} linkClass="text-[16px] underline underline-offset-4" emptyClass="text-[24px]" emptyStyle={HEADING} categoryListClass="gap-1" categoryClass="text-[26px] md:text-[32px] leading-tight" categoryStyle={HEADING} />
          {view.kind === "results" ? (
            <>
              <div className="mb-4 hidden items-center justify-end gap-3 md:flex">
                <button type="button" onClick={() => step(-1)} disabled={edge.start} aria-label={t.previous} className={ARROW}>
                  <ArrowLeft className="h-5 w-5 stroke-[1.5]" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => step(1)} disabled={edge.end} aria-label={t.next} className={ARROW}>
                  <ArrowRight className="h-5 w-5 stroke-[1.5]" aria-hidden="true" />
                </button>
              </div>
              <ul
                ref={rowRef}
                onScroll={measure}
                aria-busy={view.refreshing}
                className={cn("-mx-5 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 transition-opacity [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden", view.refreshing && "pointer-events-none opacity-40")}
              >
                {items.map((item) => (
                  <li key={item.id} className="w-[68vw] shrink-0 snap-start scroll-ml-5 md:w-[260px]">
                    <Link href={item.href} onClick={s.close} className="group block">
                      <SearchThumb src={item.image} className="aspect-[3/4] w-full" />
                      <span style={HEADING} className="mt-3 line-clamp-2 block text-[18px] leading-snug group-hover:underline group-focus-visible:underline">
                        {item.name}
                      </span>
                      <SearchPrice s={s} item={item} className="mt-1 text-[14px]" wasClass="text-[13px]" />
                    </Link>
                  </li>
                ))}
              </ul>
              <SearchMore s={s} buttonClass={BUTTON} noteClass="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
