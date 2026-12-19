"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { getActiveVariants, getCardPrice, getProductCardImageSrc, isSoldOut } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";

/** The store's currency, with the platform fallback. */
export function useCurrency(): string {
  const { store, currency } = useStorefront();
  // pc-allow: platform GBP currency fallback
  return store?.currency || currency || "GBP";
}

/** Whole prices read without ".00". */
export const money = (value: number, currency: string) => formatPrice(value, currency).replace(/[.,]00(?!\d)/, "");

export function allSoldOut(product: any): boolean {
  const variants = getActiveVariants(product);
  return variants.length > 0 ? variants.every((v: any) => isSoldOut(product, v)) : isSoldOut(product, null);
}

export default function ProductCard({ product, soldOutLabel }: { product: any; soldOutLabel: string }) {
  const getStoreLink = useStoreLink();
  const currency = useCurrency();
  const { price, wasPrice } = getCardPrice(product);
  const href = getStoreLink(productPath(product));
  const image = getProductCardImageSrc(product.image_urls ?? product.images ?? []);

  return (
    <article className="sb-card">
      <div className="sb-card-photo">
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <img src={image} alt="" loading="lazy" />
        </Link>
        {allSoldOut(product) ? <span className="sb-card-out">{soldOutLabel}</span> : null}
        <WishlistButton productId={product.id} variant="overlay" className="sb-heart" />
      </div>
      <h3 className="sb-card-name pc-heading">
        <Link href={href}>{product.name}</Link>
      </h3>
      <p className="sb-card-price">
        {money(price, currency)}
        {wasPrice && wasPrice > price ? <s>{money(wasPrice, currency)}</s> : null}
      </p>
    </article>
  );
}
