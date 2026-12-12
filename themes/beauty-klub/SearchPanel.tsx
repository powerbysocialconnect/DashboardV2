"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getCardPrice, resolveImage } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { Icon, bkMoney, categoryName, str, useBkSection } from "./shared";
import { useCardSettings } from "./ProductCard";
import { Loader2, ShoppingBag } from "lucide-react";
import { useStoreSearch } from "@/components/themes/shared/useStoreSearch";

const norm = (v: unknown) =>
  String(v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

/**
 * G5: search panel. Drops under the header and searches the store's own products
 * (the same list the shelves use) by name, brand, collection and tags.
 * Every label comes from the header section settings.
 */
export function SearchPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const h = useBkSection("header");
  const { products, categories, currency, subdomain, isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const router = useRouter();
  const card = useCardSettings();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const inputId = useId();
  const resultsId = useId();

  const index = useMemo(
    () =>
      (products || []).map((p: any) => ({
        product: p,
        kind: categoryName(p, categories || []),
        hay: norm(
          [
            p.name,
            p.brand,
            p.vendor,
            categoryName(p, categories || []),
            Array.isArray(p.tags) ? p.tags.join(" ") : p.tags,
          ]
            .filter(Boolean)
            .join(" ")
        ),
      })),
    [products, categories]
  );

  const max = Math.min(24, Math.max(1, Number(h.searchMaxResults) || 8));
  // A real store: the server searches every product of this store. The editor preview
  // (no real store behind it) keeps filtering the sample list it was given.
  const live = Boolean(subdomain) && !isPreview && !isSiteMode;
  const search = useStoreSearch(String(subdomain || ""), query, live && open, max);
  const words = norm(query).split(/\s+/).filter(Boolean);
  const localHits = words.length ? index.filter((e) => words.every((w) => e.hay.includes(w))) : [];
  const serverHits = search.items.map((product: any) => ({ product, kind: categoryName(product, categories || []) }));
  const hits = live ? serverHits : localHits;
  const total = live ? search.total : localHits.length;
  const shown = live ? serverHits : localHits.slice(0, max);
  const busy = live && search.status === "loading" && shown.length === 0;
  // a new search is on its way: the earlier matches stay but are dimmed, and no count is shown for them
  const refreshing = live && search.status === "loading" && shown.length > 0;
  const failed = live && search.status === "error";

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const hrefFor = (p: any) => getStoreLink(productPath(p));
  const trimmed = query.trim();

  return (
    <div className="bk-search-panel" data-bk-search="open">
      <div className="bk-search-shade" onClick={onClose} aria-hidden="true" />
      <div className="bk-search-sheet" role="dialog" aria-label={str(h.searchInputLabel) || undefined}>
        <div className="bk-container">
          <form
            className="bk-search-form"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (shown[0]) {
                onClose();
                router.push(hrefFor(shown[0].product));
              }
            }}
          >
            <label className="bk-sr-only" htmlFor={inputId}>
              {str(h.searchInputLabel)}
            </label>
            <span className="bk-search-field">
              <Icon name="search" />
              <input
                ref={inputRef}
                id={inputId}
                type="search"
                autoComplete="off"
                spellCheck={false}
                placeholder={str(h.searchPlaceholder)}
                aria-controls={resultsId}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </span>
            <button type="button" className="bk-icon-button bk-search-close" aria-label={str(h.searchCloseLabel) || undefined} onClick={onClose}>
              <Icon name="close" />
            </button>
          </form>
          <p className="bk-search-status" role="status" aria-live="polite">
            {trimmed && !failed && !refreshing && !busy && total > 0 ? fill(str(total === 1 ? h.searchResultsTextOne || h.searchResultsText : h.searchResultsText), { count: total, query: trimmed }) : ""}
          </p>
          <div className="bk-search-results" id={resultsId} data-refreshing={refreshing ? "true" : undefined} aria-busy={refreshing || busy}>
            {busy ? (
              <p className="bk-search-state" role="status">
                <Loader2 className="bk-search-spin" aria-hidden="true" />
                {str(h.searchLoadingText)}
              </p>
            ) : null}
            {failed ? (
              <div className="bk-search-empty" role="alert">
                <p>{str(h.searchErrorText)}</p>
                <div className="bk-search-more">
                  <button type="button" onClick={search.retry}>
                    {str(h.searchRetryText)}
                  </button>
                </div>
              </div>
            ) : null}
            {trimmed && !busy && !failed && (live ? search.status === "ready" && search.total === 0 : hits.length === 0) ? (
              <div className="bk-search-empty">
                <p>{fill(str(h.searchEmptyText), { query: trimmed })}</p>
                {h.searchEmptyHint ? <small>{str(h.searchEmptyHint)}</small> : null}
              </div>
            ) : null}
            {shown.length ? (
              <ul>
                {shown.map(({ product, kind }) => {
                  const image = resolveImage(product);
                  return (
                    <li key={product.id}>
                      <Link className="bk-search-hit" href={hrefFor(product)} onClick={onClose}>
                        <span className="bk-search-thumb">
                          {image ? (
                            <img src={image} alt="" loading="lazy" />
                          ) : (
                            <span className="bk-no-photo" aria-hidden="true">
                              <ShoppingBag />
                            </span>
                          )}
                        </span>
                        <span className="bk-search-name">
                          <b>{product.name}</b>
                          {kind ? <small>{kind}</small> : null}
                        </span>
                        <strong>
                          {bkMoney(getCardPrice(product).price, currency, card.hideZeroDecimals)}
                          {getCardPrice(product).wasPrice !== null ? (
                            <s className="bk-was">{bkMoney(getCardPrice(product).wasPrice as number, currency, card.hideZeroDecimals)}</s>
                          ) : null}
                        </strong>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {live && !failed && search.items.length < search.total ? (
              <div className="bk-search-more">
                <button type="button" onClick={search.loadMore} disabled={search.loadingMore}>
                  {search.loadingMore ? <Loader2 className="bk-search-spin" aria-hidden="true" /> : null}
                  {search.moreFailed ? str(h.searchRetryText) : str(h.searchMoreText)}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
