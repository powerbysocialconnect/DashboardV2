"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductCard from "./ProductCard";

export default function WishlistView({ products, ready }: PageViewData["wishlist"]) {
  const s = useKitSection("shop_page");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="lc-page" data-editor-section={isPreview ? "shop_page" : undefined}>
      <nav className="lc-crumbs" aria-label={t.wishlist}>
        <Link href={getStoreLink("/")}>Home</Link>
        <span aria-hidden="true">/</span>
        <span>{t.wishlist}</span>
      </nav>
      <h1 className="lc-page-title">{t.wishlist}</h1>
      {!ready ? (
        <div className="lc-empty" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length === 0 ? (
        <div className="lc-empty">
          <h2>{t.wishlistEmptyTitle}</h2>
          <p>{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="lc-btn lc-btn-dark">
            Shop all
          </Link>
        </div>
      ) : (
        <div className="lc-grid" data-columns={str(s.columns, "4")} data-columns-mobile={str(s.columnsMobile, "2")} style={{ marginTop: 24 }}>
          {products.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}
