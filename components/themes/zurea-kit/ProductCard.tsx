"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { getCardPrice, isSoldOut } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { buildCartItemPayload, optionGroups, productImage } from "./shared";
import Icon from "./icons";

export default function ZureaProductCard({
  product,
  showWishlistOverride,
}: {
  product: any;
  showWishlistOverride?: boolean;
}) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const header = useKitSection("header");
  const featured = useKitSection("zurea_featured_products");
  const cart = useCart();
  const { openCart } = useUI();
  const wishlist = useWishlist(ctx.store?.id ?? null);

  const showWishlist = !ctx.isSiteMode && ctx.wishlistEnabled !== false && (showWishlistOverride ?? header.showWishlist !== false);
  const href = getStoreLink(productPath(product));
  const img = productImage(product);
  const { price, wasPrice } = getCardPrice(product);
  const safeWas = typeof wasPrice === "number" ? wasPrice : 0; const hasCompare = safeWas > price;
  const hasOptions = optionGroups(product).length > 0;
  const activeVariants = (Array.isArray(product?.product_variants) ? product.product_variants : []).filter((v: any) => v && v.active !== false);
  const inStockVariants = activeVariants.filter((v: any) => Number(v.stock ?? 0) > 0);
  const soldOut = activeVariants.length > 0
    ? activeVariants.reduce((sum: number, v: any) => sum + Math.max(0, Number(v.stock ?? 0)), 0) <= 0
    : isSoldOut(product);
  const defaultVariant =
    inStockVariants.find((v: any) => v.is_default) ??
    inStockVariants[0] ??
    null;

  const isSaved = showWishlist && wishlist.has(String(product.id));
  const addLabel = str(featured.addToCartLabel, "Add To Cart");
  const outLabel = str(featured.outOfStockLabel, "Out Of Stock");
  const selectLabel = str(featured.selectOptionLabel, "Select Options");

  const handleAdd = () => {
    if (soldOut) return;
    if (hasOptions && (!defaultVariant || Number(defaultVariant.stock ?? 0) <= 0)) return;
    const item = buildCartItemPayload(product, defaultVariant, 1);
    cart.addItem(item);
    openCart();
  };

  return (
    <article className="zu-product-card">
      <div className="zu-product-card-media">
        <Link className="zu-product-card-img" href={href} aria-label={String(product.name ?? "")}>
          {img ? (
            <img src={img} alt={String(product.name ?? "")} width={210} height={210} />
          ) : (
            <span className="zu-product-card-placeholder" aria-hidden="true" />
          )}
        </Link>
        {showWishlist ? (
          <button
            type="button"
            className={`zu-card-wish${isSaved ? " is-saved" : ""}`}
            aria-pressed={isSaved}
            aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            onClick={() => wishlist.toggle(String(product.id))}
          >
            <Icon name={isSaved ? "heart-filled" : "heart"} size={16} />
          </button>
        ) : null}
      </div>

      <h3 className="zu-product-card-title">
        <Link href={href}>{String(product.name ?? "")}</Link>
      </h3>

      <p className="zu-product-card-price">
        <span>{formatPrice(price, ctx.currency)}</span>
        {hasCompare ? (
          <span className="zu-price-compare">
            <span className="zu-sr-only">Was </span>
            {formatPrice(safeWas, ctx.currency)}
          </span>
        ) : null}
      </p>

      {soldOut ? (
        <button type="button" className="zu-card-add-btn" disabled aria-disabled="true">
          {outLabel}
        </button>
      ) : hasOptions && !defaultVariant ? (
        <Link className="zu-card-add-btn" href={href}>
          {selectLabel}
        </Link>
      ) : (
        <button type="button" className="zu-card-add-btn" onClick={handleAdd} aria-label={`${addLabel}: ${product.name}`}>
          {addLabel}
        </button>
      )}
    </article>
  );
}

