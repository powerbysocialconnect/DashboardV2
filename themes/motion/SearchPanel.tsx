"use client";

import React, { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { SearchMore, SearchPrice, SearchStates, SearchThumb } from "@/components/themes/shared/SearchParts";

const BUTTON =
  "inline-flex min-h-[44px] items-center justify-center border border-[var(--pc-text)] px-6 text-[13px] font-semibold uppercase tracking-[0.06em] text-[var(--pc-text)] transition-colors hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] disabled:opacity-50";

/**
 * Motion search: the header row itself turns into the search field (same height as the header), and a
 * compact square-cornered results box hangs under it at the right (full width on a phone, with a tight
 * three-column photo grid). Condensed sans type from the theme tokens.
 */
export default function MotionSearchPanel() {
  const s = useSearchPanel();
  const { t, view, items } = s;
  const inputId = useId();
  const statusId = useId();
  const titleId = useId();
  const [barH, setBarH] = useState<number | null>(null);
  useEffect(() => {
    if (!s.open) return;
    const h = document.querySelector("header")?.getBoundingClientRect();
    setBarH(h && h.bottom > 0 ? Math.round(h.bottom) : null);
  }, [s.open]);
  if (!s.open) return null;
  const bar = barH ? { height: barH } : undefined;
  const below = barH ? { top: barH, maxHeight: `calc(100dvh - ${barH}px)` } : undefined;

  return (
    <div ref={s.panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-search-panel="motion" className="fixed inset-0 z-[100]">
      <div
        aria-hidden="true"
        onClick={s.close}
        className={cn("absolute inset-0 bg-[color-mix(in_srgb,black_45%,transparent)] transition-opacity duration-200 motion-reduce:transition-none", s.entered ? "opacity-100" : "opacity-0")}
      />
      <h2 id={titleId} className="sr-only">
        {t.search}
      </h2>
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        style={bar}
        className="absolute inset-x-0 top-0 flex h-[60px] items-center gap-3 border-b border-[var(--pc-border)] bg-[var(--pc-bg)] px-4 md:h-[75px] md:px-10"
      >
        <Search className="h-5 w-5 shrink-0 stroke-[1.75] text-[var(--pc-text)]" aria-hidden="true" />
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
          style={{ fontFamily: "var(--pc-font-heading)" }}
          className="h-11 min-w-0 flex-1 bg-transparent text-[18px] font-semibold uppercase tracking-[0.02em] text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] focus:outline-none md:text-[22px] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
        />
        <button type="button" onClick={s.close} aria-label={t.close} className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] transition-opacity hover:opacity-60">
          <X className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
        </button>
      </form>

      <div
        style={below}
        className={cn(
          "absolute inset-x-0 top-[60px] flex max-h-[calc(100dvh-60px)] flex-col border-[var(--pc-border)] bg-[var(--pc-bg)] text-[var(--pc-text)] transition-transform duration-200 ease-out motion-reduce:transition-none md:inset-x-auto md:right-0 md:top-[75px] md:max-h-[calc(100dvh-75px)] md:w-[560px] md:border-l md:border-b",
          s.entered ? "translate-y-0" : "-translate-y-2"
        )}
      >
        <p id={statusId} role="status" aria-live="polite" className="shrink-0 px-4 pt-3 text-[12px] font-medium uppercase tracking-[0.08em] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] md:px-6">
          {s.countText}
        </p>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pt-2 md:px-6">
          <SearchStates s={s} textClass="text-[15px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" buttonClass={BUTTON} linkClass="text-[15px] font-semibold underline underline-offset-4" emptyClass="text-[16px] font-semibold uppercase" categoryListClass="gap-0" categoryClass="text-[16px] font-semibold uppercase tracking-[0.04em]" />
          {view.kind === "results" ? (
            <>
              <ul aria-busy={view.refreshing} className={cn("mt-2 grid grid-cols-3 gap-x-3 gap-y-5 transition-opacity", view.refreshing && "pointer-events-none opacity-40")}>
                {items.map((item) => (
                  <li key={item.id} className="min-w-0">
                    <Link href={item.href} onClick={s.close} className="group block">
                      <SearchThumb src={item.image} className="aspect-square w-full" />
                      <span className="mt-2 line-clamp-2 block text-[11px] font-semibold uppercase leading-tight tracking-[0.02em] group-hover:underline group-focus-visible:underline md:text-[12px]">
                        {item.name}
                      </span>
                      <SearchPrice s={s} item={item} className="mt-0.5 flex-wrap gap-x-1.5 text-[11px] md:text-[12px]" wasClass="text-[10px]" />
                    </Link>
                  </li>
                ))}
              </ul>
              <SearchMore s={s} buttonClass={BUTTON} noteClass="text-[12px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" wrapClass="mt-5" />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
