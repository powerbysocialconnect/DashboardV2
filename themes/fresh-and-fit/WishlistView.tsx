"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { ProductCard } from "./shared";

export default function WishlistView({ products, ready }: PageViewData["wishlist"]) {
  const s = useKitSection("catalog_grid");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();

  return (
    <section data-pc-wishlist-page data-editor-section={isPreview ? "catalog_grid" : undefined} className="sub">
      <h1 {...editable(isPreview, "wishlistHeading")}>{str(s.wishlistHeading)}</h1>
      {!ready ? (
        <div className="empty" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length === 0 ? (
        <div className="empty">
          <p {...editable(isPreview, "wishlistEmptyText")}>{str(s.wishlistEmptyText)}</p>
          <Link className="button" href={getStoreLink("/collections/all")}>
            {str(s.shopAllLabel)}
          </Link>
        </div>
      ) : (
        <ul className="catalog four">
          {products.map((product: any, i: number) => (
            <ProductCard key={product.id} product={product} words={s} eager={i < 4} hearts />
          ))}
        </ul>
      )}
    </section>
  );
}
