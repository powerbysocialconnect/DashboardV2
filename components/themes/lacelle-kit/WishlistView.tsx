"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductCard from "./ProductCard";

export default function WishlistView({ products, ready, goneIds = [], failed = false }: PageViewData["wishlist"]) {
  const s = useKitSection("shop_page");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  const heading = str(s.wishlistHeading).trim() || t.wishlist;
  const shopAllLabel = str(s.wishlistShopAllLabel).trim() || "Shop all";
  const failedText =
    str(s.wishlistFailedText).trim() || "Could not load your saved items. Please try again.";
  const goneText =
    str(s.wishlistGoneText).trim() || "Some saved items are no longer available.";

  return (
    <section data-pc-wishlist-page className="lc-page" data-editor-section={isPreview ? "shop_page" : undefined}>
      <nav className="lc-crumbs" aria-label={heading}>
        <Link href={getStoreLink("/")}>Home</Link>
        <span aria-hidden="true">/</span>
        <span>{heading}</span>
      </nav>
      <h1 className="lc-page-title">{heading}</h1>
      {!ready ? (
        <div className="lc-empty" aria-busy="true" data-pc-wishlist-loading />
      ) : failed ? (
        <div className="lc-empty" role="alert">
          <p>{failedText}</p>
          <Link href={getStoreLink("/collections/all")} className="lc-btn lc-btn-dark">
            {shopAllLabel}
          </Link>
        </div>
      ) : products.length === 0 ? (
        <div className="lc-empty">
          <h2>{t.wishlistEmptyTitle}</h2>
          <p>{goneIds.length > 0 ? goneText : t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="lc-btn lc-btn-dark">
            {shopAllLabel}
          </Link>
        </div>
      ) : (
        <>
          {goneIds.length > 0 ? <p className="lc-muted">{goneText}</p> : null}
          <div
            className="lc-grid"
            data-columns={str(s.columns, "4")}
            data-columns-mobile={str(s.columnsMobile, "2")}
            style={{ marginTop: 24 }}
          >
            {products.map((product: any) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
