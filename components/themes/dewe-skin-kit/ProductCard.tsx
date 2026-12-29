"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { dewePrice } from "./price";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { bagLine, needsChoice, soldOut, useAddToBag } from "./shared";

export default function ProductCard({ product, image }: { product: any; image?: string }) {
  const { currency, store, wishlistEnabled } = useStorefront();
  const wishlist = useWishlist(store?.id ?? null);
  const saved = wishlist.has(product.id);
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
      <p>{dewePrice(getCardPrice(product).price, currency)}</p>
      {wishlistEnabled !== false ? (
        <button type="button" className="card-save" aria-pressed={saved} aria-label={`${str(saved ? words.removeLabel : words.saveLabel)}: ${product.name}`} onClick={() => wishlist.toggle(product.id)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20 4.9 12.8a4.5 4.5 0 0 1 6.4-6.4l.7.7.7-.7a4.5 4.5 0 0 1 6.4 6.4Z" />
          </svg>
        </button>
      ) : null}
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
