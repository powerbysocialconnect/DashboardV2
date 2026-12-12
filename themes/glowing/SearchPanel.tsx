"use client";

import React, { useId } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { SearchMore, SearchPrice, SearchStates, SearchThumb } from "@/components/themes/shared/SearchParts";

const HEADING = { fontFamily: "var(--pc-font-heading)" } as const;
const GOLD_BUTTON =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[999px] bg-[var(--pc-accent)] px-7 text-[13px] font-semibold text-[var(--pc-accent-text)] transition-opacity hover:opacity-85 disabled:opacity-50";

/**
 * Glowing search: a cream drawer from the right on a computer, a sheet rising from the bottom on a
 * phone (the page stays visible above it). Classic serif heading, small portrait photos in stacked
 * rows, and the gold accent button. Colours and fonts come from the --pc tokens only.
 */
export default function GlowingSearchPanel() {
  const s = useSearchPanel();
  const { t, view, items } = s;
  const inputId = useId();
  const statusId = useId();
  const titleId = useId();
  if (!s.open) return null;

  return (
    <div ref={s.panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-search-panel="glowing" className="fixed inset-0 z-[100]">
      <div
        aria-hidden="true"
        onClick={s.close}
        className={cn(
          "absolute inset-0 bg-[color-mix(in_srgb,black_45%,transparent)] transition-opacity duration-300 motion-reduce:transition-none",
          s.entered ? "opacity-100" : "opacity-0"
        )}
      />
      <aside
        className={cn(
          "absolute inset-x-0 bottom-0 flex h-[88dvh] flex-col rounded-t-[var(--pc-radius)] bg-[var(--pc-bg)] transition-transform duration-300 ease-out motion-reduce:transition-none",
          "md:inset-y-0 md:left-auto md:right-0 md:h-full md:w-[480px] md:rounded-none md:border-l md:border-[var(--pc-border)]",
          s.entered ? "translate-y-0 md:translate-x-0" : "translate-y-full md:translate-y-0 md:translate-x-full"
        )}
      >
        <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3 md:px-8 md:pt-6">
          <h2 id={titleId} style={HEADING} className="text-[28px] font-medium leading-none text-[var(--pc-text)] md:text-[32px]">
            {t.search}
          </h2>
          <button type="button" onClick={s.close} aria-label={t.close} className="-mr-2 inline-flex h-11 w-11 items-center justify-center text-[var(--pc-text)] transition-opacity hover:opacity-50">
            <X className="h-5 w-5 stroke-[1.5]" aria-hidden="true" />
          </button>
        </div>

        <form role="search" onSubmit={(e) => e.preventDefault()} className="shrink-0 px-5 pb-3 md:px-8">
          <label htmlFor={inputId} className="sr-only">
            {t.searchProducts}
          </label>
          <div className="flex min-h-[48px] items-center gap-3 rounded-[999px] border border-[var(--pc-border)] bg-[var(--pc-surface)] px-5 focus-within:border-[var(--pc-text)]">
            <Search className="h-[18px] w-[18px] shrink-0 stroke-[1.5] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" aria-hidden="true" />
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
              className="min-h-[44px] w-full bg-transparent text-[16px] normal-case tracking-normal text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] focus:outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
          </div>
          <p id={statusId} role="status" aria-live="polite" className="mt-3 min-h-[18px] text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]">
            {s.countText}
          </p>
        </form>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8">
          <SearchStates s={s} textClass="text-[15px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" buttonClass={GOLD_BUTTON} linkClass="text-[15px] text-[var(--pc-text)]" emptyClass="text-[20px] text-[var(--pc-text)]" emptyStyle={HEADING} categoryListClass="gap-0" categoryClass="text-[22px] text-[var(--pc-text)]" categoryStyle={HEADING} />
          {view.kind === "results" ? (
            <>
              <ul aria-busy={view.refreshing} className={cn("divide-y divide-[var(--pc-border)] border-t border-[var(--pc-border)] transition-opacity", view.refreshing && "pointer-events-none opacity-40")}>
                {items.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} onClick={s.close} className="group flex items-center gap-4 py-4">
                      <SearchThumb src={item.image} className="aspect-[3/4] w-[72px] shrink-0 rounded-[var(--pc-radius)] md:w-[80px]" />
                      <span className="min-w-0 flex-1">
                        <span style={HEADING} className="line-clamp-2 block text-[19px] font-medium leading-snug text-[var(--pc-text)] group-hover:opacity-70">
                          {item.name}
                        </span>
                        <SearchPrice s={s} item={item} className="mt-1 text-[14px] text-[var(--pc-text)]" wasClass="text-[13px]" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <SearchMore s={s} buttonClass={GOLD_BUTTON} noteClass="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" />
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
