"use client";

import React from "react";
import Link from "next/link";
import { Loader2, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPrice as formatMoney } from "@/lib/currency";
import type { useSearchPanel } from "./useSearchPanel";

type PanelState = ReturnType<typeof useSearchPanel>;

/**
 * Small pieces every theme search panel repeats: the product picture (or the bag placeholder), the
 * messages for every state except the results, and the "show more" button. They carry no layout:
 * each theme passes its own classes, and builds the results markup itself.
 */
export function SearchThumb({ src, className, iconClass }: { src: string; className?: string; iconClass?: string }) {
  return (
    <span className={cn("relative block overflow-hidden bg-[var(--pc-surface)]", className)}>
      {src ? (
        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]" aria-hidden="true">
          <ShoppingBag className={cn("h-7 w-7 stroke-[1.25]", iconClass)} />
        </span>
      )}
    </span>
  );
}

export function SearchStates({
  s,
  textClass,
  buttonClass,
  linkClass,
  emptyClass,
  emptyStyle,
  categoryListClass,
  categoryClass,
  categoryStyle,
  wrapClass,
}: {
  s: PanelState;
  textClass?: string;
  buttonClass: string;
  linkClass?: string;
  emptyClass?: string;
  emptyStyle?: React.CSSProperties;
  /** Wrapper and link look for the category list in the opening view (each theme draws its own). */
  categoryListClass?: string;
  categoryClass?: string;
  categoryStyle?: React.CSSProperties;
  /** Alignment of the opening and no-results blocks (for example centred). */
  wrapClass?: string;
}) {
  const { view, t } = s;
  if (view.kind === "idle") {
    return (
      <div className={wrapClass}>
        {s.categoryLinks.length > 0 ? (
          <ul className={cn("mb-4 flex flex-col", categoryListClass)}>
            {s.categoryLinks.map((c) => (
              <li key={c.id}>
                <Link href={c.href} onClick={s.close} style={categoryStyle} className={cn("inline-flex min-h-[44px] items-center transition-opacity hover:opacity-60", categoryClass ?? linkClass)}>
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <Link href={s.shopAllHref} onClick={s.close} className={cn("inline-flex min-h-[44px] items-center underline underline-offset-4 transition-opacity hover:opacity-60", linkClass)}>
        {t.shopAll}
      </Link>
      </div>
    );
  }
  if (view.kind === "loading") {
    return (
      <p role="status" className={cn("flex items-center gap-3 py-6", textClass)}>
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        {t.searchLoading}
      </p>
    );
  }
  if (view.kind === "error") {
    return (
      <div role="alert" className="py-4">
        <p className={textClass}>{t.searchFailed}</p>
        <button type="button" onClick={s.retry} className={cn(buttonClass, "mt-4")}>
          {t.searchRetry}
        </button>
      </div>
    );
  }
  if (view.kind === "empty") {
    return (
      <div className={cn("py-6", wrapClass)}>
        <p style={emptyStyle} className={cn("mb-3", emptyClass ?? textClass)}>
          {t.noProductsFoundPrefix} &ldquo;{s.trimmed}&rdquo;
        </p>
        <Link href={s.shopAllHref} onClick={s.close} className={cn("inline-flex min-h-[44px] items-center underline underline-offset-4 transition-opacity hover:opacity-60", linkClass)}>
        {t.shopAll}
      </Link>
      </div>
    );
  }
  return null;
}

export function SearchMore({ s, buttonClass, noteClass, wrapClass }: { s: PanelState; buttonClass: string; noteClass?: string; wrapClass?: string }) {
  if (s.view.kind !== "results" || !s.view.canLoadMore) return null;
  return (
    <div className={cn("mt-8 flex flex-col items-start gap-3", wrapClass)}>
      <button type="button" onClick={s.loadMore} disabled={s.loadingMore} className={buttonClass}>
        {s.loadingMore ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
        {s.moreFailed ? s.t.searchRetry : s.t.searchShowMore}
      </button>
      {s.moreFailed ? (
        <p role="alert" className={noteClass}>
          {s.t.searchFailed}
        </p>
      ) : null}
    </div>
  );
}

/** Price with the struck compare-at beside it, in the colours the theme passes. */
export function SearchPrice({ s, item, className, wasClass }: { s: PanelState; item: PanelState["items"][number]; className?: string; wasClass?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-2 whitespace-nowrap tabular-nums", className)}>
      <span>{formatMoney(item.price, s.currency)}</span>
      {item.compareAt !== null ? <span className={cn("line-through text-[color-mix(in_srgb,var(--pc-text)_72%,var(--pc-bg))]", wasClass)}>{formatMoney(item.compareAt, s.currency)}</span> : null}
    </span>
  );
}
