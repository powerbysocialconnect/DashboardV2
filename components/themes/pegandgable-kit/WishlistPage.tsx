"use client";

/** Saved products on this device, drawn with the shop's own cards. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import ProductCard from "./ProductCard";

export default function WishlistPage({ products, ready }: PageViewData["wishlist"]) {
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="pg-page pg-wishlist-page kit-wrap">
      <h1 className="pg-page-title pc-heading">{t.wishlist}</h1>
      {!ready ? (
        <div className="min-h-[240px]" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length > 0 ? (
        <ul className="pg-grid">
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} />
              <WishlistButton productId={product.id} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="pg-wishlist-empty pg-none">
          <p className="pg-card-name">{t.wishlistEmptyTitle}</p>
          <p>{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="pg-underline-link">
            <span>{t.continueShopping}</span>
          </Link>
        </div>
      )}
    </section>
  );
}
