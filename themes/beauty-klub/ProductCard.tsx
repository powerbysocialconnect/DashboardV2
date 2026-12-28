"use client";

import React from "react";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { getCardPrice, resolveImage, valuesInOrder } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { ProductRatingSummary } from "@/components/themes/shared/ProductReviewsSlot";
import { Icon, bkMoney, categoryName, csv, list, str, useBkSection } from "./shared";

export type CardStyle = "dots" | "sizes" | "plain";

/** Heart toggle shared by the card and the product page. */
export function SaveButton({
  productId,
  label,
  className,
  inline = false,
}: {
  productId: string;
  label: string;
  className?: string;
  inline?: boolean;
}) {
  const { store, wishlistEnabled } = useStorefront();
  const wishlist = useWishlist(store?.id ?? null);
  if (!wishlistEnabled || !productId) return null;
  const saved = wishlist.has(productId);
  const visibleLabel = saved ? "Saved to wishlist" : "Save to wishlist";
  const ariaLabel = inline
    ? saved
      ? "Saved to wishlist, remove from wishlist"
      : "Save to wishlist"
    : label;
  return (
    <button
      type="button"
      className={`${inline ? "bk-buy-wish" : "bk-icon-button bk-wish"}${className ? ` ${className}` : ""}`}
      data-saved={saved ? "true" : "false"}
      aria-pressed={saved}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        wishlist.toggle(productId);
      }}
    >
      <Icon name="heart" />
      {inline ? <span>{visibleLabel}</span> : null}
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

/** Real option values of the product's first option group (e.g. its sizes). */
function productOptionValues(product: any): string[] {
  const groups = Array.isArray(product?.product_option_groups) ? product.product_option_groups.slice() : [];
  groups.sort((a: any, b: any) => (a?.position || 0) - (b?.position || 0));
  return valuesInOrder<any>(groups[0]?.product_option_values)
    .map((v) => str(v?.value).trim())
    .filter(Boolean)
    .slice(0, 4);
}

/**
 * The one product-card snippet: colour dots, size pills or plain.
 * Size pills show the product's own option values; the card setting is only a
 * fallback the merchant opts into (empty by default), so nothing is invented.
 */
export function ProductCard({ product, cardStyle }: { product: any; cardStyle: CardStyle }) {
  const { currency, categories, reviewsEnabled, reviewSummaries } = useStorefront();
  const getStoreLink = useStoreLink();
  const card = useCardSettings();
  const href = getStoreLink(productPath(product));
  const image = resolveImage(product);
  const { price, wasPrice } = getCardPrice(product);
  const kind = card.showKind ? categoryName(product, categories) : "";
  const saveLabel = [card.saveLabel, product.name].filter(Boolean).join(" ");
  const ownSizes = productOptionValues(product);
  const sizes = ownSizes.length > 0 ? ownSizes : card.sizes;

  return (
    <article className="bk-product-card" data-style={cardStyle}>
      <div className="bk-tile">
        <Link href={href}>
          {image ? (
            <img loading="lazy" src={image} alt={product.name} />
          ) : (
            <span className="bk-no-photo" aria-hidden="true">
              <ShoppingBag />
            </span>
          )}
        </Link>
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
      {cardStyle === "sizes" && sizes.length > 0 ? (
        <span className="bk-pills">
          {sizes.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </span>
      ) : null}
      {kind ? <p className="bk-kind">{kind}</p> : <p className="bk-kind bk-kind-empty" aria-hidden="true" />}
      <div className="bk-card-details">
        <Link href={href}>{product.name}</Link>
        <b>
          {bkMoney(price, currency, card.hideZeroDecimals)}
          {wasPrice !== null ? <s className="bk-was">{bkMoney(wasPrice, currency, card.hideZeroDecimals)}</s> : null}
        </b>
      </div>
      <ProductRatingSummary
        enabled={reviewsEnabled}
        summary={reviewSummaries[product.id]}
        compact
      />
    </article>
  );
}
