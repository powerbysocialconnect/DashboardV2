"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { ProductRatingSummary } from "@/components/themes/shared/ProductReviewsSlot";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";

export default function ProductCard({ product }: { product: any }) {
  const { currency, reviewsEnabled, reviewSummaries } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const price = getCardPrice(product);
  const onSale = Boolean(price.wasPrice && price.wasPrice > price.price);
  const badge = onSale ? str(words.saleLabel, "Sale") : "";
  const image = product.card_image || getProductCardImageSrc(product.image_urls ?? product.images);
  const href = getStoreLink(productPath(product));
  const colourLabel = str(product.custom_content?.colour_label);

  return (
    <article className="kl-card">
      <div className="kl-card-media">
        <WishlistButton productId={product.id} variant="overlay" className="kl-card-wish" />
        {badge ? <span className="kl-card-badge">{badge}</span> : null}
        <Link href={href} aria-label={product.name}>
          <img src={image} alt={product.name} loading="lazy" />
        </Link>
      </div>
      <Link href={href}>
        <h3 className="kl-card-title">{product.name}</h3>
        <p className="kl-card-meta">
          {colourLabel ? `${colourLabel} / ` : ""}
          {onSale ? <s>{formatPrice(price.wasPrice as number, currency)}</s> : null}
          {formatPrice(price.price, currency)}
        </p>
      </Link>
      <ProductRatingSummary enabled={reviewsEnabled} summary={reviewSummaries[product.id]} compact />
    </article>
  );
}
