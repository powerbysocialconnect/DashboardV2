"use client";

/**
 * The wishlist page for themes whose product cards are the shared ProductCard. It sits in a
 * "featured_products" wrapper so each theme's card styles apply to it as they do on Home.
 */
import React from "react";
import Link from "next/link";
import { ProductCard } from "@/components/themes/sections/featured_products";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";

export function CardWishlistPage({
  products,
  ready,
  cardLayout = "left",
}: PageViewData["wishlist"] & { cardLayout?: "centered" | "left" }) {
  const { currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <div data-pc-section="featured_products">
      <section data-pc-wishlist-page className="mx-auto w-full max-w-[1600px] px-4 py-10 md:px-8 md:py-16 lg:px-12">
        <div className="mb-6 md:mb-10">
          <h1 className="pc-heading text-[var(--pc-text)]">{t.wishlist}</h1>
        </div>
        {!ready ? (
          <div className="min-h-[240px]" aria-busy="true" data-pc-wishlist-loading />
        ) : products.length > 0 ? (
          <ul data-pc-wishlist-grid className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-6">
            {products.map((product) => (
              <li key={product.id} className="min-w-0">
                <ProductCard
                  product={product}
                  currency={currency}
                  showQuickAdd
                  cardLayout={cardLayout}
                  quickAddLabel={t.addToCart}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="border-t border-[var(--pc-border)] py-16 text-center">
            <p className="text-lg text-[var(--pc-text)]">{t.wishlistEmptyTitle}</p>
            <p className="mt-2 text-[15px] text-[var(--pc-muted)]">{t.wishlistEmptyDescription}</p>
            <Link href={getStoreLink("/collections/all")} data-pc-wishlist-shop-all>
              Shop all
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
