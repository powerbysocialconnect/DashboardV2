"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { getCardPrice } from "@/lib/commerce/productUtils";
import ZureaProductCard from "./ProductCard";
import Icon from "./icons";

export default function ZureaCollectionView({ slug, title, products }: PageViewData["collection"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const w = useKitSection("collection_page");
  const searchParams = useSearchParams();
  const query = (searchParams?.get("q") ?? "").trim().toLowerCase();
  const [sort, setSort] = useState<"default" | "price-asc" | "price-desc" | "name">("default");

  const sorted = useMemo(() => {
    const list = [...products].filter((p: any) => p && p.active !== false && (!query || String(p.name ?? "").toLowerCase().includes(query) || String(p.description ?? "").toLowerCase().includes(query)));
    if (sort === "price-asc") list.sort((a, b) => getCardPrice(a).price - getCardPrice(b).price);
    else if (sort === "price-desc") list.sort((a, b) => getCardPrice(b).price - getCardPrice(a).price);
    else if (sort === "name") list.sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
    return list;
  }, [products, sort, query]);

  const heading = query ? `SEARCH: ${query.toUpperCase()}` : (title || (slug === "all" ? str(w.allTitle, "ALL PRODUCTS") : slug.replace(/-/g, " "))).toUpperCase();
  const countText = (sorted.length === 1 ? str(w.countOne, "{count} product") : str(w.countMany, "{count} products")).replace(
    "{count}",
    String(sorted.length)
  );

  return (
    <EditorSectionMarker sectionId="collection_page" isPreview={isPreview} section={w}><section className="zu-collection-section">
      <div className="zu-container zu-page-container">
        <nav className="zu-breadcrumb" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>{str(w.homeLabel, "Home")}</Link>
          <span className="zu-sep" aria-hidden="true">/</span>
          <span aria-current="page">{title || str(w.allTitle, "All Products")}</span>
        </nav>

        <div className="zu-collection-head">
          <h1 className="zu-cart-heading">{heading}</h1>
          <div className="zu-collection-meta">
            <span className="zu-collection-count">{countText}</span>
            <label className="zu-sort-wrap">
              <span className="zu-sr-only">{str(w.sortLabel, "Sort")}</span>
              <select className="zu-sort-select" value={sort} onChange={(e) => setSort(e.target.value as any)}>
                <option value="default">Sort: Featured</option>
                <option value="price-asc">Price: Low to high</option>
                <option value="price-desc">Price: High to low</option>
                <option value="name">Name: A to Z</option>
              </select>
              <Icon name="down" size={14} className="zu-sort-chev" />
            </label>
          </div>
        </div>

        {sorted.length === 0 ? (
          <div className="zu-empty-filter-msg">
            <p className="zu-cart-empty-title">
              {slug === "watch" ? "No watches in this collection yet." : str(w.emptyTitle, "No products here yet")}
            </p>
            <p>{str(w.emptyText, "Try another category or view all products.")}</p>
            <Link className="zu-btn-primary" href={getStoreLink("/collections/all")}>
              {str(w.emptyButton, "Show all products")}
            </Link>
          </div>
        ) : (
          <div className="zu-product-grid zu-product-grid--wide">
            {sorted.map((p: any) => (
              <ZureaProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </section></EditorSectionMarker>
  );
}
