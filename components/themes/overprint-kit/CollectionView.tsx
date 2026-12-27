"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import OverprintProductCard from "./ProductCard";

export default function OverprintCollectionView({ products, title }: PageViewData["collection"]) {
  const getStoreLink = useStoreLink();
  const words = useKitSection("collection_page");
  const heading = title || str(words.title, "ALL DROPS");
  const countLabel =
    products.length === 1
      ? str(words.countOne, "{count} item").replace("{count}", "1")
      : str(words.countMany, "{count} items").replace("{count}", String(products.length));

  return (
    <section className="op-collection-page">
      <div className="op-wrap">
        <nav className="op-breadcrumb" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>{str(words.homeLabel, "Home")}</Link>
          <span>/</span>
          <span aria-current="page">{heading}</span>
        </nav>

        <div className="op-section-head">
          <h1 className="op-heading-outline">{heading}</h1>
          <span className="op-collection-count">{countLabel}</span>
        </div>

        {products.length === 0 ? (
          <p className="op-collection-empty">{str(words.emptyText, "No pieces match these filters.")}</p>
        ) : (
          <div className="op-grid-4">
            {products.map((product: any) => (
              <OverprintProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
