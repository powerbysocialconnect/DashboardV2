"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import OverprintProductCard from "./ProductCard";

export default function OverprintCollectionView({ products, title }: PageViewData["collection"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("collection_page");
  const count = products.length;
  const crumb = title || str(words.shopLabel, "All drops");

  return (
    <section className="op-wish-page op-collection-page" data-editor-section={isPreview ? "collection_page" : undefined}>
      <div className="op-wrap">
        <nav className="op-breadcrumb" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>{str(words.homeLabel, "Home")}</Link>
          <span className="op-breadcrumb__sep" aria-hidden="true">
            /
          </span>
          <span aria-current="page">{crumb}</span>
        </nav>
        <div className="op-wish-page__head">
          <h1 className="op-heading-outline" {...(title ? {} : editable(isPreview, "title"))}>
            {title || str(words.title, "ALL DROPS")}
          </h1>
          {count > 0 ? (
            <p className="op-wish-page__count">{(count === 1 ? str(words.countOne, "{count} item") : str(words.countMany, "{count} items")).replace("{count}", String(count))}</p>
          ) : null}
        </div>
        {count === 0 ? (
          <p className="op-collection-empty">{str(words.emptyText, "Nothing to show here yet.")}</p>
        ) : (
          <div className="op-product-grid">
            {products.map((product: any) => (
              <OverprintProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
