"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import ProductCard from "./ProductCard";

type SortKey = "featured" | "price-asc" | "price-desc" | "name-asc";

export default function CollectionView({ slug, title, products }: PageViewData["collection"]) {
  const s = useKitSection("shop_page");
  const { categories = [], isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const [sort, setSort] = useState<SortKey>("featured");
  const perPage = Math.max(4, Number(s.perPage ?? 24) || 24);
  const [shownCount, setShownCount] = useState(perPage);
  const heading = (title || str(s.title)).trim();
  const showFilters = s.showCategoryFilter !== false;
  const showSort = s.showSort === true;
  const soldOutLabel = "soldOutLabel" in s ? str(s.soldOutLabel) : undefined;

  const sorted = useMemo(() => {
    const copy = [...products];
    const now = new Date();
    if (sort === "price-asc") copy.sort((a: any, b: any) => getCardPrice(a, now).price - getCardPrice(b, now).price);
    if (sort === "price-desc") copy.sort((a: any, b: any) => getCardPrice(b, now).price - getCardPrice(a, now).price);
    if (sort === "name-asc") copy.sort((a: any, b: any) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
    return copy;
  }, [products, sort]);

  const visible = sorted.slice(0, shownCount);

  return (
    <section className="lc-page" data-editor-section={isPreview ? "shop_page" : undefined}>
      {heading ? <h1 className="lc-page-title">{heading}</h1> : null}

      {showFilters || showSort ? (
        <div className="lc-shop-bar">
          {showFilters ? (
            <nav className="lc-filters" aria-label="Categories">
              <Link
                href={getStoreLink("/collections/all")}
                className="lc-filter-tab"
                aria-current={slug === "all" ? "true" : undefined}
              >
                {str(s.allLabel) || "All"}
              </Link>
              {categories.map((cat: any) => (
                <Link
                  key={cat.id}
                  href={getStoreLink(`/collections/${cat.slug}`)}
                  className="lc-filter-tab"
                  aria-current={slug === cat.slug ? "true" : undefined}
                >
                  {cat.name}
                </Link>
              ))}
            </nav>
          ) : null}
          {showSort ? (
            <label className="lc-sort">
              <span className="sr-only">Sort products</span>
              <select
                className="lc-sort-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
                <option value="name-asc">Name: A to Z</option>
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      {sorted.length === 0 ? (
        <div className="lc-empty">
          {str(s.emptyHeading).trim() ? <h2>{str(s.emptyHeading)}</h2> : null}
          {str(s.emptyText).trim() ? <p>{str(s.emptyText)}</p> : null}
          <Link href={getStoreLink("/collections/all")} className="lc-btn lc-btn-outline">
            {str(s.allLabel) || "All"}
          </Link>
        </div>
      ) : (
        <>
          <div
            className="lc-grid"
            data-columns={str(s.columns, "4")}
            data-columns-mobile={str(s.columnsMobile, "2")}
          >
            {visible.map((product: any) => (
              <ProductCard key={product.id} product={product} soldOutLabel={soldOutLabel} />
            ))}
          </div>
          {sorted.length > shownCount ? (
            <div className="lc-load-more">
              <button
                type="button"
                className="lc-btn lc-btn-outline"
                onClick={() => setShownCount((c) => c + perPage)}
              >
                Show more
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
