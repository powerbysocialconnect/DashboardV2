"use client";

import React from "react";
import Link from "next/link";
import { getCardPrice, isProductSoldOut, resolveImage } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { StorefrontCardRating } from "@/components/themes/shared/StorefrontCardRating";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";

export default function ProductCard({
  product,
  soldOutLabel,
  inShelf = false,
}: {
  product: any;
  soldOutLabel?: string;
  /** In a home shelf a click opens the shelf's own settings. */
  inShelf?: boolean;
}) {
  const { currency, isPreview } = useStorefront();
  const h = useKitSection("header");
  const cardCfg = useKitSection("product_card");
  const getStoreLink = useStoreLink();

  const img = resolveImage(product);
  const rawGallery = Array.isArray(product?.image_urls)
    ? product.image_urls
    : Array.isArray(product?.images)
      ? product.images
      : [];
  const secondImg =
    cardCfg.showSecondPhoto === true
      ? rawGallery.find((u: unknown) => typeof u === "string" && u.trim() && u !== img) || ""
      : "";
  const soldOut = isProductSoldOut(product);
  const showSoldOut = cardCfg.showSoldOut !== false;
  const badgeText = (soldOutLabel !== undefined ? soldOutLabel : str(cardCfg.soldOutLabel)).trim();
  const showPrice = cardCfg.showPrice !== false;
  const shape = str(cardCfg.imageShape, "square");
  const priceInfo = getCardPrice(product, new Date());
  const priceText = formatPrice(priceInfo.price, currency);
  const href = getStoreLink(productPath(product));

  return (
    <article className="lc-card" data-shape={shape} data-editor-section={isPreview && !inShelf ? "product_card" : undefined}>
      <div className="lc-card-media">
        <Link href={href} aria-label={product.name}>
          {img ? <img src={img} alt={product.name} loading="lazy" decoding="async" className="lc-card-img-primary" /> : null}
          {secondImg ? (
            <img src={secondImg} alt="" loading="lazy" decoding="async" className="lc-card-img-secondary" aria-hidden="true" />
          ) : null}
        </Link>
        {soldOut && showSoldOut && badgeText ? <span className="lc-badge">{badgeText}</span> : null}
        {h.showWishlist !== false ? (
          <WishlistButton productId={product.id} variant="overlay" className="lc-card-wish" />
        ) : null}
      </div>
      <Link href={href} className="lc-card-name">
        {product.name}
      </Link>
      {showPrice ? <span className="lc-card-price">{priceText}</span> : null}
      <StorefrontCardRating productId={product.id} />
    </article>
  );
}
