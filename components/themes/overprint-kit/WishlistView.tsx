"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, str, useKitSection } from "@/components/themes/shop-kit/shared";
import Icon from "./icons";
import OverprintProductCard from "./ProductCard";
import { LogoStrip } from "./sections";

export default function OverprintWishlistView({ products, ready }: PageViewData["wishlist"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const words = useKitSection("wishlist_page");
  const page = useKitSection("collection_page");
  const logos = useKitSection("overprint_logos");
  const count = products.length;
  const buttonLabel = str(words.emptyButton, "Shop New Drops");

  return (
    <div data-pc-wishlist-page>
      <section className="op-wish-page" data-editor-section={isPreview ? "wishlist_page" : undefined}>
        <div className="op-wrap">
          <nav className="op-breadcrumb" aria-label="Breadcrumb">
            <Link href={getStoreLink("/")}>{str(page.homeLabel, "Home")}</Link>
            <span className="op-breadcrumb__sep" aria-hidden="true">
              /
            </span>
            <span aria-current="page">{t.wishlist || "Wishlist"}</span>
          </nav>
          <div className="op-wish-page__head">
            <h1 className="op-heading-outline" {...editable(isPreview, "title")}>
              {str(words.title, "YOUR WISHLIST")}
            </h1>
            {ready && count > 0 ? (
              <p className="op-wish-page__count" aria-live="polite">
                {(count === 1 ? str(words.countOne, "{count} saved item") : str(words.countMany, "{count} saved items")).replace("{count}", String(count))}
              </p>
            ) : null}
          </div>
          {!ready ? (
            <div className="op-wish-loading" aria-busy="true" />
          ) : count === 0 ? (
            <div className="op-wish-empty">
              <img src="/themes/overprint/empty/empty-wishlist.svg" alt="" width={174} height={152} className="op-wish-empty__art" />
              <h2 className="op-wish-empty__title" {...editable(isPreview, "emptyTitle")}>
                {str(words.emptyTitle, "Nothing saved yet")}
              </h2>
              <p className="op-wish-empty__copy" {...editable(isPreview, "emptyText")}>
                {str(words.emptyText, "Save a piece to find it here later.")}
              </p>
              {buttonLabel ? (
                <Link href={kitHref(words.emptyLink || "/collections/all", getStoreLink)} className="op-btn-stamp">
                  <span {...editable(isPreview, "emptyButton")}>{buttonLabel}</span>
                  <Icon name="right" className="op-btn-arrow" />
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="op-wish-grid">
              {products.map((product: any) => (
                <OverprintProductCard key={product.id} product={product} wishCard />
              ))}
            </div>
          )}
        </div>
      </section>
      <LogoStrip s={logos} marked />
    </div>
  );
}
