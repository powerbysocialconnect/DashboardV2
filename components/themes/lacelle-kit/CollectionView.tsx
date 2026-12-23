"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductCard from "./ProductCard";

export default function CollectionView({ slug, title, products }: PageViewData["collection"]) {
  const s = useKitSection("shop_page");
  const { categories = [] } = useStorefront();
  const getStoreLink = useStoreLink();
  const heading = title || str(s.title) || "Shop";

  return (
    <section className="lc-page">
      <nav className="lc-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>Home</Link>
        <span aria-hidden="true">/</span>
        <span>{heading}</span>
      </nav>
      <h1 className="lc-page-title">{heading}</h1>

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

      {products.length === 0 ? (
        <div className="lc-empty">
          <h2>{str(s.emptyHeading) || "No styles found"}</h2>
          <p>{str(s.emptyText) || "Check back soon or try another category."}</p>
          <Link href={getStoreLink("/collections/all")} className="lc-btn lc-btn-outline">
            {str(s.allLabel) || "All"}
          </Link>
        </div>
      ) : (
        <div className="lc-grid" data-columns={str(s.columns, "4")}>
          {products.map((product: any) => (
            <ProductCard key={product.id} product={product} soldOutLabel={str(s.soldOutLabel) || "Sold out"} />
          ))}
        </div>
      )}
    </section>
  );
}
