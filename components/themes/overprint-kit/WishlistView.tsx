"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { productPath } from "@/lib/products/handle";
import OverprintProductCard from "./ProductCard";

export default function OverprintWishlistView({ products, ready }: PageViewData["wishlist"]) {
  const getStoreLink = useStoreLink();

  return (
    <section data-pc-wishlist-page className="op-wish-page">
      <div className="op-wrap">
        <nav className="op-breadcrumb" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>Home</Link>
          <span>/</span>
          <span aria-current="page">Wishlist</span>
        </nav>

        <h1 className="op-heading-outline">YOUR WISHLIST</h1>

        {!ready ? (
          <div aria-busy="true" style={{ minHeight: 180 }} />
        ) : products.length === 0 ? (
          <div className="op-wish-empty">
            <img src="/themes/overprint/empty/empty-wishlist.svg" alt="" width={174} height={152} className="op-wish-empty-art" />
            <h2 className="op-wish-empty-title">Nothing saved yet</h2>
            <p className="op-wish-empty-copy">Save a piece to find it here later.</p>
            <Link href={getStoreLink("/collections/all")} className="op-btn">
              <span>Shop New Drops</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <>
            <p className="op-wish-count">
              {products.length} saved {products.length === 1 ? "item" : "items"}
            </p>
            <div className="op-grid-4 op-wish-grid">
              {products.map((product: any) => (
                <OverprintProductCard
                  key={product.id}
                  product={product}
                  extraFooter={
                    <Link href={getStoreLink(productPath(product))} className="op-btn op-wish-cta">
                      <span>View product</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  }
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
