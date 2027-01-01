"use client";

/** The shop and category pages: a title, count, sorting and the product grid. */
import React, { useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import { Chevron } from "./icons";
import ProductCard from "./ProductCard";

const added = (product: any) => new Date(product.created_at ?? 0).getTime() || 0;

export default function CollectionView({ title, products }: PageViewData["collection"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const s = useKitSection("collection_page");
  const [sort, setSort] = useState("featured");
  const [open, setOpen] = useState(false);

  const shown =
    sort === "featured"
      ? products
      : [...products].sort((a: any, b: any) =>
          sort === "newest" ? added(b) - added(a) : (getCardPrice(a).price - getCardPrice(b).price) * (sort === "low" ? 1 : -1)
        );
  const count = str(shown.length === 1 ? s.countOne : s.countMany).replace("{count}", String(shown.length));
  const sorts: Array<[string, string]> = [
    ["featured", str(s.sortFeaturedLabel)],
    ["newest", str(s.sortNewestLabel)],
    ["low", str(s.sortLowLabel)],
    ["high", str(s.sortHighLabel)],
  ];

  return (
    <div className="cs-wrap cs-listing" data-editor-section={isPreview ? "collection_page" : undefined}>
      <nav className="cs-crumbs" aria-label={str(s.breadcrumbLabel)}>
        <Link href={getStoreLink("/")}>{str(s.homeLabel)}</Link> / <span>{title || str(s.title)}</span>
      </nav>
      <h1 {...(title ? {} : editable(isPreview, "title"))}>{title || str(s.title)}</h1>
      <div className="cs-listing-bar">
        <span aria-live="polite">{count}</span>
        <div
          className="cs-sort"
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {str(s.sortLabel)}: {sorts.find(([value]) => value === sort)?.[1]}
            <Chevron />
          </button>
          <div hidden={!open}>
            {sorts.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={sort === value} onClick={() => { setSort(value); setOpen(false); }}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {shown.length ? (
        <div className="cs-grid4">
          {shown.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="cs-none">
          <p {...editable(isPreview, "emptyText")}>{str(s.emptyText)}</p>
          <Link className="cs-btn" href={getStoreLink("/collections/all")}>
            <span {...editable(isPreview, "emptyButton")}>{str(s.emptyButton)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
