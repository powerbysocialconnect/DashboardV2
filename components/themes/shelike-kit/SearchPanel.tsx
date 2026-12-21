"use client";

/**
 * She Like search: a full-width sheet under the announcement bar with the framed search bar,
 * the matching products as the same cards as the shop, and the demo's empty state.
 * Finding, states, Esc and focus come from useSearchPanel.
 */
import React from "react";
import Link from "next/link";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { str, csv, useKitSection } from "@/components/themes/shop-kit/shared";
import { useShellClass } from "./shell";
import { Icon } from "./icons";
import ProductCard from "./ProductCard";

export default function SearchPanel() {
  const panel = useSearchPanel();
  const w = useKitSection("search_overlay");
  const h = useKitSection("header");
  const hint = str(h.searchPlaceholder) || str(h.searchLabel) || "Search";
  const { t, view } = panel;
  useShellClass("panel-open", panel.open);
  if (!panel.open) return null;

  const title = str(w.title, "SEARCH");
  const popular = csv(w.popular);
  const fill = (term: string) => {
    panel.setQuery(term);
    panel.inputRef.current?.focus();
  };
  const chips =
    popular.length > 0 ? (
      <div className="sq__pop">
        <h3>{str(w.popularHeading, "Popular searches")}</h3>
        <ul>
          {popular.map((term) => (
            <li key={term}>
              <button type="button" onClick={() => fill(term)}>{term}</button>
            </li>
          ))}
        </ul>
      </div>
    ) : panel.categoryLinks.length > 0 ? (
      <div className="sq__pop">
        <h3>{str(w.categoriesHeading, "Shop by category")}</h3>
        <ul>
          {panel.categoryLinks.map((c) => (
            <li key={c.id}>
              <Link href={c.href} onClick={panel.close}>{c.name}</Link>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <div className="sq" data-search-panel="she-like">
      <div ref={panel.panelRef} className="sq__box" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sq__head">
          <h2>{panel.trimmed ? `${title}: ${panel.trimmed.toUpperCase()}` : title}</h2>
          <button type="button" className="sq__x" onClick={panel.close} aria-label={t.close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="search-bar-inner">
          <Icon name="search" />
          <input
            ref={panel.inputRef}
            type="search"
            value={panel.query}
            onChange={(e) => panel.setQuery(e.target.value)}
            placeholder={hint}
            aria-label={hint}
            autoComplete="off"
          />
        </div>

        {view.kind === "idle" ? chips : null}

        {view.kind === "loading" ? (
          <p className="sq__status" role="status">{t.searchLoading}</p>
        ) : view.kind === "error" ? (
          <div className="empty" role="alert">
            <p>{t.searchFailed}</p>
            <button type="button" className="btn" onClick={panel.retry}>{t.searchRetry}</button>
          </div>
        ) : view.kind === "empty" ? (
          <div className="empty" role="status" style={{ paddingTop: 8 }}>
            <div className="empty__a">
              <img src={str(w.emptyImage, "/themes/she-like/empty-states/empty-search.svg")} alt="" style={{ width: 140, height: 122 }} />
            </div>
            <p>{str(w.emptyText, "No results for that search.")}</p>
            <Link className="btn" href={panel.shopAllHref} onClick={panel.close}>{str(w.emptyButton, "SHOP NEW IN")}</Link>
          </div>
        ) : view.kind === "results" ? (
          <>
            <p className="sq__count" role="status">{panel.countText}</p>
            <div className="grid4 c20" data-refreshing={view.refreshing || undefined}>
              {panel.found.map((product: any) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            {view.canLoadMore ? (
              <div className="sq__more">
                <button type="button" className="btn btn--out" onClick={panel.loadMore} disabled={panel.loadingMore}>
                  {panel.loadingMore ? t.searchLoading : panel.moreFailed ? t.searchRetry : t.searchShowMore}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
