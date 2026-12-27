"use client";

/** Icons, money and the product card used across the theme. */
import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { str, type KitSection } from "@/components/themes/shop-kit/shared";
import { getActiveVariants, getCardPrice, getProductCardImageSrc, isSoldOut } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";

const ICONS = {
  cart: (
    <>
      <path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18" />
      <path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25" />
      <circle cx="18" cy="20" r="2" />
      <circle cx="8" cy="20" r="2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.600-6 8-6s8 2 8 6" />
    </>
  ),
  close: <path d="M18 6 6 18M6 6l12 12" />,
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/** The store's currency, with the platform fallback. */
export function useCurrency(): string {
  const { store, currency } = useStorefront();
  // pc-allow: platform GBP currency fallback
  return store?.currency || currency || "GBP";
}

export function allSoldOut(product: any): boolean {
  const variants = getActiveVariants(product);
  return variants.length > 0 ? variants.every((v: any) => isSoldOut(product, v)) : isSoldOut(product, null);
}

export function ProductCard({ product, words, eager, hearts }: { product: any; words: KitSection; eager?: boolean; hearts?: boolean }) {
  const getStoreLink = useStoreLink();
  const currency = useCurrency();
  const { price, wasPrice } = getCardPrice(product);
  const image = getProductCardImageSrc(product.image_urls ?? product.images ?? []);
  const sale = Boolean(wasPrice && wasPrice > price);

  return (
    <li className="card">
      <Link href={getStoreLink(productPath(product))}>
        <span className="photo">{image ? <img src={image} alt="" loading={eager ? undefined : "lazy"} decoding="async" /> : null}</span>
        <h2>{product.name}</h2>
        <p className="price">
          {sale ? (
            <>
              <s>
                <span className="sr">{str(words.wasLabel)} </span>
                {formatPrice(wasPrice as number, currency)}
              </s>{" "}
              <span className="sr">{str(words.nowLabel)} </span>
            </>
          ) : null}
          <span>{formatPrice(price, currency)}</span>
          {allSoldOut(product) ? <span className="sold">{str(words.soldOutLabel)}</span> : null}
        </p>
      </Link>
      {hearts ? <WishlistButton productId={product.id} variant="overlay" className="heart" /> : null}
    </li>
  );
}
