"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import ZureaProductCard from "./ProductCard";

export default function ZureaWishlistView({ products, ready }: PageViewData["wishlist"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const words = useKitSection("wishlist_page");
  const count = products.length;

  return (
    <div data-pc-wishlist-page>
      <EditorSectionMarker sectionId="wishlist_page" isPreview={isPreview} section={words}><section className="zu-collection-section">
        <div className="zu-container zu-page-container">
          <nav className="zu-breadcrumb" aria-label="Breadcrumb">
            <Link href={getStoreLink("/")}>Home</Link>
            <span className="zu-sep" aria-hidden="true">/</span>
            <span aria-current="page">{t.wishlist || "Wishlist"}</span>
          </nav>

          <div className="zu-collection-head">
            <h1 className="zu-cart-heading" {...editable(isPreview, "title")}>
              {str(words.title, "YOUR WISHLIST")}
            </h1>
            {ready && count > 0 ? (
              <span className="zu-collection-count" aria-live="polite">
                {(count === 1 ? str(words.countOne, "{count} saved item") : str(words.countMany, "{count} saved items")).replace("{count}", String(count))}
              </span>
            ) : null}
          </div>

          {!ready ? (
            <div className="zu-empty-filter-msg" aria-busy="true">
              <p>Loading saved items...</p>
            </div>
          ) : count === 0 ? (
            <div className="zu-empty-filter-msg">
              <p className="zu-cart-empty-title" {...editable(isPreview, "emptyTitle")}>
                {str(words.emptyTitle, "Nothing saved yet.")}
              </p>
              <p {...editable(isPreview, "emptyText")}>{str(words.emptyText, "Save items you like to find them here later.")}</p>
              <Link className="zu-btn-primary" href={kitHref(words.emptyLink || "/collections/all", getStoreLink)}>
                {str(words.emptyButton, "Shop all")}
              </Link>
            </div>
          ) : (
            <div className="zu-product-grid zu-product-grid--wide">
              {products.map((product: any) => (
                <ZureaProductCard key={product.id} product={product} showWishlistOverride />
              ))}
            </div>
          )}
        </div>
      </section></EditorSectionMarker>
    </div>
  );
}
