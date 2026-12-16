"use client";

/** Search: a page under the header with the collection's filters and product cards. */
import React, { useEffect, useMemo, useState } from "react";
import { Search as SearchIcon, X } from "lucide-react";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { FilterBar, useProductFilters } from "./filters";
import Footer from "./Footer";
import ProductGrid from "./ProductGrid";
import { PagePosts } from "./CollectionView";

export default function Search() {
  const panel = useSearchPanel();
  const { products } = useStorefront();
  const s = useKitSection("collection_page");
  const { t, view } = panel;
  const [top, setTop] = useState(0);

  // The loaded product carries sizes and colours; a match beyond the loaded ones shows as found.
  const found = useMemo(() => {
    const loaded = new Map((products || []).map((p: any) => [String(p.id), p]));
    return panel.found.map((p: any) => loaded.get(String(p.id)) ?? p);
  }, [panel.found, products]);
  const filters = useProductFilters(found);

  useEffect(() => {
    if (!panel.open) return;
    const header = document.querySelector(".pg-header");
    setTop(Math.max(0, header?.getBoundingClientRect().bottom ?? 0));
  }, [panel.open]);

  if (!panel.open) return null;

  const clearOrClose = () => {
    if (!panel.query) return panel.close();
    panel.setQuery("");
    panel.inputRef.current?.focus();
  };

  return (
    <div
      ref={panel.panelRef}
      className="pg-search kit-root"
      style={{ top }}
      role="dialog"
      aria-label={str(s.searchTitle)}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a")) panel.close();
      }}
    >
      <section className="pg-page kit-wrap">
        <h2 className="pg-page-title pc-heading">{str(s.searchTitle)}</h2>
        <div className="pg-search-field">
          <SearchIcon aria-hidden />
          <input
            ref={panel.inputRef}
            type="search"
            value={panel.query}
            onChange={(e) => panel.setQuery(e.target.value)}
            placeholder={t.searchProducts}
            aria-label={t.searchProducts}
            autoComplete="off"
          />
          <button type="button" onClick={clearOrClose} aria-label={panel.query ? str(s.searchClearLabel) : t.close}>
            <X aria-hidden />
          </button>
        </div>

        {view.kind === "results" ? (
          <div data-refreshing={view.refreshing || undefined}>
            <FilterBar filters={filters} />
            <ProductGrid filters={filters} />
            {view.canLoadMore ? (
              <button type="button" className="pg-underline-link" onClick={panel.loadMore} disabled={panel.loadingMore}>
                <span>{panel.loadingMore ? t.searchLoading : panel.moreFailed ? t.searchRetry : t.searchShowMore}</span>
              </button>
            ) : null}
          </div>
        ) : view.kind === "loading" ? (
          <p className="pg-count" role="status">{t.searchLoading}</p>
        ) : view.kind === "error" ? (
          <div className="pg-none" role="alert">
            <p>{t.searchFailed}</p>
            <button type="button" className="pg-underline-link" onClick={panel.retry}>
              <span>{t.searchRetry}</span>
            </button>
          </div>
        ) : view.kind === "empty" ? (
          <p className="pg-none" role="status">{str(s.searchEmptyText)}</p>
        ) : panel.categoryLinks.length > 0 ? (
          <ul className="pg-search-links">
            {panel.categoryLinks.map((c) => (
              <li key={c.id}>
                <a href={c.href}>{c.name}</a>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <PagePosts />
      <Footer />
    </div>
  );
}
