"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { ProductRatingSummary } from "@/components/themes/shared/ProductReviewsSlot";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import QuickAdd from "./QuickAdd";
import { isColourGroup, optionGroups } from "./options";
import { swatchColour } from "./swatches";
import FitPhoto from "./FitPhoto";

/** The collection a card sits under, shown as a small line above the name. */
export function lineName(product: any, categories: any[]): string {
  if (product.categories?.name) return product.categories.name;
  const id = product.category_id ?? product.product_categories?.[0]?.category_id;
  return categories.find((c: any) => c.id === id)?.name ?? "";
}

/** `fit`: the frame is wider than the photos (collection, search, related products). */
export default function ProductCard({ product, fit, topRight }: { product: any; fit?: boolean; topRight?: React.ReactNode }) {
  const { currency, categories, reviewsEnabled, reviewSummaries } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const price = getCardPrice(product);
  const onSale = Boolean(price.wasPrice && price.wasPrice > price.price);
  const badge = onSale ? str(words.saleLabel, "Sale") : product.new_arrival ? str(words.newLabel, "New") : "";
  const images = product.image_urls ?? product.images ?? [];
  const second = typeof images[1] === "string" ? images[1] : "";
  const colours = optionGroups(product)
    .filter((g) => isColourGroup(g.name))
    .flatMap((g) => g.values)
    .map((v) => ({ name: v.value, dot: swatchColour(v.value, words.swatches, product.custom_content?.swatches) }))
    .filter((c) => c.dot);
  const line = lineName(product, categories);
  const href = getStoreLink(productPath(product));

  return (
    <article className="rv-card">
      <div className={fit ? "rv-card-photo rv-fit" : "rv-card-photo"}>
        <Link href={href} tabIndex={-1} aria-hidden="true">
          {fit ? (
            <FitPhoto src={getProductCardImageSrc(images)} alt="" />
          ) : (
            <img src={getProductCardImageSrc(images)} alt="" loading="lazy" />
          )}
          {second ? <FitPhoto src={second} alt="" className="rv-card-second" /> : null}
        </Link>
        {badge ? <span className="rv-badge">{badge}</span> : null}
        {topRight}
        <QuickAdd product={product} />
      </div>
      {line ? <p className="rv-card-line">{line}</p> : null}
      <h3 className="rv-card-name">
        <Link href={href}>{product.name}</Link>
      </h3>
      <p className="rv-card-price">
        {formatPrice(price.price, currency)}
        {onSale ? <s>{formatPrice(price.wasPrice as number, currency)}</s> : null}
      </p>
      <ProductRatingSummary
        enabled={reviewsEnabled}
        summary={reviewSummaries[product.id]}
        compact
      />
      {colours.length > 0 ? (
        <ul className="rv-dots" aria-label={colours.map((c) => c.name).join(", ")}>
          {colours.slice(0, 5).map((c) => (
            <li key={c.name} style={{ background: c.dot }} />
          ))}
        </ul>
      ) : null}
    </article>
  );
}
