"use client";

/** The collection page: heading, filters, three across (two on phones), then the latest posts. */
import React from "react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, editable, str } from "@/components/themes/shop-kit/shared";
import { FilterBar, useProductFilters } from "./filters";
import LatestPosts from "./LatestPosts";
import ProductGrid from "./ProductGrid";

export function PagePosts() {
  const posts = useKitSection("latest_posts");
  return posts.type && posts.enabled !== false ? <LatestPosts s={posts} /> : null;
}

export default function CollectionView({ title, products }: PageViewData["collection"]) {
  const { isPreview } = useStorefront();
  const s = useKitSection("collection_page");
  const filters = useProductFilters(products);

  return (
    <>
      <section className="rv-page kit-wrap">
        {str(s.eyebrow) ? (
          <p className="rv-eyebrow" {...editable(isPreview, "eyebrow")}>
            {str(s.eyebrow)}
          </p>
        ) : null}
        <h1 className="rv-page-title pc-heading" {...(title ? {} : editable(isPreview, "title"))}>
          {title || str(s.title)}
        </h1>
        {!title && str(s.intro) ? (
          <p className="rv-page-intro" {...editable(isPreview, "intro")}>
            {str(s.intro)}
          </p>
        ) : null}
        <FilterBar filters={filters} />
        <ProductGrid filters={filters} />
      </section>
      <PagePosts />
    </>
  );
}
