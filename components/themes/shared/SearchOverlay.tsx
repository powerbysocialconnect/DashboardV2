"use client";

import { productPath } from "@/lib/products/handle";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, ShoppingBag, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/currency";
import { getCardPrice } from "@/lib/commerce/productUtils";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink, useUIStrings } from "./ThemeFrame";
import { useStoreSearch } from "./useStoreSearch";

export interface SearchOverlayProps {
  products?: any[];
  currency?: string;
  subdomain?: string;
}

export function SearchOverlay(props: SearchOverlayProps = {}) {
  const ctx = useStorefrontOptional();
  const products = props.products ?? ctx?.products ?? [];
  // pc-allow: platform GBP currency fallback
  const currency = props.currency ?? ctx?.currency ?? "GBP";
  const subdomain = props.subdomain ?? ctx?.subdomain ?? "";
  const t = useUIStrings();
  const getStoreLink = useStoreLink();

  const { isSearchOpen, closeSearch } = useUI();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (isSearchOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isSearchOpen]);

  // On a real store the server searches every product of this store; the editor preview and
  // demo stores (no real store behind them) filter the sample list they were given.
  const live = Boolean(subdomain) && !ctx?.isPreview;
  const search = useStoreSearch(subdomain, query, live && isSearchOpen);
  const searching = live && query.trim().length > 1;
  const filteredProducts = live
    ? search.items
    : query.length > 1
      ? products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6)
      : [];
  // a new search is on its way: the earlier matches stay but are dimmed, and no count is shown for them
  const refreshing = live && search.status === "loading" && filteredProducts.length > 0;

  const productHref = (product: { id: string; handle?: string | null }) => getStoreLink(productPath(product));

  return (
    <div
      className={cn(
        "fixed inset-0 z-[100] transition-all duration-500 ease-in-out",
        isSearchOpen ? "opacity-100 visible" : "opacity-0 invisible pointer-events-none"
      )}
    >
      <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--pc-bg)_98%,transparent)] backdrop-blur-xl" />

      <div className="relative h-full flex flex-col">
        <div className="flex items-center justify-between px-6 md:px-12 h-16 md:h-20">
          <span className="text-[10px] md:text-[11px] uppercase font-bold tracking-[0.25em] text-[var(--pc-text)]">
            {t.searchProducts}
          </span>
          <button type="button" onClick={closeSearch} aria-label="Close search" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -mr-2 hover:opacity-40 transition-opacity">
            <X className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-20">
          <div className="max-w-4xl mx-auto w-full pt-[5%] md:pt-[8%]">
            <div className="w-full relative group">
              <input
                autoFocus={isSearchOpen}
                type="text"
                placeholder={t.searchPlaceholder}
                className="w-full bg-transparent border-none text-3xl md:text-8xl font-black tracking-tighter uppercase placeholder:text-[color-mix(in_srgb,var(--pc-text)_20%,transparent)] focus:outline-none focus:ring-0 py-8 pr-12"
                style={{ color: "var(--pc-text)" }}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />

              <span
                className={cn(
                  "absolute top-1/2 -translate-y-1/2 h-12 md:h-24 w-[2px] md:w-[4px] bg-[var(--pc-text)] pointer-events-none",
                  query ? "hidden" : "inline-block animate-blink"
                )}
                style={{ left: "0", marginLeft: "2px" }}
              />

              <div className="h-[2px] w-full bg-[color-mix(in_srgb,var(--pc-text)_10%,transparent)] relative">
                <div
                  className="absolute inset-y-0 left-0 bg-[var(--pc-text)] transition-transform duration-700 ease-out"
                  style={{ transform: `scaleX(${query ? 1 : 0})`, transformOrigin: "left" }}
                />
              </div>
            </div>

            <div className="w-full mt-16 md:mt-24">
              {searching && search.status === "loading" && filteredProducts.length === 0 ? (
                <p role="status" className="flex items-center gap-3 text-left py-20 text-[14px] font-medium text-[color-mix(in_srgb,var(--pc-text)_40%,transparent)]">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  {t.searchLoading}
                </p>
              ) : searching && search.status === "error" ? (
                <div role="alert" className="py-20 text-left">
                  <p className="text-[14px] font-medium text-[color-mix(in_srgb,var(--pc-text)_60%,transparent)]">{t.searchFailed}</p>
                  <button
                    type="button"
                    onClick={search.retry}
                    className="mt-6 min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-full border border-[color-mix(in_srgb,var(--pc-text)_20%,transparent)] text-[11px] font-bold uppercase tracking-widest hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] transition-all duration-300"
                  >
                    {t.searchRetry}
                  </button>
                </div>
              ) : query.length > 1 && filteredProducts.length > 0 ? (
                <div>
                {live && search.status === "ready" && search.total > 0 ? (
                  <p role="status" aria-live="polite" className="mb-8 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)]">
                    {search.total === 1 ? t.searchResultsCountOne : t.searchResultsCount.replace("{count}", String(search.total))}
                  </p>
                ) : null}
                <div
                  aria-busy={refreshing}
                  className={cn("grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8 transition-opacity", refreshing && "opacity-40 pointer-events-none")}
                >
                  {filteredProducts.map((product) => {
                    const thumb = product.image_urls?.[0] || product.image_url || product.images?.[0];
                    const shown = getCardPrice(product);
                    return (
                      <Link
                        key={product.id}
                        href={productHref(product)}
                        onClick={closeSearch}
                        className="flex items-center gap-6 p-4 rounded-[20px] hover:bg-[color-mix(in_srgb,var(--pc-text)_2%,transparent)] transition-all group"
                      >
                        <div className="w-16 md:w-20 aspect-[3/4] bg-[var(--pc-surface)] rounded-lg overflow-hidden shrink-0 shadow-sm">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={product.name}
                              className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[color-mix(in_srgb,var(--pc-text)_30%,transparent)]" aria-hidden="true">
                              <ShoppingBag className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col">
                          <h4 className="text-[14px] md:text-[16px] font-bold text-[var(--pc-text)] uppercase tracking-tight leading-tight">
                            {product.name}
                          </h4>
                          <p className="text-[12px] text-[var(--pc-muted)] mt-2 font-bold tabular-nums">
                            {formatPrice(shown.price, currency)}
                            {shown.wasPrice !== null ? (
                              <s className="ml-2 font-medium opacity-60">{formatPrice(shown.wasPrice, currency)}</s>
                            ) : null}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
                {live && search.items.length < search.total ? (
                  <div className="mt-10">
                    <button
                      type="button"
                      onClick={search.loadMore}
                      disabled={search.loadingMore}
                      className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full border border-[color-mix(in_srgb,var(--pc-text)_20%,transparent)] text-[11px] font-bold uppercase tracking-widest hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] transition-all duration-300 disabled:opacity-50"
                    >
                      {search.loadingMore ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
                      {search.moreFailed ? t.searchRetry : t.searchShowMore}
                    </button>
                    {search.moreFailed ? <p role="alert" className="mt-3 text-[12px] text-[var(--pc-muted)]">{t.searchFailed}</p> : null}
                  </div>
                ) : null}
                </div>
              ) : query.length > 1 && !(searching && search.status !== "ready") ? (
                <p className="text-left py-20 text-[14px] font-medium text-[color-mix(in_srgb,var(--pc-text)_40%,transparent)] italic">
                  {t.noProductsFoundPrefix} &ldquo;{query}&rdquo;
                </p>
              ) : (
                <div className="pt-8">
                  <span className="text-[10px] md:text-[11px] uppercase font-bold tracking-[0.25em] text-[var(--pc-text)] block mb-8">
                    {t.suggestions}
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {t.defaultSuggestions.map((tag) => (
                      <button
                        key={tag}
                        onClick={() => setQuery(tag)}
                        className="min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-full border border-[color-mix(in_srgb,var(--pc-text)_10%,transparent)] text-[11px] font-bold uppercase tracking-widest hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] transition-all duration-300"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function useStorefrontOptional() {
  try {
    return useStorefront();
  } catch {
    return null;
  }
}
