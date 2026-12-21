"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useStoreSearch } from "@/components/themes/shared/useStoreSearch";
import { formatPrice } from "@/lib/currency";
import { getCardPrice } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";

const IMG = "/themes/it-girl";

export default function ItGirlSearchPanel() {
  // pc-allow: platform GBP currency fallback
  const { products = [], currency = "GBP", subdomain = "", isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { isSearchOpen, closeSearch } = useUI();

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  const live = Boolean(subdomain) && !isPreview;
  const search = useStoreSearch(subdomain, query, live && isSearchOpen);
  const trimmed = query.trim();
  const searching = live && trimmed.length > 1;
  const filteredProducts = live
    ? search.items
    : trimmed.length > 1
      ? products
          .filter((p) => String(p?.name || "").toLowerCase().includes(trimmed.toLowerCase()))
          .slice(0, 6)
      : [];

  useEffect(() => {
    if (isSearchOpen) {
      wasOpenRef.current = true;
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      requestAnimationFrame(() => {
        document.getElementById("desktop-search-toggle")?.focus();
      });
    }
  }, [isSearchOpen]);

  useEffect(() => {
    if (!isSearchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeSearch();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isSearchOpen, closeSearch]);

  if (!isSearchOpen) return null;

  const placeholder = t.searchPlaceholder || "Search dresses, heels, bags...";

  return (
    <div
      id="desktop-search-panel"
      className="ig-search-bar-panel"
      role="region"
      aria-label={t.searchProducts || "Search products"}
    >
      <form
        className="ig-search-bar-inner"
        role="search"
        onSubmit={(e) => e.preventDefault()}
      >
        <img src={`${IMG}/icons/search.svg`} alt="" width={18} height={18} />
        <label htmlFor="desktop-search-input" className="sr-only">
          Search
        </label>
        <input
          ref={inputRef}
          id="desktop-search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
        />
        <button
          type="button"
          id="desktop-search-close"
          className="ig-icon-btn ig-search-close-btn"
          aria-label="Close search"
          onClick={closeSearch}
        >
          <img src={`${IMG}/icons/close.svg`} alt="" width={18} height={18} />
        </button>
      </form>

      {trimmed.length > 1 && (
        <div className="ig-search-results-wrap">
          {searching && search.status === "loading" && filteredProducts.length === 0 ? (
            <p role="status" className="ig-search-status">
              {t.searchLoading || "Searching..."}
            </p>
          ) : searching && search.status === "error" ? (
            <div role="alert" className="ig-search-status">
              <span>{t.searchFailed || "Search is not working right now."}</span>{" "}
              <button type="button" className="ig-search-retry-btn" onClick={search.retry}>
                {t.searchRetry || "Try again"}
              </button>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="ig-search-results-grid" role="list">
              {filteredProducts.map((product: any) => {
                const thumb =
                  product.image_urls?.[0] || product.image_url || product.images?.[0] || "";
                const shown = getCardPrice(product);
                return (
                  <Link
                    key={product.id}
                    href={getStoreLink(productPath(product))}
                    onClick={closeSearch}
                    className="ig-search-result-card"
                    role="listitem"
                  >
                    <span className="ig-search-result-thumb">
                      {thumb ? <img src={thumb} alt={product.name || ""} /> : null}
                    </span>
                    <span className="ig-search-result-meta">
                      <span className="ig-search-result-name">{product.name}</span>
                      <span className="ig-search-result-price">
                        {formatPrice(shown.price, currency)}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="ig-search-status">
              {(t.noProductsFoundPrefix || "No results for")} &ldquo;{trimmed}&rdquo;
            </p>
          )}
        </div>
      )}
    </div>
  );
}
