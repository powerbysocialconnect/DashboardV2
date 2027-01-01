"use client";

/** One product: square photo (second photo on hover), name, price and a save heart. */
import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { buildProductGallery, getCardPrice } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { HeartIcon } from "./icons";
import { soldOut } from "./shared";

export default function ProductCard({ product, secondPhoto = true, children }: { product: any; secondPhoto?: boolean; children?: React.ReactNode }) {
  const { currency, store, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const wishlist = useWishlist(store?.id ?? null);
  const gallery: string[] = buildProductGallery(product, null).filter(Boolean);
  const { price, compareAt } = getCardPrice(product) as { price: number; compareAt?: number | null };
  const saved = wishlist.has(product.id);
  return (
    <article className="cs-card">
      <Link href={getStoreLink(productPath(product))}>
        <span className={`cs-card-media${secondPhoto && gallery[1] ? " has-second" : ""}`}>
          {gallery[0] ? <img src={gallery[0]} alt={product.name} loading="lazy" /> : null}
          {secondPhoto && gallery[1] ? <img className="cs-card-second" src={gallery[1]} alt="" loading="lazy" /> : null}
        </span>
        <span className="cs-card-info">
          <span className="cs-card-name">{product.name}</span>
          <span className="cs-card-price">
            {formatPrice(price, currency)}
            {compareAt && compareAt > price ? <s>{formatPrice(compareAt, currency)}</s> : null}
          </span>
          {soldOut(product) ? <span className="cs-card-note">{str(words.soldOutLabel)}</span> : null}
        </span>
      </Link>
      {wishlistEnabled !== false ? (
        <button type="button" className="cs-card-heart" aria-pressed={saved} aria-label={`${str(saved ? words.savedLabel : words.saveLabel)}: ${product.name}`} onClick={() => wishlist.toggle(product.id)}>
          <HeartIcon stroke={1.5} />
        </button>
      ) : null}
      {children}
    </article>
  );
}
