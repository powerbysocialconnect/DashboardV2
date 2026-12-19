"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { SearchMore, SearchPrice, SearchStates, SearchThumb } from "@/components/themes/shared/SearchParts";

const BUTTON =
  "inline-flex min-h-[44px] items-center justify-center border border-[var(--pc-text)] px-6 text-[14px] text-[var(--pc-text)] transition-colors hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] disabled:opacity-50";

/**
 * Core search: a full plain page with no boxes. A thin-ruled list of product names with the price at
 * the right. On a computer the product you hover or focus shows its photo in a fixed area at the
 * right; on a phone each row carries a small photo at the left instead.
 */
export default function CoreSearchPanel() {
  const s = useSearchPanel();
  const { t, view, items } = s;
  const [activeId, setActiveId] = useState<string | null>(null);
  const inputId = useId();
  const statusId = useId();
  const titleId = useId();
  if (!s.open) return null;

  const active = items.find((i) => i.id === activeId) ?? items[0];

  return (
    <div ref={s.panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-search-panel="core" className={cn("fixed inset-0 z-[100] flex flex-col bg-[var(--pc-bg)] text-[var(--pc-text)] transition-opacity duration-200 motion-reduce:transition-none", s.entered ? "opacity-100" : "opacity-0")}>
      <div className="mx-auto flex w-full max-w-[1280px] shrink-0 items-center justify-between px-5 pt-4 md:px-10 md:pt-6">
        <h2 id={titleId} className="text-[14px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]">
          {t.search}
        </h2>
        <button type="button" onClick={s.close} className="inline-flex min-h-[44px] items-center px-1 text-[14px] underline underline-offset-4 hover:opacity-60">
          {t.close}
        </button>
      </div>

      <div className="mx-auto grid min-h-0 w-full max-w-[1280px] flex-1 grid-cols-1 gap-10 px-5 pb-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] md:px-10">
        <div className="flex min-h-0 flex-col">
          <form role="search" onSubmit={(e) => e.preventDefault()} className="shrink-0 pt-4 md:pt-8">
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
              className="w-full border-0 border-b border-[var(--pc-text)] bg-transparent pb-3 text-[24px] normal-case tracking-normal text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] focus:outline-none md:text-[36px] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            <p id={statusId} role="status" aria-live="polite" className="mt-3 min-h-[18px] text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]">
              {s.countText}
            </p>
          </form>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2">
            <SearchStates s={s} textClass="text-[15px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" buttonClass={BUTTON} linkClass="text-[15px] underline underline-offset-4" emptyClass="text-[18px]" categoryListClass="gap-0" categoryClass="text-[20px] md:text-[24px]" />
            {view.kind === "results" ? (
              <>
                <ul aria-busy={view.refreshing} className={cn("divide-y divide-[var(--pc-border)] border-t border-[var(--pc-border)] transition-opacity", view.refreshing && "pointer-events-none opacity-40")}>
                  {items.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        onClick={s.close}
                        onMouseEnter={() => setActiveId(item.id)}
                        onFocus={() => setActiveId(item.id)}
                        className="group flex items-center gap-4 py-3"
                      >
                        <SearchThumb src={item.image} className="h-14 w-14 shrink-0 md:hidden" />
                        <span className="min-w-0 flex-1 line-clamp-2 text-[16px] leading-snug group-hover:underline group-focus-visible:underline md:text-[18px]">{item.name}</span>
                        <SearchPrice s={s} item={item} className="shrink-0 text-[15px]" wasClass="text-[13px]" />
                      </Link>
                    </li>
                  ))}
                </ul>
                <SearchMore s={s} buttonClass={BUTTON} noteClass="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" />
              </>
            ) : null}
          </div>
        </div>

        <div aria-hidden="true" className="hidden pt-8 md:block">
          {view.kind === "results" && active ? <SearchThumb src={active.image} className="aspect-[4/5] w-full" /> : null}
        </div>
      </div>
    </div>
  );
}
