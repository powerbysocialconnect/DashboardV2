"use client";

/** Search under the header: a field and a two-column list of matches. Behaviour comes from useSearchPanel. */
import React, { useLayoutEffect, useState } from "react";
import Link from "next/link";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { formatPrice } from "@/lib/currency";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";

const ICONS = "/themes/dewe-skin/header";

export default function DeweSearchPanel() {
  const panel = useSearchPanel();
  const words = useKitSection("search_overlay");
  const h = useKitSection("header");
  const { currency, products } = useStorefront();
  const getStoreLink = useStoreLink();
  const { t, view } = panel;
  // The panel drops from the bottom edge of the header, wherever the page is scrolled to.
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    if (panel.open) setTop(Math.max(0, document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0));
  }, [panel.open]);
  if (!panel.open) return null;
  const hint = str(h.searchPlaceholder) || str(h.searchLabel);
  // Before anything is typed the panel lists the products already on the page, as the design does.
  const rows: any[] | null = view.kind === "results" ? panel.found : view.kind === "idle" ? (products ?? []).slice(0, 8) : null;

  return (
    <div className="search-panel" data-search-panel="dewe-skin" style={{ top, "--search-top": `${top}px` } as React.CSSProperties}>
      <div className="wrap" ref={panel.panelRef} role="dialog" aria-modal="true" aria-label={hint}>
        <div className="search-row">
          <label className="search-box">
            <img src={`${ICONS}/search.svg`} alt="" />
            <input ref={panel.inputRef} type="text" role="searchbox" autoComplete="off" value={panel.query} onChange={(e) => panel.setQuery(e.target.value)} placeholder={hint} aria-label={hint} />
          </label>
          <button type="button" className="icon" onClick={panel.close} aria-label={t.close}>
            <img src={`${ICONS}/close.svg`} alt="" />
          </button>
        </div>
        <div className="search-results" aria-live="polite">
          {view.kind === "loading" ? (
            <p>{t.searchLoading}</p>
          ) : view.kind === "error" ? (
            <p>
              {t.searchFailed} <button type="button" className="ul" onClick={panel.retry}>{t.searchRetry}</button>
            </p>
          ) : view.kind === "empty" ? (
            <p>{str(words.emptyText)}</p>
          ) : rows ? (
            <>
              {rows.map((product: any) => (
                <Link key={product.id} href={getStoreLink(productPath(product))} onClick={panel.close}>
                  <img src={product.card_image || getProductCardImageSrc(product.image_urls ?? product.images)} alt="" />
                  <span>{product.name}</span>
                  <b>{formatPrice(getCardPrice(product).price, currency)}</b>
                </Link>
              ))}
              {view.kind === "results" && view.canLoadMore ? (
                <button type="button" className="ul" onClick={panel.loadMore} disabled={panel.loadingMore}>
                  {panel.loadingMore ? t.searchLoading : panel.moreFailed ? t.searchRetry : t.searchShowMore}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
