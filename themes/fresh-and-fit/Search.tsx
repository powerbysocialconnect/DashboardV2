"use client";

/** Full screen search: a box, a line about what was found, then the products. */
import React from "react";
import Link from "next/link";
import { useSearchPanel } from "@/components/themes/shared/useSearchPanel";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { formatPrice } from "@/lib/currency";
import { Icon } from "./shared";

export default function Search() {
  const panel = useSearchPanel();
  const s = useKitSection("search_overlay");
  const grid = useKitSection("catalog_grid");
  const { isPreview } = useStorefront();
  if (!panel.open) return null;

  const { view, t } = panel;
  const line =
    view.kind === "idle"
      ? str(s.hintText)
      : view.kind === "loading"
        ? t.searchLoading
        : view.kind === "error"
          ? t.searchFailed
          : view.kind === "empty"
            ? str(s.noneText)
            : panel.countText;

  return (
    <div ref={panel.panelRef} className="search" role="dialog" aria-modal="true" aria-label={str(s.title)} data-editor-section={isPreview ? "search_overlay" : undefined}>
      <div className="frame">
        <div className="search-bar">
          <input
            ref={panel.inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            aria-label={str(s.placeholder) || t.searchProducts}
            placeholder={str(s.placeholder)}
            value={panel.query}
            onChange={(e) => panel.setQuery(e.target.value)}
          />
          <button type="button" className="tool" aria-label={str(s.closeLabel) || t.close} onClick={panel.close}>
            <Icon name="close" />
          </button>
        </div>
        <p className="search-status" role="status">
          {line}
        </p>
        {view.kind === "error" ? (
          <div className="more">
            <button type="button" className="button" onClick={panel.retry}>
              {t.searchRetry}
            </button>
          </div>
        ) : null}
        {view.kind === "results" ? (
          <ul className="catalog">
            {panel.items.map((item) => (
              <li className="card" key={item.id}>
                <Link href={item.href} onClick={panel.close}>
                  <span className="photo">{item.image ? <img src={item.image} alt="" /> : null}</span>
                  <h2>{item.name}</h2>
                  <p className="price">
                    {item.compareAt && item.price !== null && item.compareAt > item.price ? (
                      <s>
                        <span className="sr">{str(grid.wasLabel)} </span>
                        {formatPrice(item.compareAt, panel.currency)}
                      </s>
                    ) : null}
                    {item.price !== null ? <span>{formatPrice(item.price, panel.currency)}</span> : null}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {view.kind === "results" && view.canLoadMore ? (
          <div className="more">
            <button type="button" className="button" disabled={panel.loadingMore} onClick={panel.loadMore}>
              {t.searchShowMore}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
