"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { resolveImage, resolvePrice } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { Icon, bkMoney, categoryName, str, useBkSection } from "./shared";
import { useCardSettings } from "./ProductCard";
import { ShoppingBag } from "lucide-react";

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
  const { products, categories, currency } = useStorefront();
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

  const words = norm(query).split(/\s+/).filter(Boolean);
  const hits = words.length ? index.filter((e) => words.every((w) => e.hay.includes(w))) : [];
  const max = Math.min(24, Math.max(1, Number(h.searchMaxResults) || 8));
  const shown = hits.slice(0, max);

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
            {trimmed && hits.length ? fill(str(hits.length === 1 ? h.searchResultsTextOne || h.searchResultsText : h.searchResultsText), { count: hits.length, query: trimmed }) : ""}
          </p>
          <div className="bk-search-results" id={resultsId}>
            {trimmed && hits.length === 0 ? (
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
                        <strong>{bkMoney(resolvePrice(product), currency, card.hideZeroDecimals)}</strong>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
