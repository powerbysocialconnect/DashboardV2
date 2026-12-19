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

/** The collection a card sits under, shown as a small line above the name. */
export function lineName(product: any, categories: any[]): string {
  if (product.categories?.name) return product.categories.name;
  const id = product.category_id ?? product.product_categories?.[0]?.category_id;
  return categories.find((c: any) => c.id === id)?.name ?? "";
}

export default function ProductCard({ product }: { product: any }) {
  const { currency, reviewsEnabled, reviewSummaries } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const price = getCardPrice(product);
  const onSale = Boolean(price.wasPrice && price.wasPrice > price.price);
  const badge = onSale ? str(words.saleLabel, "Sale") : product.new_arrival ? str(words.newLabel, "New") : "";
  const images = product.image_urls ?? product.images ?? [];
  const colours = optionGroups(product)
    .filter((g) => isColourGroup(g.name))
    .flatMap((g) => g.values)
    .map((v) => ({ name: v.value, dot: swatchColour(v.value, words.swatches, product.custom_content?.swatches) }))
    .filter((c) => c.dot);
  const href = getStoreLink(productPath(product));

  return (
    <article className="pg-card">
      <div className="pg-card-photo">
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <img src={getProductCardImageSrc(images)} alt="" loading="lazy" />
        </Link>
        {badge ? <span className="pg-badge">{badge}</span> : null}
        <QuickAdd product={product} />
      </div>
      <h3 className="pg-card-name">
        <Link href={href}>{product.name}</Link>
      </h3>
      <p className="pg-card-price">
        {formatPrice(price.price, currency)}
        {onSale ? <s>{formatPrice(price.wasPrice as number, currency)}</s> : null}
      </p>
      <ProductRatingSummary
        enabled={reviewsEnabled}
        summary={reviewSummaries[product.id]}
        compact
      />
      {colours.length > 0 ? (
        <ul className="pg-dots" aria-label={colours.map((c) => c.name).join(", ")}>
          {colours.slice(0, 5).map((c) => (
            <li key={c.name} style={{ background: c.dot }} />
          ))}
        </ul>
      ) : null}
    </article>
  );
}
