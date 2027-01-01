"use client";

/** Search over the header: a field and matches in two columns. Behaviour comes from useSearchPanel. */
import React from "react";
import Link from "next/link";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { CloseIcon, SearchIcon } from "./icons";

export default function CrownSearchPanel() {
  const panel = useSearchPanel();
  const words = useKitSection("search_overlay");
  const { currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const { t, view } = panel;
  if (!panel.open) return null;
  const hint = str(words.placeholder);

  return (
    <div className="cs-search" data-search-panel="crown-and-satin">
      <div className="cs-search-sheet" ref={panel.panelRef} role="dialog" aria-modal="true" aria-label={hint}>
        <div className="cs-search-row">
          <label>
            <input ref={panel.inputRef} type="text" role="searchbox" autoComplete="off" value={panel.query} onChange={(e) => panel.setQuery(e.target.value)} placeholder={hint} aria-label={hint} />
            <SearchIcon />
          </label>
          <button type="button" className="cs-icon" onClick={panel.close} aria-label={str(words.clearLabel)}>
            <CloseIcon />
          </button>
        </div>
        <div className="cs-search-results" aria-live="polite">
          {view.kind === "loading" ? (
            <p>{t.searchLoading}</p>
          ) : view.kind === "error" ? (
            <p>
              {t.searchFailed} <button type="button" className="cs-link" onClick={panel.retry}>{t.searchRetry}</button>
            </p>
          ) : view.kind === "empty" ? (
            <p>{str(words.emptyText)}</p>
          ) : view.kind === "results" ? (
            <>
              {panel.found.map((product: any) => (
                <Link key={product.id} href={getStoreLink(productPath(product))} onClick={panel.close}>
                  <img src={product.card_image || getProductCardImageSrc(product.image_urls ?? product.images)} alt="" />
                  <span>
                    {product.name}
                    <em>{formatPrice(getCardPrice(product).price, currency)}</em>
                  </span>
                </Link>
              ))}
              {view.canLoadMore ? (
                <button type="button" className="cs-link" onClick={panel.loadMore} disabled={panel.loadingMore}>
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
