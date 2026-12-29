"use client";

/** The saved items page, with an empty state. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import ProductCard from "./ProductCard";

export default function WishlistView({ products, ready }: PageViewData["wishlist"]) {
  const { isPreview, store } = useStorefront();
  const getStoreLink = useStoreLink();
  const w = useKitSection("wishlist_words");
  const cards = useKitSection("product_cards");
  const wishlist = useWishlist(store?.id ?? null);
  const shown = products.filter((p: any) => wishlist.has(p.id));

  return (
    <div className="wrap listing" data-editor-section={isPreview ? "wishlist_words" : undefined}>
      <h1 {...editable(isPreview, "title")}>{str(w.title)}</h1>
      {!ready ? null : shown.length ? (
        <div className="grid4">
          {shown.map((product: any) => (
            <div className="saved" key={product.id}>
              <ProductCard product={product} />
              <button type="button" className="ul" onClick={() => wishlist.remove(product.id)}>
                {str(cards.removeSavedLabel)}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">
          <p {...editable(isPreview, "emptyText")}>{str(w.emptyText)}</p>
          <Link className="btn fill" href={getStoreLink("/collections/all")}>
            <span {...editable(isPreview, "emptyButton")}>{str(w.emptyButton)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
