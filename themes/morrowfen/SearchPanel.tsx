"use client";

import React, { useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { pickReadable } from "@/lib/storefront/readableOn";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { SearchMore, SearchPrice, SearchStates, SearchThumb } from "@/components/themes/shared/SearchParts";

const HEADING = { fontFamily: "var(--pc-font-heading)" } as const;
const BUTTON =
  "inline-flex min-h-[44px] items-center justify-center border border-[var(--pc-text)] px-7 text-[13px] font-medium uppercase tracking-[0.1em] text-[var(--pc-text)] transition-colors hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] disabled:opacity-50";

/**
 * Morrowfen search: a full-width band at the top in the same colour as the hero (the hero's
 * "panel colour" setting, falling back to the accent), holding a large serif field in the page colour.
 * Below on the page colour the first result is large at the left with the others in a smaller
 * two-column set beside it. On a phone the first result is full width, then small rows.
 */
export default function MorrowfenSearchPanel() {
  const s = useSearchPanel();
  const { sections } = useStorefront();
  const { t, view, items } = s;
  const inputId = useId();
  const statusId = useId();
  const titleId = useId();
  const bandRef = useRef<HTMLDivElement>(null);
  const [readable, setReadable] = useState<string | null>(null);
  const hero = (sections || []).find((x: any) => x?.type === "hero");
  const heroPanel: string | undefined = hero?.panelColor ?? hero?.settings?.panelColor;
  const band: string = heroPanel || "var(--pc-accent)";

  // On the hero's panel colour the page colour is not always readable (a dark preset makes the page
  // colour black on a terracotta band). Pick whichever of the two theme colours has more contrast.
  useLayoutEffect(() => {
    if (!s.open || !heroPanel || !bandRef.current) return;
    const cs = getComputedStyle(bandRef.current);
    const pick = pickReadable(cs.backgroundColor, [cs.getPropertyValue("--pc-bg"), cs.getPropertyValue("--pc-text")]);
    setReadable(pick === null ? null : pick === 0 ? "var(--pc-bg)" : "var(--pc-text)");
  }, [s.open, heroPanel]);

  if (!s.open) return null;

  const onBand = heroPanel ? readable ?? "var(--pc-bg)" : "var(--pc-accent-text)";
  const [first, ...rest] = items;

  return (
    <div ref={s.panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-search-panel="morrowfen" className="fixed inset-0 z-[100] flex flex-col bg-[var(--pc-bg)] text-[var(--pc-text)]">
      <div ref={bandRef} className={cn("shrink-0 transition-transform duration-300 ease-out motion-reduce:transition-none", s.entered ? "translate-y-0" : "-translate-y-6")} style={{ backgroundColor: band, color: onBand }}>
        <div className="mx-auto w-full max-w-[1280px] px-5 pb-8 pt-4 md:px-12 md:pb-12 md:pt-6">
          <div className="flex items-center justify-between">
            <h2 id={titleId} className="text-[12px] font-medium uppercase tracking-[0.16em]">
              {t.search}
            </h2>
            <button type="button" onClick={s.close} aria-label={t.close} className="-mr-2 inline-flex h-11 w-11 items-center justify-center transition-opacity hover:opacity-60">
              <X className="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
            </button>
          </div>
          <form role="search" onSubmit={(e) => e.preventDefault()} className="mt-4 md:mt-8">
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
              className="w-full border-0 border-b border-current bg-transparent pb-3 text-[32px] normal-case leading-tight tracking-normal placeholder:text-current placeholder:opacity-60 focus:outline-none md:text-[56px] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            <p id={statusId} role="status" aria-live="polite" className="mt-3 min-h-[18px] text-[12px] uppercase tracking-[0.12em]">
              {s.countText}
            </p>
          </form>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 md:px-12 md:py-12">
          <SearchStates s={s} textClass="text-[16px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" buttonClass={BUTTON} linkClass="text-[16px] underline underline-offset-4" emptyClass="text-[24px]" emptyStyle={HEADING} categoryListClass="gap-1" categoryClass="text-[28px] md:text-[34px] leading-tight" categoryStyle={HEADING} />
          {view.kind === "results" && first ? (
            <>
              <div aria-busy={view.refreshing} className={cn("grid gap-8 transition-opacity md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-14", view.refreshing && "pointer-events-none opacity-40")}>
                <Link href={first.href} onClick={s.close} className="group block">
                  <SearchThumb src={first.image} className="aspect-[4/5] w-full" />
                  <span style={HEADING} className="mt-4 block text-[24px] leading-snug group-hover:underline group-focus-visible:underline md:text-[30px]">
                    {first.name}
                  </span>
                  <SearchPrice s={s} item={first} className="mt-1 text-[15px]" wasClass="text-[14px]" />
                </Link>
                {rest.length > 0 ? (
                  <ul className="flex flex-col divide-y divide-[var(--pc-border)] border-y border-[var(--pc-border)] md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-8 md:divide-y-0 md:border-0 md:content-start">
                    {rest.map((item) => (
                      <li key={item.id}>
                        <Link href={item.href} onClick={s.close} className="group flex items-center gap-4 py-3 md:block md:py-0">
                          <SearchThumb src={item.image} className="aspect-square w-16 shrink-0 md:aspect-[4/5] md:w-full" />
                          <span className="min-w-0 md:mt-3 md:block">
                            <span style={HEADING} className="line-clamp-2 block text-[16px] leading-snug group-hover:underline group-focus-visible:underline md:text-[18px]">
                              {item.name}
                            </span>
                            <SearchPrice s={s} item={item} className="mt-0.5 text-[14px]" wasClass="text-[13px]" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <SearchMore s={s} buttonClass={BUTTON} noteClass="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
