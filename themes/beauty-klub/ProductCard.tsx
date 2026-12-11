"use client";

import React from "react";
import Link from "next/link";
import { resolveImage, resolvePrice } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { Icon, bkMoney, categoryName, csv, list, str, useBkSection } from "./shared";

export type CardStyle = "dots" | "sizes" | "plain";

/** Heart toggle shared by the card and the product page. */
export function SaveButton({ productId, label, className }: { productId: string; label: string; className?: string }) {
  const { store, wishlistEnabled } = useStorefront();
  const wishlist = useWishlist(store?.id ?? null);
  if (!wishlistEnabled || !productId) return null;
  const saved = wishlist.has(productId);
  return (
    <button
      type="button"
      className={`bk-icon-button bk-wish${className ? ` ${className}` : ""}`}
      aria-pressed={saved}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        wishlist.toggle(productId);
      }}
    >
      <Icon name="heart" />
    </button>
  );
}

/** Card-wide settings from the "Product Card" section. */
export function useCardSettings() {
  const card = useBkSection("bk_product_card");
  return {
    swatches: list<{ color?: string }>(card.swatches)
      .map((s) => str(s?.color))
      .filter(Boolean),
    sizes: csv(card.sizes),
    showKind: card.showKind !== false,
    hideZeroDecimals: card.hideZeroDecimals !== false,
    saveLabel: str(card.saveLabel),
    swatchesLabel: str(card.swatchesLabel),
  };
}

/** The one product-card snippet: colour dots, size pills or plain. */
export function ProductCard({ product, cardStyle }: { product: any; cardStyle: CardStyle }) {
  const { currency, categories } = useStorefront();
  const getStoreLink = useStoreLink();
  const card = useCardSettings();
  const href = getStoreLink(productPath(product));
  const image = resolveImage(product);
  const price = resolvePrice(product);
  const kind = card.showKind ? categoryName(product, categories) : "";
  const saveLabel = [card.saveLabel, product.name].filter(Boolean).join(" ");

  return (
    <article className="bk-product-card" data-style={cardStyle}>
      <div className="bk-tile">
        <Link href={href}>{image ? <img loading="lazy" src={image} alt={product.name} /> : null}</Link>
        <SaveButton productId={product.id} label={saveLabel} />
      </div>
      {cardStyle === "dots" && card.swatches.length > 0 ? (
        <span
          className="bk-swatches"
          role="img"
          aria-label={card.swatchesLabel.replace("{count}", String(card.swatches.length))}
        >
          {card.swatches.map((c, i) => (
            <i key={`${c}-${i}`} style={{ background: c }} />
          ))}
        </span>
      ) : null}
      {cardStyle === "sizes" && card.sizes.length > 0 ? (
        <span className="bk-pills">
          {card.sizes.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </span>
      ) : null}
      {kind ? <p className="bk-kind">{kind}</p> : <p className="bk-kind bk-kind-empty" aria-hidden="true" />}
      <div className="bk-card-details">
        <Link href={href}>{product.name}</Link>
        <b>{bkMoney(price, currency, card.hideZeroDecimals)}</b>
      </div>
    </article>
  );
}
