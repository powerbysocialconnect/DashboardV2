"use client";

/** The shop page: category buttons, sorting and the product grid. */
import React, { useState } from "react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, editable, str } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import Crumbs from "./Crumbs";
import ProductCard from "./ProductCard";

const categoryOf = (product: any): string =>
  String(product.categories?.id ?? product.category_id ?? product.product_categories?.[0]?.category_id ?? "");

const added = (product: any) => new Date(product.created_at ?? 0).getTime() || 0;

export default function CollectionView({ title, products }: PageViewData["collection"]) {
  const { isPreview, categories } = useStorefront();
  const getStoreLink = useStoreLink();
  const s = useKitSection("collection_page");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("featured");

  // Only categories with a product here get a button.
  const chips = categories.filter((c: any) => products.some((p: any) => categoryOf(p) === String(c.id)));
  const filtered = category ? products.filter((p: any) => categoryOf(p) === category) : products;
  const shown =
    sort === "featured"
      ? filtered
      : [...filtered].sort((a: any, b: any) =>
          sort === "newest"
            ? added(b) - added(a)
            : (getCardPrice(a).price - getCardPrice(b).price) * (sort === "low" ? 1 : -1)
        );
  const heading = title || str(s.title, "Shop all");
  const count = str(shown.length === 1 ? s.countOne : s.countMany, "{count} items").replace("{count}", String(shown.length));

  return (
    <section className="lc-shop lc-wrap">
      <Crumbs
        trail={[
          { label: str(s.homeLabel), href: getStoreLink("/") },
          ...(title ? [{ label: str(s.shopLabel), href: getStoreLink("/collections/all") }, { label: title }] : [{ label: str(s.shopLabel) }]),
        ]}
      />
      <div className="lc-page-head">
        <h1 {...(title ? {} : editable(isPreview, "title"))}>{heading}</h1>
        <span aria-live="polite">{count}</span>
      </div>
      <div className="lc-toolbar">
        {s.showFilters !== false && chips.length > 1 ? (
          <div className="lc-chips-row" role="group">
            {[{ id: "", name: str(s.allLabel, "All") }, ...chips].map((c: any) => (
              <button key={c.id} type="button" className="lc-chip" aria-pressed={category === String(c.id)} onClick={() => setCategory(String(c.id))}>
                {c.name}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <label className="lc-sort">
          <span {...editable(isPreview, "sortLabel")}>{str(s.sortLabel, "Sort by")}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="featured">{str(s.sortFeaturedLabel, "Featured")}</option>
            <option value="newest">{str(s.sortNewestLabel, "Newest")}</option>
            <option value="low">{str(s.sortLowLabel, "Price: low to high")}</option>
            <option value="high">{str(s.sortHighLabel, "Price: high to low")}</option>
          </select>
        </label>
      </div>
      {shown.length > 0 ? (
        <div className="lc-shop-grid">
          {shown.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <p className="lc-empty" {...editable(isPreview, "emptyText")}>
          {str(s.emptyText)}
        </p>
      )}
    </section>
  );
}
