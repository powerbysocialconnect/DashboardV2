"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import ProductCard from "./ProductCard";

/** REPVALE wishlist page: bold uppercase heading, 4-across (2 on phones) REPVALE product cards, and an honest empty state. */
export default function RepvaleWishlistView({ products, ready }: PageViewData["wishlist"]) {
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="rv-wishlist-page rv-look kit-wrap">
      <h1 className="rv-block-title pc-heading">{t.wishlist}</h1>

      {!ready ? (
        <div className="rv-wishlist-loading" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length === 0 ? (
        <div className="rv-wishlist-empty">
          <p className="rv-wishlist-empty-title">{t.wishlistEmptyTitle}</p>
          <p className="rv-wishlist-empty-copy">{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="rv-wishlist-shop-all">
            Shop all
          </Link>
        </div>
      ) : (
        <ul>
          {products.map((product: any) => (
            <li key={product.id}>
              <ProductCard
                product={product}
                fit
                topRight={<WishlistButton productId={product.id} variant="overlay" className="rv-card-wishlist" />}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
