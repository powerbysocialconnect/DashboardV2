"use client";

import React, { useId } from "react";
import Link from "next/link";
import { Loader2, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/currency";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";

const HEADING = { fontFamily: "var(--pc-font-heading)" } as const;
const PLUM_PILL =
  "min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[var(--pc-accent)] px-7 text-[14px] font-bold text-[var(--pc-accent-text)] transition-opacity hover:opacity-85 disabled:opacity-50";

/**
 * Velune search: a full-screen split like its hero. Left, the solid surface block with the serif
 * heading, input and count; right, large square images that scroll on their own. A word "Close"
 * (this header uses words, not icons) and the dark plum pill for buttons. Words come from the theme's UI strings; colours and fonts from the --pc tokens.
 */
export default function VeluneSearchPanel() {
  const s = useSearchPanel();
  const { t, view, items } = s;
  const inputId = useId();
  const statusId = useId();
  const titleId = useId();
  if (!s.open) return null;

  return (
    <div
      ref={s.panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-search-panel="velune"
      onKeyDown={s.onKeyDown}
      className={cn(
        "fixed inset-0 z-[100] flex h-[100dvh] flex-col bg-[var(--pc-bg)] transition-opacity duration-300 motion-reduce:transition-none md:flex-row",
        s.entered ? "opacity-100" : "opacity-0"
      )}
    >
      {/* Left: the solid surface block, like the split hero */}
      <div className="flex shrink-0 flex-col bg-[var(--pc-surface)] px-4 pb-4 pt-1 md:w-1/2 md:justify-between md:px-12 md:pb-12 md:pt-3">
        <div className="flex items-center justify-between">
          <h2 id={titleId} style={HEADING} className="text-[22px] font-normal normal-case leading-none tracking-normal text-[var(--pc-text)] md:text-[28px]">
            {t.search}
          </h2>
          <button
            type="button"
            onClick={s.close}
            className="-mr-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 text-[15px] text-[var(--pc-text)] transition-opacity hover:opacity-60"
          >
            {t.close}
          </button>
        </div>
        <div className="md:mb-[18vh]">
          <form role="search" onSubmit={(e) => e.preventDefault()} className="border-b border-[var(--pc-text)] py-1">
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
              className="min-h-[48px] w-full bg-transparent text-[26px] font-normal normal-case leading-tight tracking-normal text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_45%,transparent)] focus:outline-none md:text-[44px] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
          </form>
          <p id={statusId} role="status" aria-live="polite" className="mt-3 min-h-[20px] text-[14px] text-[var(--pc-text)]">
            {s.countText}
          </p>
        </div>
      </div>

      {/* Right: the results, scrolling on their own */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 pt-6 md:w-1/2 md:flex-none md:px-12 md:pb-12 md:pt-12">
        <div>
            {view.kind === "idle" ? (
              <Link
                href={s.shopAllHref}
                onClick={s.close}
                className="inline-flex min-h-[44px] items-center text-[15px] text-[var(--pc-text)] underline underline-offset-4 transition-opacity hover:opacity-60"
              >
                {t.shopAll}
              </Link>
            ) : null}

            {view.kind === "loading" ? (
              <p role="status" className="flex items-center gap-3 py-8 text-[15px] text-[var(--pc-muted)]">
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                {t.searchLoading}
              </p>
            ) : null}

            {view.kind === "error" ? (
              <div role="alert" className="py-6">
                <p className="text-[15px] text-[var(--pc-muted)]">{t.searchFailed}</p>
                <button type="button" onClick={s.retry} className={cn(PLUM_PILL, "mt-5")}>
                  {t.searchRetry}
                </button>
              </div>
            ) : null}

            {view.kind === "empty" ? (
              <p style={HEADING} className="py-8 text-[20px] text-[var(--pc-text)]">
                {t.noProductsFoundPrefix} &ldquo;{s.trimmed}&rdquo;
              </p>
            ) : null}

            {view.kind === "results" ? (
              <>
                <ul
                  aria-busy={view.refreshing}
                  className={cn(
                    "grid grid-cols-1 gap-y-8 transition-opacity md:grid-cols-2 md:gap-x-6 md:gap-y-10",
                    view.refreshing && "pointer-events-none opacity-40"
                  )}
                >
                  {items.map((item) => (
                    <li key={item.id} className="min-w-0">
                      <Link href={item.href} onClick={s.close} className="group block">
                        <span className="relative block aspect-square overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)]">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt=""
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-[var(--pc-muted)]" aria-hidden="true">
                              <ShoppingBag className="h-8 w-8 stroke-[1.25]" />
                            </span>
                          )}
                        </span>
                        <span className="mt-3 block border-t border-[var(--pc-border)] pt-3">
                          <span style={HEADING} className="line-clamp-2 block text-[17px] font-normal leading-snug text-[var(--pc-text)] group-hover:underline group-hover:underline-offset-4">
                            {item.name}
                          </span>
                          <span className="mt-1.5 flex items-center gap-2 text-[14px] tabular-nums text-[var(--pc-text)]">
                            <span>{formatPrice(item.price, s.currency)}</span>
                            {item.compareAt !== null ? (
                              <span className="text-[13px] text-[var(--pc-muted)] line-through">{formatPrice(item.compareAt, s.currency)}</span>
                            ) : null}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {view.canLoadMore ? (
                  <div className="mt-10 flex flex-col items-start gap-3">
                    <button type="button" onClick={s.loadMore} disabled={s.loadingMore} className={PLUM_PILL}>
                      {s.loadingMore ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
                      {s.moreFailed ? t.searchRetry : t.searchShowMore}
                    </button>
                    {s.moreFailed ? (
                      <p role="alert" className="text-[13px] text-[var(--pc-muted)]">
                        {t.searchFailed}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}
        </div>
      </div>
    </div>
  );
}
