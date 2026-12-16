"use client";

/** Saved products on this device, drawn with Morrow Fen's own landscape product cards. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { ProductCard } from "@/components/themes/sections/featured_products";

export default function MorrowfenWishlist({ products, ready }: PageViewData["wishlist"]) {
  const { currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="max-w-7xl mx-auto px-4 md:px-10 py-10 md:py-14">
      <h1 className="pc-heading mb-8 text-center text-2xl md:text-3xl text-[var(--pc-text)]">
        {t.wishlist}
      </h1>
      {!ready ? (
        <div className="min-h-[240px]" aria-busy="true" data-pc-wishlist-loading />
      ) : products.length > 0 ? (
        <ul className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8">
          {products.map((product) => (
            <li key={product.id} className="min-w-0">
              <ProductCard product={product} currency={currency} cardLayout="left" landscape />
            </li>
          ))}
        </ul>
      ) : (
        <div className="border-t border-[var(--pc-border)] py-16 text-center">
          <p className="pc-heading text-lg text-[var(--pc-text)]">{t.wishlistEmptyTitle}</p>
          <p className="mt-2 text-sm text-[var(--pc-muted)]">{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="mf-shop-all">
            Shop all
          </Link>
        </div>
      )}
    </section>
  );
}
