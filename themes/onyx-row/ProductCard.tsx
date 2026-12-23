"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import {
  buildProductGallery,
  isProductInStock,
  pickDefaultVariant,
  resolveCompareAtPrice,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { str, useSection } from "./parts";

export default function OxCard({ product }: { product: any }) {
  const { currency, store } = useStorefront();
  const getStoreLink = useStoreLink();
  const card = useSection("onyx_card");
  const variant = pickDefaultVariant(product);
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);
  const [first, second] = buildProductGallery(product);
  const money = store?.currency || currency;
  const soldOut = !isProductInStock(product);
  // Cleared words mean no badge.
  const soldOutWords = str(card.soldOutLabel, "Sold out").trim();
  const portrait = card.imageShape === "portrait";

  return (
    <article className="ox-card">
      <Link href={getStoreLink(productPath({ id: String(product.id), handle: product.handle || null }))}>
        <span className={portrait ? "ox-card__media is-portrait" : "ox-card__media"}>
          {first ? <img src={first} alt={product.name || ""} loading="lazy" /> : null}
          {card.showSecondPhoto === true && second ? <img className="is-second" src={second} alt="" loading="lazy" /> : null}
          {soldOut && soldOutWords && card.showSoldOut !== false ? <span className="ox-badge">{soldOutWords}</span> : null}
        </span>
        <span className="ox-card__name">{product.name}</span>
        {card.showPrice !== false ? (
          <span className="ox-card__price">
            {formatPrice(price, money)}
            {compareAt && compareAt > price ? <s>{formatPrice(compareAt, money)}</s> : null}
          </span>
        ) : null}
      </Link>
      <WishlistButton productId={String(product.id)} />
    </article>
  );
}

/** Which products a row shows: newest, one category, or the ones the owner chose. */
export function pickProducts(all: any[], section: Record<string, any>): any[] {
  const live = all.filter((p) => p && p.active !== false && p.is_active !== false);
  const limit = Math.max(1, Math.min(24, Number(section.limit) || 4));
  if (section.source === "manual") {
    const ids: string[] = Array.isArray(section.products)
      ? section.products.map((p: any) => String(typeof p === "object" ? p?.id : p))
      : [];
    const byId = new Map(live.map((p) => [String(p.id), p]));
    const chosen = ids.map((id) => byId.get(id)).filter(Boolean);
    // Hand-picked products that are all gone leave the shelf empty, never swapped for others.
    if (ids.some(Boolean)) return chosen as any[];
  }
  if (section.source === "category" && section.categoryId) {
    return live.filter((p) => String(p.category_id) === String(section.categoryId)).slice(0, limit);
  }
  return [...live]
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))
    .slice(0, limit);
}
