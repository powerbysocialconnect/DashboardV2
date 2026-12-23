"use client";

import React from "react";
import Link from "next/link";
import { getCardPrice, isProductSoldOut, resolveImage } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { StorefrontCardRating } from "@/components/themes/shared/StorefrontCardRating";
import { useKitSection } from "@/components/themes/shop-kit/shared";

export default function ProductCard({
  product,
  soldOutLabel = "Sold out",
}: {
  product: any;
  soldOutLabel?: string;
}) {
  const { currency } = useStorefront();
  const h = useKitSection("header");
  const getStoreLink = useStoreLink();

  const img = resolveImage(product);
  const soldOut = isProductSoldOut(product);
  const priceInfo = getCardPrice(product, new Date());
  const priceText = formatPrice(priceInfo.price, currency);
  const href = getStoreLink(productPath(product));

  return (
    <article className="lc-card">
      <div className="lc-card-media">
        <Link href={href} aria-label={product.name}>
          {img ? <img src={img} alt={product.name} loading="lazy" decoding="async" /> : null}
        </Link>
        {soldOut ? <span className="lc-badge">{soldOutLabel}</span> : null}
        {h.showWishlist !== false ? (
          <WishlistButton productId={product.id} variant="overlay" className="lc-card-wish" />
        ) : null}
      </div>
      <Link href={href} className="lc-card-name">
        {product.name}
      </Link>
      <span className="lc-card-price">{priceText}</span>
      <StorefrontCardRating productId={product.id} />
    </article>
  );
}
