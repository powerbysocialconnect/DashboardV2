"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { ProductRatingSummary } from "@/components/themes/shared/ProductReviewsSlot";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getActiveVariants, getCardPrice, getProductCardImageSrc, isSoldOut } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import Icon from "./icons";
import WishButton from "./WishButton";
import { isColourGroup, optionGroups } from "./options";
import { swatchColour } from "./swatches";

export default function OverprintProductCard({ product, wishCard = false }: { product: any; wishCard?: boolean }) {
  const { currency, reviewsEnabled, reviewSummaries } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const price = getCardPrice(product);
  const onSale = Boolean(price.wasPrice && price.wasPrice > price.price);
  const variants = getActiveVariants(product);
  const soldOut = variants.length > 0 ? variants.every((v: any) => isSoldOut(product, v)) : isSoldOut(product);
  const badge = soldOut ? str(words.soldOutLabel, "Sold out") : onSale ? str(words.saleLabel, "Sale") : "";
  const photos: unknown[] = product.image_urls ?? product.images ?? [];
  const front = product.card_image || getProductCardImageSrc(photos);
  const second = typeof photos[1] === "string" ? photos[1] : "";
  const back = str(product.custom_content?.back_image) || second;
  const href = getStoreLink(productPath(product));
  const view = str(words.hoverCtaLabel, "View product");
  const dots = optionGroups(product)
    .filter((g) => isColourGroup(g.name))
    .flatMap((g) => g.values)
    .map((v) => swatchColour(v.value, words.swatches, product.custom_content?.swatches))
    .filter(Boolean)
    .slice(0, 5);

  return (
    <article className={`op-product-card${wishCard ? " op-wish-card" : ""}${back ? " has-back" : ""}${product.custom_content?.small ? " is-small-item" : ""}`}>
      <div className="op-product-card__media">
        {badge ? <span className="op-sale-badge">{badge}</span> : null}
        <WishButton product={product} className="op-wish-btn" />
        <Link href={href} className="op-product-card__img-link" tabIndex={-1} aria-hidden="true">
          <img className="op-product-card__img op-product-card__img--front" src={front} alt="" loading="lazy" />
          {back ? <img className="op-product-card__img op-product-card__img--back" src={back} alt="" loading="lazy" /> : null}
        </Link>
        {wishCard ? null : (
          <Link href={href} className="op-product-card__hover-cta" tabIndex={-1} aria-hidden="true">
            <span>{view}</span>
            <Icon name="right" />
          </Link>
        )}
      </div>
      <div className="op-product-card__info">
        <h3 className="op-product-card__title">
          <Link href={href}>{product.name}</Link>
        </h3>
        <div className="op-product-card__price">
          <span>{formatPrice(price.price, currency)}</span>
          {onSale ? <s className="op-product-card__compare">{formatPrice(price.wasPrice as number, currency)}</s> : null}
        </div>
        <ProductRatingSummary enabled={reviewsEnabled} summary={reviewSummaries?.[product.id]} compact />
        {dots.length > 0 && !wishCard ? (
          <div className="op-product-card__dots" aria-hidden="true">
            {dots.map((hex, i) => (
              <span key={`${hex}-${i}`} className="op-swatch-dot" style={{ background: hex }} />
            ))}
          </div>
        ) : null}
      </div>
      {wishCard ? (
        <Link href={href} className="op-btn-stamp op-wish-card__cta" aria-label={`${view}: ${product.name}`}>
          <span>{view}</span>
          <Icon name="right" className="op-btn-arrow" />
        </Link>
      ) : null}
    </article>
  );
}
