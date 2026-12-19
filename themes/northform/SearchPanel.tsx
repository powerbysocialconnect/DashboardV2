"use client";

import React, { useId } from "react";
import Link from "next/link";
import { SearchStates } from "@/components/themes/shared/SearchParts";
import { Loader2, Search, ShoppingBag, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/currency";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";

const PILL =
  "min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--pc-text)_55%,var(--pc-bg))] bg-[var(--pc-bg)] px-6 text-[11px] uppercase tracking-[0.12em] text-[var(--pc-text)] transition-colors hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] disabled:opacity-50";

/**
 * Northform search: a solid page-colour panel that drops from the top over a softly dimmed page.
 * Serif input, the theme's own product cards in four columns, pill buttons. Words come from the
 * theme's UI strings; colours and fonts from the --pc tokens only.
 */
export default function NorthformSearchPanel() {
  const s = useSearchPanel();
  const { t, view, items } = s;
  const inputId = useId();
  const statusId = useId();
  if (!s.open) return null;

  return (
    <div
      ref={s.panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={t.searchProducts}
      data-search-panel="northform"
      className="fixed inset-0 z-[100]"
    >
      <div
        aria-hidden="true"
        onClick={s.close}
        className={cn(
          "absolute inset-0 bg-[color-mix(in_srgb,black_45%,transparent)] transition-opacity duration-300 motion-reduce:transition-none",
          s.entered ? "opacity-100" : "opacity-0"
        )}
      />

      <div
        className={cn(
          "relative flex h-[100dvh] flex-col bg-[var(--pc-bg)] transition-transform duration-300 ease-out motion-reduce:transition-none md:h-auto md:max-h-[86vh] md:border-b md:border-[var(--pc-border)]",
          s.entered ? "translate-y-0" : "-translate-y-3 md:-translate-y-6"
        )}
      >
        <div className="mx-auto flex w-full max-w-[1440px] min-h-0 flex-1 flex-col px-4 md:px-10">
          <form
            role="search"
            onSubmit={(e) => e.preventDefault()}
            className="flex shrink-0 items-center gap-3 border-b border-[color-mix(in_srgb,var(--pc-text)_28%,transparent)] py-3 md:py-5"
          >
            <Search className="h-[18px] w-[18px] shrink-0 stroke-[1.5] text-[var(--pc-text)]" aria-hidden="true" />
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
              className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[28px] font-normal normal-case leading-tight tracking-normal text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] focus:outline-none md:text-[40px] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            <button
              type="button"
              onClick={s.close}
              aria-label={t.close}
              className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] transition-opacity hover:opacity-60"
            >
              <X className="h-5 w-5 stroke-[1.5]" aria-hidden="true" />
            </button>
          </form>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10 pt-5 md:pb-12 md:pt-6">
            <p
              id={statusId}
              role="status"
              aria-live="polite"
              className="mb-5 min-h-[16px] text-[11px] uppercase tracking-[0.12em] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]"
            >
              {s.countText}
            </p>

            <SearchStates s={s} textClass="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" buttonClass={PILL} linkClass="text-[11px] uppercase tracking-[0.12em] text-[var(--pc-text)]" emptyClass="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" categoryListClass="gap-0" categoryClass="text-[13px] uppercase tracking-[0.14em] text-[var(--pc-text)]" />

            {view.kind === "results" ? (
              <>
                <ul
                  aria-busy={view.refreshing}
                  className={cn(
                    "grid grid-cols-2 gap-x-3 gap-y-7 transition-opacity md:grid-cols-4 md:gap-x-4",
                    view.refreshing && "pointer-events-none opacity-40"
                  )}
                >
                  {items.map((item) => (
                    <li key={item.id} className="min-w-0">
                      <Link href={item.href} onClick={s.close} className="group block">
                        <span className="relative block aspect-[4/4.8] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)]">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt=""
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035] motion-reduce:transition-none"
                            />
                          ) : (
                            <span
                              className="flex h-full w-full items-center justify-center bg-[color-mix(in_srgb,var(--pc-text)_5%,var(--pc-surface))] text-[color-mix(in_srgb,var(--pc-text)_28%,transparent)]"
                              aria-hidden="true"
                            >
                              <ShoppingBag className="h-8 w-8 stroke-[1.25]" />
                            </span>
                          )}
                        </span>
                        <span className="flex items-start justify-between gap-2 pt-3 text-[11px] leading-snug text-[var(--pc-text)]">
                          <span className="line-clamp-2 min-w-0 group-hover:opacity-70">{item.name}</span>
                          <span className="flex flex-col items-end whitespace-nowrap tabular-nums">
                            <span className="font-semibold">{formatPrice(item.price, s.currency)}</span>
                            {item.compareAt !== null ? (
                              <span className="text-[10px] font-normal text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))] line-through">{formatPrice(item.compareAt, s.currency)}</span>
                            ) : null}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {view.canLoadMore ? (
                  <div className="mt-9 flex flex-col items-center gap-3">
                    <button type="button" onClick={s.loadMore} disabled={s.loadingMore} className={PILL}>
                      {s.loadingMore ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
                      {s.moreFailed ? t.searchRetry : t.searchShowMore}
                    </button>
                    {s.moreFailed ? (
                      <p role="alert" className="text-[12px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]">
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
    </div>
  );
}
