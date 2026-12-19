"use client";

/**
 * Instant search of the streetwear themes: a window sized to its results on a computer, the whole
 * screen on a phone. Finding, states, Esc and focus come from useSearchPanel.
 */
import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Search, X } from "lucide-react";
import "./streetwear-kit.css";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { useKitSection, str, csv } from "@/components/themes/shop-kit/shared";
import { formatPrice } from "@/lib/currency";

export default function InstantSearch() {
  const panel = useSearchPanel();
  const words = useKitSection("search_overlay");
  const { t, view } = panel;
  if (!panel.open) return null;

  const title = str(words.title) || "Search";
  const popular = csv(words.popular);
  const fill = (term: string) => {
    panel.setQuery(term);
    panel.inputRef.current?.focus();
  };

  // The owner's search words; without any, the store's own categories.
  const chips =
    popular.length > 0 ? (
      <div className="sw-popular">
        <h3 className="sw-label pc-heading">{str(words.popularHeading) || "Popular searches"}</h3>
        <ul>
          {popular.map((term) => (
            <li key={term}>
              <button type="button" onClick={() => fill(term)}>
                {term}
              </button>
            </li>
          ))}
        </ul>
      </div>
    ) : panel.categoryLinks.length > 0 ? (
      <div className="sw-popular">
        <h3 className="sw-label pc-heading">{str(words.categoriesHeading) || "Shop by category"}</h3>
        <ul>
          {panel.categoryLinks.map((c) => (
            <li key={c.id}>
              <Link href={c.href} onClick={panel.close}>
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <div className="sw-search" data-search-panel="streetwear">
      <div className="sw-search-shade" onClick={panel.close} aria-hidden="true" />
      <div ref={panel.panelRef} className="sw-search-box pc-body" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sw-search-head">
          <h2 className="pc-heading">{title}</h2>
          <button type="button" className="sw-icon" onClick={panel.close} aria-label={t.close}>
            <X aria-hidden />
          </button>
        </div>

        <div className="sw-field">
          <Search aria-hidden />
          <input
            ref={panel.inputRef}
            type="search"
            value={panel.query}
            onChange={(e) => panel.setQuery(e.target.value)}
            placeholder={t.searchProducts}
            aria-label={t.searchProducts}
            autoComplete="off"
          />
          {panel.query ? (
            <button type="button" className="sw-icon" onClick={() => fill("")} aria-label="Clear search">
              <X aria-hidden />
            </button>
          ) : null}
        </div>

        {view.kind === "idle" ? chips : null}

        {view.kind === "loading" ? (
          <p className="sw-status" role="status">{t.searchLoading}</p>
        ) : view.kind === "error" ? (
          <div className="sw-none" role="alert">
            <p>{t.searchFailed}</p>
            <button type="button" className="sw-outline" onClick={panel.retry}>{t.searchRetry}</button>
          </div>
        ) : view.kind === "empty" ? (
          <>
            <div className="sw-none" role="status">
              <h3 className="pc-heading">No matches for “{panel.trimmed}”</h3>
              <p>{str(words.emptyHint)}</p>
              <button type="button" className="sw-outline" onClick={() => fill("")}>
                <span>Clear search</span>
                <X aria-hidden />
              </button>
            </div>
            {chips}
          </>
        ) : view.kind === "results" ? (
          <>
            {chips}
            <div className="sw-results" data-refreshing={view.refreshing || undefined}>
              <div className="sw-results-head">
                <h3 className="sw-label pc-heading">Products</h3>
                <p role="status">{panel.countText}</p>
              </div>
              <ul>
                {panel.items.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} onClick={panel.close}>
                      <span className="sw-thumb">{item.image ? <img src={item.image} alt="" /> : null}</span>
                      <span className="sw-result-text">
                        <span className="sw-result-name pc-heading">{item.name}</span>
                        <span className="sw-result-price">
                          {formatPrice(item.price, panel.currency)}
                          {item.compareAt ? <s>{formatPrice(item.compareAt, panel.currency)}</s> : null}
                        </span>
                      </span>
                      <ArrowUpRight aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
              {view.canLoadMore ? (
                <button type="button" className="sw-more pc-heading" onClick={panel.loadMore} disabled={panel.loadingMore}>
                  <span>{panel.loadingMore ? t.searchLoading : panel.moreFailed ? t.searchRetry : t.searchShowMore}</span>
                  <ArrowRight aria-hidden />
                </button>
              ) : (
                <Link href={panel.shopAllHref} onClick={panel.close} className="sw-more pc-heading">
                  <span>Shop all products</span>
                  <ArrowRight aria-hidden />
                </Link>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
