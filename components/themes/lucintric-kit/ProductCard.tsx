"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { ProductRatingSummary } from "@/components/themes/shared/ProductReviewsSlot";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import QuickAdd from "./QuickAdd";
import { isColourGroup, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { dotColour } from "./dots";

/** A photo with quick add, then the name, price and colour dots. */
export default function ProductCard({ product }: { product: any }) {
  const { currency, reviewsEnabled, reviewSummaries } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const [picked, setPicked] = useState<string | null>(null);
  const price = getCardPrice(product);
  const onSale = Boolean(price.wasPrice && price.wasPrice > price.price);
  const badge = onSale ? str(words.saleLabel, "Sale") : "";
  const group = optionGroups(product).find((g) => isColourGroup(g.name));
  const colours = (group?.values ?? [])
    .map((v) => ({ id: v.id, name: v.value, dot: dotColour(v.value, words.swatches, product.custom_content?.swatches) }))
    .filter((c) => c.dot);
  // A colour with its own photo shows it when picked.
  const own = group && picked ? variantsWith(product, { [group.id]: picked }).find((v: any) => v.image_url)?.image_url : "";
  const image = own || product.card_image || getProductCardImageSrc(product.image_urls ?? product.images);
  const href = getStoreLink(productPath(product));

  return (
    <article className="lc-card">
      <div className="lc-card-photo">
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <img src={image} alt="" loading="lazy" />
        </Link>
        {badge ? <span className="lc-badge">{badge}</span> : null}
        <QuickAdd product={product} />
      </div>
      <div className="lc-card-copy">
        <h2>
          <Link href={href}>{product.name}</Link>
        </h2>
        <p>
          {onSale ? <s>{formatPrice(price.wasPrice as number, currency)}</s> : null}
          {formatPrice(price.price, currency)}
        </p>
      </div>
      {colours.length > 0 ? (
        <div className="lc-swatches" role="group" aria-label={`${group?.name}: ${product.name}`}>
          {colours.slice(0, 3).map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={c.name}
              aria-pressed={(picked ?? colours[0].id) === c.id}
              style={{ "--lc-dot": c.dot } as React.CSSProperties}
              onClick={() => setPicked(c.id)}
            />
          ))}
          {colours.length > 3 ? (
            <Link href={href} aria-label={`${product.name}: ${colours.length} colours`}>
              +{colours.length - 3}
            </Link>
          ) : null}
        </div>
      ) : null}
      <ProductRatingSummary
        enabled={reviewsEnabled}
        summary={reviewSummaries[product.id]}
        compact
      />
    </article>
  );
}
