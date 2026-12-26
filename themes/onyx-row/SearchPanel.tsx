"use client";

import React, { useEffect, useRef, useState } from "react";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useStoreSearch } from "@/components/themes/shared/useStoreSearch";
import OxCard from "./ProductCard";
import { field, Icon, Mark, str, useSection } from "./parts";

export default function OnyxSearchPanel() {
  const { isSearchOpen, closeSearch } = useUI();
  const { products = [], subdomain, isPreview } = useStorefront();
  const t = useUIStrings();
  const settings = useSection("onyx_search");
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement | null>(null);
  const limit = Math.max(2, Math.min(24, Number(settings.limit) || 8));
  const live = Boolean(subdomain) && !isPreview;
  const found = useStoreSearch(subdomain || "", query, live && isSearchOpen, limit);

  useEffect(() => {
    if (!isSearchOpen) {
      setQuery("");
      return;
    }
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeSearch();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [isSearchOpen, closeSearch]);

  if (!isSearchOpen) return null;

  const words = query.trim().toLowerCase();
  const items: any[] = !words
    ? []
    : live
      ? found.items.slice(0, limit)
      : products.filter((p: any) => String(p.name || "").toLowerCase().includes(words)).slice(0, limit);
  const loading = live && words.length > 0 && found.status === "loading";
  const failed = live && found.status === "error";
  const none = words.length > 0 && items.length === 0 && !loading && !failed && (!live || found.status === "ready");
  const title = str(settings.title, "Search");

  return (
    <div className="ox-search" role="dialog" aria-modal="true" aria-label={title} onClick={closeSearch}>
      <div className="ox-search__sheet" onClick={(e) => e.stopPropagation()}>
        <Mark id="onyx_search" label="Search">
          <div className="ox-search__top">
            <div className="ox-wrap">
              <div className="ox-search__bar">
                <h2 className="ox-display" {...field(isPreview, "title")}>{title}</h2>
                <button type="button" className="ox-icon" aria-label="Close search" onClick={closeSearch}>
                  <Icon name="close" />
                </button>
              </div>
              <div className="ox-search__field">
                <Icon name="search" />
                <input className="border-0"
                  ref={input}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={str(settings.placeholder, "Search products")}
                  aria-label={str(settings.placeholder, "Search products")}
                />
                {query ? (
                  <button type="button" className="ox-icon" aria-label="Clear search" onClick={() => { setQuery(""); input.current?.focus(); }}>
                    <Icon name="close" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </Mark>
        {words ? (
          <div className="ox-search__body">
            <div className="ox-wrap" aria-live="polite">
              {items.length > 0 ? (
                <div className="ox-grid" onClick={closeSearch}>
                  {items.map((product) => (
                    <OxCard key={product.id} product={product} />
                  ))}
                </div>
              ) : null}
              {loading ? <p className="ox-note">{t.searchLoading}</p> : null}
              {failed ? (
                <p className="ox-note">
                  {t.searchFailed} <button type="button" className="ox-btn ox-btn--ghost" onClick={found.retry}>{t.searchRetry}</button>
                </p>
              ) : null}
              {none ? <p className="ox-note">{str(settings.noResultsText, "No products match your search.")}</p> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
