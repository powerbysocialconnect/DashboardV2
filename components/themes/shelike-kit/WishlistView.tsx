"use client";

/** The saved items page, with an empty state. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductCard from "./ProductCard";

export default function WishlistView({ products, ready }: PageViewData["wishlist"]) {
  const getStoreLink = useStoreLink();
  const w = useKitSection("wishlist_words");
  useStorefront();
  return (
    <div className="simple" style={{ maxWidth: 1264 }}>
      <h1>{str(w.title, "WISHLIST")}</h1>
      {!ready ? null : products.length ? (
        <div className="grid4 c20" style={{ paddingBottom: 56 }}>
          {products.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="empty" style={{ paddingTop: 8 }}>
          <div className="empty__a">
            <img src={str(w.emptyImage, "/themes/she-like/empty-states/empty-wishlist.svg")} alt="" style={{ width: 140, height: 122 }} />
          </div>
          <p>{str(w.emptyText, "Nothing saved yet.")}</p>
          <Link className="btn" href={getStoreLink("/collections/all")}>
            {str(w.emptyButton, "SHOP NEW IN")}
          </Link>
        </div>
      )}
    </div>
  );
}
