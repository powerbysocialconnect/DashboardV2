"use client";

/** Saved products on this device, drawn with Beauty Klub's own product cards. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { ProductCard } from "./ProductCard";

export default function BeautyKlubWishlist({ products, ready }: PageViewData["wishlist"]) {
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="bk-container bk-wishlist-page">
      <h1 className="bk-wishlist-title">{t.wishlist}</h1>
      {!ready ? (
        <div className="bk-wishlist-loading" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length > 0 ? (
        <ul className="bk-wishlist-grid">
          {products.map((product) => (
            <li key={product.id} className="bk-wishlist-item">
              <ProductCard product={product} cardStyle="dots" />
            </li>
          ))}
        </ul>
      ) : (
        <div className="bk-wishlist-empty">
          <p className="bk-wishlist-empty-title">{t.wishlistEmptyTitle}</p>
          <p className="bk-wishlist-empty-copy">{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="bk-black-button bk-wishlist-shop-all">
            Shop all
          </Link>
        </div>
      )}
    </section>
  );
}
