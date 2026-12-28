"use client";

import React, { useMemo, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import {
  resolveStallEmptyFilter,
  stallItemMatchesCategoryFilter,
  type StallCategoryNode,
} from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { stallItemFreePostage } from "@/lib/stalls/shipping";
import { useStall } from "./StallContext";
import { StallSaleBadge } from "./StallParts";
import { siteWords } from "@/lib/stalls/siteWords";

export type StallShopSort = "newest" | "price_asc" | "price_desc";

export interface StallShopPageProps {
  items: StallItemData[];
  categories: StallCategoryNode[];
  itemHref: (item: StallItemData) => string;
  heading?: string;
  navLabel?: string;
  initialCategory?: string;
  showSort?: boolean;
  pageSize?: number;
  className?: string;
  renderCard?: (item: StallItemData, href: string, sold: boolean) => React.ReactNode;
}

export function StallShopPage({
  items,
  categories,
  itemHref,
  heading = "Shop all",
  navLabel,
  initialCategory = "",
  showSort = true,
  pageSize = 24,
  className = "",
  renderCard,
}: StallShopPageProps) {
  const { stall, postage, homeHref, isPreview } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const currency = normalizeStallCurrency(stall?.currency);
  const [selectedCat, setSelectedCat] = useState(initialCategory);
  const [sort, setSort] = useState<StallShopSort>("newest");
  const [visible, setVisible] = useState(pageSize);

  const activeParent = useMemo(() => {
    const f = selectedCat.trim().toLowerCase();
    if (!f) return null;
    return (
      categories.find(
        (c) =>
          c.id.toLowerCase() === f ||
          c.slug.toLowerCase() === f ||
          c.name.toLowerCase() === f ||
          c.children.some(
            (k) =>
              k.id.toLowerCase() === f ||
              k.slug.toLowerCase() === f ||
              k.name.toLowerCase() === f
          )
      ) ?? null
    );
  }, [categories, selectedCat]);

  const activeCatNode = useMemo(() => {
    const f = selectedCat.trim().toLowerCase();
    if (!f) return null;
    for (const c of categories) {
      if (c.id.toLowerCase() === f || c.slug.toLowerCase() === f || c.name.toLowerCase() === f) {
        return c;
      }
      const child = c.children.find(
        (k) => k.id.toLowerCase() === f || k.slug.toLowerCase() === f || k.name.toLowerCase() === f
      );
      if (child) return child;
    }
    return null;
  }, [categories, selectedCat]);

  const activeHeading = activeCatNode?.name || heading || navLabel;

  const filtered = useMemo(() => {
    const base = selectedCat
      ? items.filter((item) => stallItemMatchesCategoryFilter(item, selectedCat, categories))
      : items;
    const available = base.filter((i) => i.stock > 0);
    const sold = base.filter((i) => i.stock <= 0);
    const sortFn = (a: StallItemData, b: StallItemData) => {
      if (sort === "price_asc") return a.pricePounds - b.pricePounds;
      if (sort === "price_desc") return b.pricePounds - a.pricePounds;
      return 0;
    };
    return [...available.sort(sortFn), ...sold.sort(sortFn)];
  }, [items, categories, selectedCat, sort]);

  const shown = filtered.slice(0, visible);
  const hasMore = filtered.length > visible;
  const countLabel = `${filtered.length} ${filtered.length === 1 ? "item" : "items"}`;

  const valueForNode = (node: { id: string; name: string }) =>
    node.id.startsWith("sample-") || node.id.startsWith("flat-") ? node.name : node.id;

  const isNodeSelected = (node: { id: string; slug: string; name: string }) => {
    const f = selectedCat.trim().toLowerCase();
    return Boolean(f && (node.id.toLowerCase() === f || node.slug.toLowerCase() === f || node.name.toLowerCase() === f));
  };

  const resetCategory = (next: string) => {
    setSelectedCat(next);
    setVisible(pageSize);
  };

  return (
    <section
      className={`pc-stall-shop ${className}`.trim()}
      data-pc-section="shop_page"
      data-editor-section={isPreview ? "shop_page" : undefined}
    >
      <div className="pc-stall-shop-head">
        <div>
          <a href={homeHref} className="pc-stall-shop-back">
            &larr; {say("Back to stall")}
          </a>
          <h1 className="pc-stall-shop-title">{activeHeading}</h1>
          <p className="pc-stall-shop-count">{countLabel}</p>
        </div>
        {showSort ? (
          <label className="pc-stall-shop-sort">
            <span>Sort</span>
            <span className="pc-stall-shop-sort-wrap">
              <select
                value={sort}
                aria-label="Sort items"
                onChange={(e) => setSort(e.target.value as StallShopSort)}
              >
                <option value="newest">Newest</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
              </select>
              <svg
                className="pc-stall-shop-sort-chev"
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2.5 4.5L6 8L9.5 4.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="square"
                />
              </svg>
            </span>
          </label>
        ) : null}
      </div>

      {categories.length > 0 ? (
        <div className="pc-stall-shop-filters" aria-label="Filter by category">
          <button
            type="button"
            className={`pc-stall-shop-chip${!selectedCat ? " is-active" : ""}`}
            onClick={() => resetCategory("")}
          >
            All
          </button>
          {categories.map((cat) => {
            const val = valueForNode(cat);
            const active = isNodeSelected(cat) || activeParent?.id === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`pc-stall-shop-chip${active ? " is-active" : ""}`}
                onClick={() => resetCategory(val)}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      ) : null}

      {activeParent && activeParent.children.length > 0 ? (
        <div className="pc-stall-shop-subfilters" aria-label={`${activeParent.name} subcategories`}>
          <button
            type="button"
            className={`pc-stall-shop-chip is-sub${isNodeSelected(activeParent) ? " is-active" : ""}`}
            onClick={() => resetCategory(valueForNode(activeParent))}
          >
            All {activeParent.name}
          </button>
          {activeParent.children.map((sub) => (
            <button
              key={sub.id}
              type="button"
              className={`pc-stall-shop-chip is-sub${isNodeSelected(sub) ? " is-active" : ""}`}
              onClick={() => resetCategory(valueForNode(sub))}
            >
              {sub.name}
            </button>
          ))}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        (() => {
          const empty = resolveStallEmptyFilter(selectedCat, categories);
          return (
            <div className="pc-stall-empty" role="status">
              <p>
                {selectedCat
                  ? `No items in ${empty.label} yet.`
                  : say("No items in this stall yet.")}
              </p>
              {selectedCat ? (
                <button
                  type="button"
                  className="pc-stall-empty-reset"
                  onClick={() => resetCategory(empty.resetValue)}
                >
                  {empty.resetLabel}
                </button>
              ) : null}
            </div>
          );
        })()
      ) : (
        <>
          <div className="pc-stall-shop-grid">
            {shown.map((item) => {
              const sold = item.stock <= 0;
              const href = itemHref(item);
              if (renderCard) return <React.Fragment key={item.id}>{renderCard(item, href, sold)}</React.Fragment>;
              return (
                <a key={item.id} href={href} className={`pc-stall-card${sold ? " is-sold" : ""}`}>
                  <div className="pc-stall-card-media">
                    {item.photos[0] ? <img src={item.photos[0]} alt={item.title} /> : null}
                    {sold ? <span className="pc-stall-sold-tag">Sold</span> : null}
                    {!sold && item.sale ? <StallSaleBadge sale={item.sale} /> : null}
                  </div>
                  <div className="pc-stall-card-body">
                    <p className="pc-stall-card-title">{item.title}</p>
                    <p className="pc-stall-card-price">
                      {formatStallMoney(poundsToPence(item.pricePounds), currency)}
                      {item.wasPounds && item.wasPounds > item.pricePounds ? (
                        <s className="pc-stall-was">{formatStallMoney(poundsToPence(item.wasPounds), currency)}</s>
                      ) : null}
                    </p>
                    {!sold && stallItemFreePostage(item, postage ?? stall?.shipping) ? (
                      <p className="pc-stall-shop-postage">Free postage</p>
                    ) : null}
                  </div>
                </a>
              );
            })}
          </div>
          {hasMore ? (
            <div className="pc-stall-shop-more">
              <button
                type="button"
                className="pc-stall-btn is-secondary"
                onClick={() => setVisible((v) => v + pageSize)}
              >
                Load more ({filtered.length - visible} remaining)
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
