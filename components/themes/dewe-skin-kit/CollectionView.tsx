"use client";

/** The shop and category pages: a title, sorting and the product grid. */
import React, { useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import ProductCard from "./ProductCard";

const added = (product: any) => new Date(product.created_at ?? 0).getTime() || 0;
export default function CollectionView({ title, products }: PageViewData["collection"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const s = useKitSection("collection_page");
  const [sort, setSort] = useState<string>("featured");

  const shown =
    sort === "featured"
      ? products
      : [...products].sort((a: any, b: any) =>
          sort === "newest" ? added(b) - added(a) : (getCardPrice(a).price - getCardPrice(b).price) * (sort === "low" ? 1 : -1)
        );
  const heading = title || str(s.title);
  const count = str(shown.length === 1 ? s.countOne : s.countMany).replace("{count}", String(shown.length));

  return (
    <div className="wrap listing" data-editor-section={isPreview ? "collection_page" : undefined}>
      <nav className="crumbs" aria-label={str(s.breadcrumbLabel)}>
        <Link href={getStoreLink("/")}>{str(s.homeLabel)}</Link> / <span>{title || str(s.crumbLabel)}</span>
      </nav>
      <h1 {...(title ? {} : editable(isPreview, "title"))}>{heading}</h1>
      <div className="listing-bar">
        <span aria-live="polite">{count}</span>
        <div className="sorts" role="group" aria-label={str(s.sortLabel)}>
          {[
            ["featured", s.sortFeaturedLabel],
            ["newest", s.sortNewestLabel],
            ["low", s.sortLowLabel],
            ["high", s.sortHighLabel],
          ].map(([key, label]) => [str(key), str(label)]).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={sort === value} onClick={() => setSort(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {shown.length > 0 ? (
        <div className="grid4">
          {shown.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <p className="none" {...editable(isPreview, "emptyText")}>{str(s.emptyText)}</p>
      )}
    </div>
  );
}
