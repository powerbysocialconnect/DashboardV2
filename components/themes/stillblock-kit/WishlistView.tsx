"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductCard from "./ProductCard";

export default function WishlistView({ products, ready }: PageViewData["wishlist"]) {
  const s = useKitSection("catalog_grid");
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="sb-catalogue sb-wishlist">
      <nav className="sb-crumbs" aria-label={t.wishlist}>
        <Link href={getStoreLink("/")}>{str(s.homeLabel)}</Link>
        <span aria-hidden="true">/</span>
        <span>{t.wishlist}</span>
      </nav>
      <h1 className="sb-page-title pc-heading">{t.wishlist}</h1>
      {!ready ? (
        <div className="sb-empty" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length === 0 ? (
        <div className="sb-empty">
          <h2 className="pc-heading">{t.wishlistEmptyTitle}</h2>
          <p>{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="sb-link">
            {str(s.catalogLabel)}
          </Link>
        </div>
      ) : (
        <ul className="sb-grid" data-columns={str(s.columns, "4")}>
          {products.map((product: any) => (
            <li key={product.id}>
              <ProductCard product={product} soldOutLabel={str(s.soldOutLabel)} />
            </li>
          ))}
        </ul>
      )}
      <div className="sb-catalogue-end" />
    </section>
  );
}
