"use client";

/** Saved products on this device, drawn with Northform's own product cards. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { EditorialProductCard } from "./sections/featured_products-editorial";

export default function NorthformWishlist({ products, ready }: PageViewData["wishlist"]) {
  const { currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="max-w-[1440px] mx-auto px-4 md:px-10 py-12 md:py-16">
      <h1 className="mb-8 text-center text-base md:text-xl font-semibold uppercase tracking-[0.04em] text-[var(--pc-text)]">
        {t.wishlist}
      </h1>
      {!ready ? (
        <div className="min-h-[240px]" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length > 0 ? (
        <ul className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-7 md:gap-x-4">
          {products.map((product) => (
            <li key={product.id} className="relative min-w-0">
              <EditorialProductCard product={product} currency={currency} />
              <WishlistButton productId={product.id} className="nf-card-heart absolute right-2 top-2" />
            </li>
          ))}
        </ul>
      ) : (
        <div className="border-t border-[var(--pc-border)] py-16 text-center">
          <p className="text-xs uppercase tracking-[0.14em] text-[var(--pc-text)]">{t.wishlistEmptyTitle}</p>
          <p className="mt-3 text-[13px] text-[var(--pc-muted)]">{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="nf-shop-all">
            Shop all
          </Link>
        </div>
      )}
    </section>
  );
}
