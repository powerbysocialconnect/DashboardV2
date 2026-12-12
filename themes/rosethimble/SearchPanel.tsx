"use client";

import React, { useId } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { SearchMore, SearchPrice, SearchStates, SearchThumb } from "@/components/themes/shared/SearchParts";

const HEADING = { fontFamily: "var(--pc-font-heading)", fontStyle: "italic" } as const;
const PILL =
  "inline-flex min-h-[44px] items-center justify-center rounded-full border border-[var(--pc-text)] px-7 text-[13px] font-medium text-[var(--pc-text)] transition-colors hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] disabled:opacity-50";

/**
 * Rosethimble search: a centred floating card with the same large rounded shape as the hero card,
 * an italic serif field, and round product photos with centred names, three to a row (two on a phone).
 */
export default function RosethimbleSearchPanel() {
  const s = useSearchPanel();
  const { t, view, items } = s;
  const inputId = useId();
  const statusId = useId();
  const titleId = useId();
  if (!s.open) return null;


  return (
    <div ref={s.panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-search-panel="rosethimble" className="fixed inset-0 z-[100] flex items-start justify-center overflow-hidden px-3 pb-3 pt-3 md:px-8 md:pb-8 md:pt-10">
      <div
        aria-hidden="true"
        onClick={s.close}
        className={cn("absolute inset-0 bg-[color-mix(in_srgb,black_45%,transparent)] transition-opacity duration-300 motion-reduce:transition-none", s.entered ? "opacity-100" : "opacity-0")}
      />
      <div
        className={cn(
          "relative flex max-h-full w-full max-w-[880px] flex-col rounded-[36px] text-[var(--pc-text)] transition-all duration-300 ease-out motion-reduce:transition-none",
          s.entered ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        )}
        style={{ backgroundColor: "var(--pc-bg)" }}
      >
        <button type="button" onClick={s.close} aria-label={t.close} className="absolute right-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-[var(--pc-surface)] md:right-5 md:top-5">
          <X className="h-5 w-5 stroke-[1.5]" aria-hidden="true" />
        </button>

        <div className="shrink-0 px-6 pb-3 pt-8 text-center md:px-14 md:pt-12">
          <h2 id={titleId} style={HEADING} className="text-[15px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]">
            {t.search}
          </h2>
          <form role="search" onSubmit={(e) => e.preventDefault()} className="mt-2">
            <label htmlFor={inputId} className="sr-only">
              {t.searchProducts}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-1 top-1/2 hidden h-6 w-6 -translate-y-1/2 stroke-[1.25] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] md:block" aria-hidden="true" />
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
                className="w-full border-0 border-b border-[var(--pc-border)] bg-transparent pb-3 text-center text-[28px] normal-case tracking-normal text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] focus:border-[var(--pc-text)] focus:outline-none md:text-[40px] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
              />
            </div>
            <p id={statusId} role="status" aria-live="polite" className="mt-3 min-h-[18px] text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]">
              {s.countText}
            </p>
          </form>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-8 md:px-14 md:pb-12">
          <SearchStates s={s} textClass="text-[15px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" buttonClass={PILL} linkClass="text-[15px] underline underline-offset-4" emptyClass="text-[22px]" emptyStyle={HEADING} wrapClass="text-center" categoryListClass="items-center" categoryClass="text-[24px] md:text-[28px]" categoryStyle={HEADING} />
          {view.kind === "results" ? (
            <>
              <ul aria-busy={view.refreshing} className={cn("mt-4 grid grid-cols-2 gap-x-4 gap-y-8 transition-opacity md:grid-cols-3 md:gap-x-8", view.refreshing && "pointer-events-none opacity-40")}>
                {items.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} onClick={s.close} className="group block text-center">
                      <SearchThumb src={item.image} className="mx-auto aspect-square w-full rounded-full" />
                      <span style={HEADING} className="mt-3 line-clamp-2 block text-[16px] leading-snug group-hover:underline group-focus-visible:underline md:text-[18px]">
                        {item.name}
                      </span>
                      <SearchPrice s={s} item={item} className="mt-1 text-[14px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" wasClass="text-[13px]" />
                    </Link>
                  </li>
                ))}
              </ul>
              <SearchMore s={s} buttonClass={PILL} noteClass="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
