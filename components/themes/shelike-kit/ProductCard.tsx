"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import { isColourGroup, optionGroups } from "@/components/themes/repvale-kit/options";
import { dotColour } from "./dots";
import { salePercent } from "./pick";
import { Icon } from "./icons";

/** A product card: tag, photo, save heart, name, price and the colour dot. */
export default function ProductCard({ product }: { product: any }) {
  const { currency, store, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const wishlist = useWishlist(store?.id ?? null);
  const price = getCardPrice(product);
  const percent = salePercent(price.price, price.wasPrice);
  const tag = percent > 0 ? `\u2212${percent}%` : product.new_arrival ? str(words.newLabel, "NEW") : "";
  const group = optionGroups(product).find((g) => isColourGroup(g.name));
  const first = group?.values[0];
  const dot = first ? dotColour(first.value, words.swatches, product.custom_content?.swatches) : "";
  const image = product.card_image || getProductCardImageSrc(product.image_urls ?? product.images);
  const href = getStoreLink(productPath(product));
  const saved = wishlist.has(product.id);
  const saveLabel = str(words.saveLabel, "Save");
  const removeLabel = str(words.removeLabel, "Remove");
  const toWishlist = str(words.toWishlistLabel, "to wishlist");
  const fromWishlist = str(words.fromWishlistLabel, "from wishlist");

  return (
    <article className="card">
      {tag ? <span className={percent > 0 ? "tag tag--sale" : "tag"}>{tag}</span> : null}
      <Link className="card__img" href={href} aria-label={product.name}>
        <img src={image} alt="" loading="lazy" />
      </Link>
      {wishlistEnabled !== false ? (
        <button
          className="heart"
          type="button"
          aria-pressed={saved}
          aria-label={saved ? `${removeLabel} ${product.name} ${fromWishlist}` : `${saveLabel} ${product.name} ${toWishlist}`}
          onClick={() => wishlist.toggle(product.id)}
        >
          <Icon name="heart" />
        </button>
      ) : null}
      <Link className="card__body" href={href}>
        <span className="card__n">{product.name}</span>
        <span className={percent > 0 ? "card__p sale" : "card__p"}>
          <b>{formatPrice(price.price, currency)}</b>
          {percent > 0 ? <s>{formatPrice(price.wasPrice as number, currency)}</s> : null}
        </span>
        {dot ? <span className="dot" style={{ background: dot }} title={first?.value} /> : null}
      </Link>
    </article>
  );
}
