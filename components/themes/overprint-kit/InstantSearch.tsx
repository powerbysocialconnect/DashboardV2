"use client";

import React, { useLayoutEffect, useState } from "react";
import Link from "next/link";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { csv, editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { formatPrice } from "@/lib/currency";
import Icon from "./icons";

export default function OverprintSearch() {
  const { inputRef, panelRef, ...panel } = useSearchPanel();
  const words = useKitSection("search_overlay");
  const { isPreview } = useStorefront();
  const { t, view } = panel;
  // The panel hangs from the header, wherever the page is scrolled to.
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    if (!panel.open) return;
    const place = () => setTop(Math.max(0, Math.round(document.querySelector(".op-site-header")?.getBoundingClientRect().bottom ?? 0)));
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [panel.open]);
  if (!panel.open) return null;

  const popular = csv(words.popular);
  const placeholder = str(words.placeholder) || t.searchProducts || "Search products";
  const count = panel.items.length;
  const search = (term: string) => {
    panel.setQuery(term);
    inputRef.current?.focus();
  };

  return (
    <div className="op-search" style={{ top }} data-search-panel="overprint" data-editor-section={isPreview ? "search_overlay" : undefined}>
      <div className="op-search-backdrop" onClick={panel.close} aria-hidden="true" />
      <section ref={panelRef} className="op-search-panel" role="dialog" aria-modal="true" aria-label={str(words.title, "Search")}>
        <div className="op-search-panel__inner">
          <div className="op-search-bar-row">
            <div className="op-search-field-wrap">
              <Icon name="search" className="op-search-field-icon" />
              <input
                ref={inputRef}
                className="op-search-input"
                type="search"
                value={panel.query}
                onChange={(e) => panel.setQuery(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                autoComplete="off"
              />
            </div>
            <button type="button" className="op-icon-btn op-search-close-btn" onClick={panel.close} aria-label={t.close || "Close"}>
              <Icon name="close" />
            </button>
          </div>

          {view.kind === "idle" && (popular.length > 0 || panel.categoryLinks.length > 0) ? (
            <div className="op-search-quick">
              <div className="op-search-kicker" {...editable(isPreview, popular.length > 0 ? "popularHeading" : "categoriesHeading")}>
                {popular.length > 0 ? str(words.popularHeading, "Quick search") : str(words.categoriesHeading, "Shop by category")}
              </div>
              <ul className="op-search-links">
                {popular.length > 0
                  ? popular.map((term) => (
                      <li key={term}>
                        <button type="button" className="op-search-link-row" onClick={() => search(term)}>
                          <span>{term}</span>
                          <Icon name="up-right" />
                        </button>
                      </li>
                    ))
                  : panel.categoryLinks.map((c) => (
                      <li key={c.id}>
                        <Link href={c.href} className="op-search-link-row" onClick={panel.close}>
                          <span>{c.name}</span>
                          <Icon name="up-right" />
                        </Link>
                      </li>
                    ))}
              </ul>
            </div>
          ) : view.kind === "loading" ? (
            <p className="op-search-status" role="status">
              {t.searchLoading || "Searching"}
            </p>
          ) : view.kind === "results" ? (
            <div className="op-search-results">
              <div className="op-search-kicker" role="status">
                {(count === 1 ? str(words.resultOne, "{count} result") : str(words.resultMany, "{count} results")).replace("{count}", String(count))}
              </div>
              <ul className="op-search-result-list">
                {panel.items.slice(0, 6).map((item) => (
                  <li key={item.id} className="op-search-result-row">
                    <Link href={item.href} className="op-search-result-link" onClick={panel.close}>
                      {item.image ? <img src={item.image} alt="" className="op-search-result-thumb" /> : <span className="op-search-result-thumb" />}
                      <span className="op-search-result-meta">
                        <span className="op-search-result-title">{item.name}</span>
                        <span className="op-search-result-price">{formatPrice(item.price, panel.currency)}</span>
                      </span>
                      <Icon name="up-right" className="op-search-result-arrow" />
                    </Link>
                  </li>
                ))}
              </ul>
              {str(words.allLabel, "View all products") ? (
                <div className="op-search-results__foot">
                  <Link href={panel.shopAllHref} className="op-btn-stamp" onClick={panel.close}>
                    <span>{str(words.allLabel, "View all products")}</span>
                  </Link>
                </div>
              ) : null}
            </div>
          ) : view.kind === "empty" ? (
            <p className="op-search-empty" role="status">
              {str(words.emptyText, "No products found for “{query}”.").replace("{query}", panel.trimmed)} {str(words.emptyHint)}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
