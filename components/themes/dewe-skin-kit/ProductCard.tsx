"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { formatPrice } from "@/lib/currency";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { bagLine, needsChoice, soldOut, useAddToBag } from "./shared";

export default function ProductCard({ product, image }: { product: any; image?: string }) {
  const { currency } = useStorefront();
  const words = useKitSection("product_cards");
  const getStoreLink = useStoreLink();
  const add = useAddToBag();
  const href = getStoreLink(productPath(product));
  const variant = product.product_variants?.length === 1 ? product.product_variants[0] : null;

  return (
    <article className="card">
      <Link href={href}>
        <img src={image || product.card_image || getProductCardImageSrc(product.image_urls ?? product.images)} alt={product.name} />
        <h3>{product.name}</h3>
      </Link>
      <p>{formatPrice(getCardPrice(product).price, currency)}</p>
      {soldOut(product) ? (
        <button type="button" className="btn" disabled>{str(words.soldOutLabel)}</button>
      ) : needsChoice(product) ? (
        <Link className="btn" href={href}>{str(words.chooseLabel)}</Link>
      ) : (
        <button type="button" className="btn" onClick={() => add(bagLine(product, variant))}>{str(words.addLabel)}</button>
      )}
    </article>
  );
}
