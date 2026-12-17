"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import ProductCard from "./ProductCard";

export default function WishlistView({ products, ready }: PageViewData["wishlist"]) {
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <section data-pc-wishlist-page className="kl-collection kl-wrap">
      <nav className="kl-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>Home</Link>
        <span>/</span>
        <span>{t.wishlist}</span>
      </nav>
      <div className="kl-page-head">
        <h1>{t.wishlist}</h1>
      </div>

      {!ready ? (
        <div aria-busy="true" data-pc-wishlist-loading style={{ minHeight: 160 }} />
      ) : products.length === 0 ? (
        <div style={{ padding: "32px 0" }}>
          <p className="kl-display" style={{ fontSize: 22, marginBottom: 8 }}>
            {t.wishlistEmptyTitle}
          </p>
          <p style={{ color: "var(--kl-muted)", marginBottom: 20 }}>{t.wishlistEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="kl-btn kl-btn--lime">
            Shop all
          </Link>
        </div>
      ) : (
        <div className="kl-grid-4">
          {products.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}
