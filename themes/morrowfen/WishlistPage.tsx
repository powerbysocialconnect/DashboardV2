"use client";

/** Saved products on this device, drawn with the same portrait card as Morrow Fen's collection grid. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { formatPrice } from "@/lib/currency";
import {
  getCardPrice,
  isProductSoldOut,
  pickDefaultVariant,
  resolveImage,
} from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";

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
          {products.map((product) => {
            const defaultVariant = pickDefaultVariant(product);
            const mainImage = resolveImage(product, defaultVariant);
            const isSoldOut = isProductSoldOut(product);
            const { price, wasPrice } = getCardPrice(product);
            return (
              <li key={product.id} className="relative min-w-0">
                <WishlistButton productId={product.id} className="absolute right-3 top-3 z-[1]" />
                <Link href={getStoreLink(productPath(product))} className="group block">
                  <div className="relative aspect-[3/4] overflow-hidden bg-[var(--pc-surface)] mb-6">
                    {mainImage ? (
                      <img
                        src={mainImage}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="h-full w-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
                    )}
                    {isSoldOut ? (
                      <div className="absolute top-4 left-4">
                        <span className="bg-[var(--pc-bg)] px-3 py-1 text-[9px] font-bold uppercase tracking-widest text-[var(--pc-text)]">
                          {t.soldOut}
                        </span>
                      </div>
                    ) : null}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[13px] font-bold uppercase tracking-tight text-[var(--pc-text)] group-hover:opacity-60 transition-colors">
                      {product.name}
                    </h3>
                    <p className="text-[12px] text-[var(--pc-muted)] font-medium tabular-nums">
                      {formatPrice(price, currency)}
                      {wasPrice !== null ? (
                        <s className="ml-2 opacity-60">{formatPrice(wasPrice, currency)}</s>
                      ) : null}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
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
