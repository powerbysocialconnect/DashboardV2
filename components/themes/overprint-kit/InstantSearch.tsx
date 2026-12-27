"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Search, X } from "lucide-react";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { csv, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { formatPrice } from "@/lib/currency";

export default function OverprintSearch() {
  const panel = useSearchPanel();
  const words = useKitSection("search_overlay");
  const { t, view } = panel;
  if (!panel.open) return null;

  const popular = csv(words.popular || "Graphic tees, Hoodies, Caps");
  const fill = (term: string) => {
    panel.setQuery(term);
    panel.inputRef.current?.focus();
  };

  return (
    <div className="op-search-overlay" data-search-panel="overprint">
      <div className="op-search-backdrop" onClick={panel.close} aria-hidden="true" />
      <section ref={panel.panelRef} className="op-search-panel" role="dialog" aria-modal="true" aria-label={str(words.title, "Search")}>
        <div className="op-search-inner">
          <div className="op-search-row">
            <div className="op-search-field">
              <Search size={19} strokeWidth={1.7} aria-hidden="true" />
              <input
                ref={panel.inputRef}
                type="search"
                value={panel.query}
                onChange={(e) => panel.setQuery(e.target.value)}
                placeholder={t.searchProducts || "Search products"}
                aria-label={t.searchProducts || "Search products"}
                autoComplete="off"
              />
            </div>
            <button type="button" className="op-icon-btn" onClick={panel.close} aria-label={t.close || "Close search"}>
              <X size={22} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>

          {view.kind === "idle" ? (
            <div className="op-search-quick">
              {popular.length > 0 ? (
                <>
                  <div className="op-search-kicker">{str(words.popularHeading, "Quick search")}</div>
                  <ul className="op-search-links">
                    {popular.map((term) => (
                      <li key={term}>
                        <button type="button" className="op-search-link-row" onClick={() => fill(term)}>
                          <span>{term}</span>
                          <ArrowUpRight size={18} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : panel.categoryLinks.length > 0 ? (
                <>
                  <div className="op-search-kicker">{str(words.categoriesHeading, "Shop by category")}</div>
                  <ul className="op-search-links">
                    {panel.categoryLinks.map((c) => (
                      <li key={c.id}>
                        <Link href={c.href} className="op-search-link-row" onClick={panel.close}>
                          <span>{c.name}</span>
                          <ArrowUpRight size={18} aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          ) : null}

          {view.kind === "loading" ? (
            <p className="op-search-status" role="status">{t.searchLoading || "Searching..."}</p>
          ) : view.kind === "results" ? (
            <div className="op-search-results">
              <div className="op-search-kicker">
                {panel.items.length} {panel.items.length === 1 ? "result" : "results"}
              </div>
              <ul className="op-search-result-list">
                {panel.items.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="op-search-result-link" onClick={panel.close}>
                      {item.image ? <img src={item.image} alt={item.name} className="op-search-thumb" /> : null}
                      <div className="op-search-meta">
                        <div className="op-search-title">{item.name}</div>
                        <div className="op-search-price">{formatPrice(item.price, panel.currency)}</div>
                      </div>
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="op-search-foot">
                <Link href={panel.shopAllHref} className="op-btn" onClick={panel.close}>
                  View all results
                </Link>
              </div>
            </div>
          ) : view.kind === "empty" ? (
            <p className="op-search-empty" role="status">
              No products found for “{panel.trimmed}”. {str(words.emptyHint)}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
