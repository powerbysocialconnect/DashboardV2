"use client";

/** The saved items page, with an empty state. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import ProductCard from "./ProductCard";
import { productPath } from "@/lib/products/handle";
import { cartLine, needsChoice, soldOut, useAddToCart } from "./shared";

export default function WishlistView({ products, ready }: PageViewData["wishlist"]) {
  const { isPreview, store } = useStorefront();
  const getStoreLink = useStoreLink();
  const w = useKitSection("wishlist_words");
  const wishlist = useWishlist(store?.id ?? null);
  const add = useAddToCart();
  const shown = products.filter((p: any) => wishlist.has(p.id));

  return (
    <div className="cs-wrap cs-listing" data-editor-section={isPreview ? "wishlist_words" : undefined}>
      <h1 {...editable(isPreview, "title")}>{str(w.title)}</h1>
      {!ready ? null : shown.length ? (
        <div className="cs-grid4">
          {shown.map((product: any) => (
            <div key={product.id}>
              <ProductCard product={product} />
              <div className="cs-saved-actions">
                {soldOut(product) ? (
                  <button type="button" className="cs-btn" disabled>
                    {str(w.soldOutLabel)}
                  </button>
                ) : needsChoice(product) ? (
                  <Link className="cs-btn" href={getStoreLink(productPath(product))}>
                    {str(w.chooseLabel)}
                  </Link>
                ) : (
                  <button type="button" className="cs-btn" onClick={() => add(cartLine(product, product.product_variants?.[0] ?? null))}>
                    {str(w.addLabel)}
                  </button>
                )}
                <button type="button" className="cs-btn cs-btn-outline" onClick={() => wishlist.remove(product.id)}>
                  {str(w.removeLabel)}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="cs-none">
          <p {...editable(isPreview, "emptyText")}>{str(w.emptyText)}</p>
          <Link className="cs-btn" href={getStoreLink("/collections/all")}>
            <span {...editable(isPreview, "emptyButton")}>{str(w.emptyButton)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
