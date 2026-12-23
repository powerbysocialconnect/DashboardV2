"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CloseIcon, SearchIcon } from "./icons";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { useStoreSearch } from "@/components/themes/shared/useStoreSearch";
import { csv, str, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductCard from "./ProductCard";

/** Lacelle's own full-width editorial drop-down search panel directly under the header. */
export default function LacelleSearchPanel() {
  const s = useKitSection("search_overlay");
  const { subdomain, products = [], isPreview } = useStorefront();
  const { isSearchOpen, closeSearch } = useUI();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const limit = Math.max(2, Math.min(24, Number(s.limit ?? 8) || 8));
  const remote = useStoreSearch(subdomain, query, isSearchOpen && !isPreview, limit);

  const popular = useMemo(() => csv(s.popularSearches), [s.popularSearches]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (isPreview || !subdomain) {
      return products.filter((p: any) => String(p.name || "").toLowerCase().includes(q));
    }
    return remote.items;
  }, [query, isPreview, subdomain, products, remote.items]);
  const loading = !isPreview && Boolean(subdomain) && remote.status === "loading";
  const failed = !isPreview && Boolean(subdomain) && remote.status === "error";
  const emptyPrompt = str(s.emptyPrompt).trim();
  const noResults = str(s.noResults).trim();

  useEffect(() => {
    if (!isSearchOpen) return;
    inputRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeSearch();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isSearchOpen, closeSearch]);

  if (!isSearchOpen) return null;

  return (
    <>
      <div className="lc-backdrop" onClick={closeSearch} aria-hidden="true" />
      <div className="lc-search-panel" data-editor-section={isPreview ? "search_overlay" : undefined} role="dialog" aria-modal="true" aria-label={str(s.heading) || "Search"}>
        <div className="lc-search-inner">
          <div className="lc-search-bar">
            <SearchIcon size={23} />
            <input
              ref={inputRef}
              type="search"
              className="lc-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={str(s.placeholder)}
              aria-label={str(s.heading) || "Search products"}
              autoComplete="off"
            />
            {query ? (
              <button
                type="button"
                className="lc-view-all"
                style={{ background: "none", border: 0, padding: "0 6px" }}
                aria-label="Clear search"
                onClick={() => setQuery("")}
              >
                Clear
              </button>
            ) : null}
            <button type="button" className="lc-icon-btn" aria-label={str(s.closeLabel) || "Close search"} onClick={closeSearch}>
              <CloseIcon size={23} />
            </button>
          </div>

          {popular.length > 0 && !query.trim() ? (
            <div className="lc-search-popular">
              {popular.map((term) => (
                <button key={term} type="button" className="lc-search-chip" onClick={() => setQuery(term)}>
                  {term}
                </button>
              ))}
            </div>
          ) : null}

          {!query.trim() ? (
            emptyPrompt ? <p className="lc-search-note">{emptyPrompt}</p> : null
          ) : loading ? (
            <p className="lc-search-note">Searching...</p>
          ) : failed ? (
            <div className="lc-search-note" role="alert">
              <p>Search did not work. Please try again.</p>
              <button
                type="button"
                className="lc-view-all"
                style={{ background: "none", border: 0, padding: "4px 0 0" }}
                onClick={remote.retry}
              >
                Try again
              </button>
            </div>
          ) : results.length === 0 ? (
            noResults ? <p className="lc-search-note">{noResults}</p> : null
          ) : (
            <div className="lc-search-results">
              {results.slice(0, limit).map((product: any) => (
                <div key={product.id} onClick={closeSearch}>
                  <ProductCard product={product} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
