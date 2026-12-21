"use client";

/** The shop and category pages: a title, sorting and the product grid. */
import React, { useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import ProductCard from "./ProductCard";
import { Icon } from "./icons";

const added = (product: any) => new Date(product.created_at ?? 0).getTime() || 0;

export default function CollectionView({ title, products }: PageViewData["collection"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const s = useKitSection("collection_page");
  const [sort, setSort] = useState("featured");

  const shown =
    sort === "featured"
      ? products
      : [...products].sort((a: any, b: any) =>
          sort === "newest" ? added(b) - added(a) : (getCardPrice(a).price - getCardPrice(b).price) * (sort === "low" ? 1 : -1)
        );
  const heading = title || str(s.title, "SHOP ALL");
  const count = str(shown.length === 1 ? s.countOne : s.countMany, "{count} items").replace("{count}", String(shown.length));

  return (
    <div className="simple" style={{ maxWidth: 1264 }}>
      <div className="bc" aria-label={str(s.breadcrumbLabel, "Breadcrumb")} style={{ padding: 0, height: 36 }}>
        <Link href={getStoreLink("/")}>{str(s.homeLabel, "Home")}</Link>
        <span>/</span>
        {heading}
      </div>
      <h1 {...(title ? {} : editable(isPreview, "title"))}>{heading}</h1>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 24 }}>
        <span aria-live="polite" style={{ color: "var(--pc-muted)", fontSize: 13 }}>
          {count}
        </span>
        <label className="fld w">
          <small>{str(s.sortLabel, "Sort by")}</small>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="featured">{str(s.sortFeaturedLabel, "Featured")}</option>
            <option value="newest">{str(s.sortNewestLabel, "Newest")}</option>
            <option value="low">{str(s.sortLowLabel, "Price: low to high")}</option>
            <option value="high">{str(s.sortHighLabel, "Price: high to low")}</option>
          </select>
          <Icon name="down" />
        </label>
      </div>
      {shown.length > 0 ? (
        <div className="grid4 c20" style={{ paddingBottom: 56 }}>
          {shown.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <p {...editable(isPreview, "emptyText")}>{str(s.emptyText, "Nothing here yet.")}</p>
      )}
    </div>
  );
}
