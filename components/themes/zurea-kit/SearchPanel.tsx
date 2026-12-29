"use client";

import React, { useLayoutEffect, useState } from "react";
import Link from "next/link";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { csv, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { formatPrice } from "@/lib/currency";
import Icon from "./icons";

export default function ZureaSearchPanel() {
  const { inputRef, panelRef, ...panel } = useSearchPanel();
  const words = useKitSection("search_overlay");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const { view } = panel;
  const [top, setTop] = useState(0);

  useLayoutEffect(() => {
    if (!panel.open) return;
    const place = () => {
      const rect = document.querySelector(".zu-site-header")?.getBoundingClientRect();
      setTop(Math.max(0, Math.round(rect?.bottom ?? 0)));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [panel.open]);

  if (!panel.open) return null;

  const placeholder = str(words.placeholder, "Search products");
  const popular = csv(words.popular);
  const count = panel.items.length;

  return (
    <div className="zu-search-overlay" style={{ top }} data-search-panel="zurea" data-editor-section={isPreview ? "search_overlay" : undefined}>
      <div className="zu-search-backdrop" onClick={panel.close} aria-hidden="true" />
      <section ref={panelRef} className="zu-search-panel" role="dialog" aria-modal="true" aria-label={str(words.title, "Search")}>
        <div className="zu-search-panel-inner">
          <div className="zu-search-row">
            <label className="zu-search-box">
              <Icon name="search" size={18} />
              <input
                ref={inputRef}
                type="search"
                value={panel.query}
                onChange={(e) => panel.setQuery(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                autoComplete="off"
              />
            </label>
            <button type="button" className="zu-icon-btn" onClick={panel.close} aria-label={str(words.closeLabel, "Close search")}>
              <Icon name="close" size={20} />
            </button>
          </div>

          {view.kind === "idle" && (popular.length > 0 || panel.categoryLinks.length > 0) ? (
            <div>
              <div className="zu-search-meta">
                {popular.length > 0 ? str(words.popularHeading, "Popular searches") : str(words.categoriesHeading, "Shop by category")}
              </div>
              <div className="zu-search-results">
                {popular.length > 0
                  ? popular.map((term) => (
                      <button
                        key={term}
                        type="button"
                        className="zu-search-quick-link"
                        onClick={() => {
                          panel.setQuery(term);
                          inputRef.current?.focus();
                        }}
                      >
                        <span>{term}</span>
                      </button>
                    ))
                  : panel.categoryLinks.slice(0, 8).map((c) => (
                      <Link key={c.id} href={c.href} className="zu-search-quick-link" onClick={panel.close}>
                        <span>{c.name}</span>
                      </Link>
                    ))}
              </div>
            </div>
          ) : view.kind === "loading" ? (
            <p className="zu-search-empty" role="status">Searching...</p>
          ) : view.kind === "results" ? (
            <>
              <div className="zu-search-meta" role="status">
                {(count === 1 ? str(words.resultOne, "{count} result") : str(words.resultMany, "{count} results")).replace("{count}", String(count))}
              </div>
              <div className="zu-search-results">
                {panel.items.slice(0, 8).map((item) => (
                  <Link key={item.id} href={item.href} className="zu-search-result" onClick={panel.close}>
                    {item.image ? <img src={item.image} alt="" width={48} height={48} /> : <span className="zu-search-result-ph" />}
                    <span className="zu-search-result-info">
                      <span className="zu-search-result-title">{item.name}</span>
                      <span className="zu-search-result-price">{formatPrice(item.price, panel.currency)}</span>
                    </span>
                  </Link>
                ))}
              </div>
              {count > 0 ? (
                <div className="zu-search-meta">
                  <Link href={getStoreLink(panel.query.trim() ? `/collections/all?q=${encodeURIComponent(panel.query.trim())}` : "/collections/all")} onClick={panel.close} className="zu-announcement-link">
                    {str(words.viewAllLabel, "View all results")}
                  </Link>
                </div>
              ) : null}
            </>
          ) : (
            <p className="zu-search-empty" role="status">
              {str(words.emptyText, 'No products match "{query}".').replace("{query}", panel.query.trim())}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
