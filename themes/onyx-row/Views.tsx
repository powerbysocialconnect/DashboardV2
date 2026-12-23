"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { resolvePrice, pickDefaultVariant } from "@/lib/commerce/productUtils";
import OxCard from "./ProductCard";
import { field, Icon, Mark, str, useSection } from "./parts";

function Grid({ products }: { products: any[] }) {
  return (
    <Mark id="onyx_card" label="Product cards">
      <div className="ox-grid">
        {products.map((product) => (
          <OxCard key={product.id} product={product} />
        ))}
      </div>
    </Mark>
  );
}

export function CollectionView({ slug, title, products }: PageViewData["collection"]) {
  const { categories = [], isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const s = useSection("onyx_collection");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("");
  const perPage = Math.max(4, Number(s.perPage) || 24);
  const [limit, setLimit] = useState(perPage);

  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search).get("q") ?? "");
  }, [slug]);
  useEffect(() => setLimit(perPage), [slug, query, sort, perPage]);

  const words = query.trim().toLowerCase();
  const price = (p: any) => resolvePrice(p, pickDefaultVariant(p));
  let shown = words ? products.filter((p) => String(p.name || "").toLowerCase().includes(words)) : products;
  if (sort === "low") shown = [...shown].sort((a, b) => price(a) - price(b));
  if (sort === "high") shown = [...shown].sort((a, b) => price(b) - price(a));
  const heading = slug === "all" || !title ? str(s.title, "Shop") : title;
  const tools = s.showSearch !== false || s.showCategoryFilter === true || s.showSort === true;

  return (
    <Mark id="onyx_collection" label="Shop page">
      <div className="ox-wrap">
        <div className="ox-page-head">
          <h1 className="ox-display" {...field(isPreview, "title")}>{heading}</h1>
        </div>
        {tools ? (
          <div className="ox-tools">
            {s.showSearch !== false ? (
              <div className="ox-shopsearch">
                <label htmlFor="ox-shop-search" {...field(isPreview, "searchLabel")}>{str(s.searchLabel, "Search products")}</label>
                <div className="ox-searchbox">
                <input className="border-0"
                  id="ox-shop-search"
                  type="text"
                  inputMode="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={str(s.searchPlaceholder, "Search products")}
                />
                {query ? (
                  <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
                    <Icon name="close" />
                  </button>
                ) : null}
                </div>
              </div>
            ) : null}
            {s.showCategoryFilter === true && categories.length > 0 ? (
              <nav className="ox-cats-links" aria-label={heading}>
                <Link href={getStoreLink("/collections/all")} aria-current={slug === "all" ? "page" : undefined}>All</Link>
                {categories.map((c: any) => (
                  <Link key={c.id} href={getStoreLink(`/collections/${c.slug}`)} aria-current={slug === c.slug ? "page" : undefined}>
                    {c.name}
                  </Link>
                ))}
              </nav>
            ) : null}
            {s.showSort === true ? (
              <label className="ox-sort">
                Sort
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="">Featured</option>
                  <option value="low">Price, low to high</option>
                  <option value="high">Price, high to low</option>
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
        {shown.length > 0 ? (
          <Grid products={shown.slice(0, limit)} />
        ) : (
          <div className="ox-empty">
            <p>{words ? str(s.noResultsText, "No products match that search.") : str(s.emptyText, "No products here yet.")}</p>
          </div>
        )}
        {shown.length > limit ? (
          <div className="ox-more">
            <button type="button" className="ox-btn ox-btn--ghost" onClick={() => setLimit((n) => n + perPage)}>
              {str(s.moreLabel, "Show more")}
            </button>
          </div>
        ) : null}
        <div className="ox-section" />
      </div>
    </Mark>
  );
}

export function WishlistView({ products, ready, goneIds, failed }: PageViewData["wishlist"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const s = useSection("onyx_wishlist");

  return (
    <Mark id="onyx_wishlist" label="Wishlist page">
      <section className="ox-wrap" data-pc-wishlist-page>
        <div className="ox-page-head">
          <h1 className="ox-display" {...field(isPreview, "title")}>{str(s.title, "Wishlist")}</h1>
        </div>
        {failed ? <p className="ox-note" role="status">Some saved products could not be loaded. Refresh to try again.</p> : null}
        {!failed && goneIds?.length ? <p className="ox-note" role="status">Some saved products are no longer in this shop.</p> : null}
        {!ready ? (
          <div className="ox-empty" aria-busy="true" />
        ) : products.length > 0 ? (
          <Grid products={products} />
        ) : (
          <div className="ox-empty">
            <h2 className="ox-display" {...field(isPreview, "emptyTitle")}>{str(s.emptyTitle, "Nothing saved yet")}</h2>
            <p {...field(isPreview, "emptyText")}>{str(s.emptyText)}</p>
            <Link className="ox-btn" href={getStoreLink("/collections/all")}>
              <span {...field(isPreview, "buttonLabel")}>{str(s.buttonLabel, "Shop all")}</span>
            </Link>
          </div>
        )}
        <div className="ox-section" />
      </section>
    </Mark>
  );
}

export function JournalView({ posts = [], categories = [], activeCategory, page, totalPages }: PageViewData["journal"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const s = useSection("onyx_journal");
  const base = activeCategory ? `/blog/category/${activeCategory}` : "/blog";
  const pageHref = (n: number) => getStoreLink(n <= 1 ? base : `${base}?page=${n}`);

  return (
    <Mark id="onyx_journal" label="Blog page">
      <section className="ox-wrap">
        <div className="ox-page-head">
          <h1 className="ox-display" {...field(isPreview, "title")}>{str(s.title, "Blog")}</h1>
          {str(s.intro) ? <p {...field(isPreview, "intro")}>{str(s.intro)}</p> : null}
        </div>
        {categories.length > 0 ? (
          <nav className="ox-cats-links ox-tools" aria-label={str(s.title, "Blog")}>
            <Link href={getStoreLink("/blog")} aria-current={activeCategory ? undefined : "page"}>All</Link>
            {categories.map((c: any) => (
              <Link key={c.slug} href={getStoreLink(`/blog/category/${c.slug}`)} aria-current={activeCategory === c.slug ? "page" : undefined}>
                {c.name}
              </Link>
            ))}
          </nav>
        ) : null}
        {posts.length === 0 ? <div className="ox-empty"><p>{t.noPosts}</p></div> : null}
        <div className="ox-posts">
          {posts.map((post) => (
            <Link key={post.id} className="ox-post" href={getStoreLink(`/blog/${post.slug}`)}>
              <span className="ox-card__media">
                {post.coverUrl ? <img src={post.coverUrl} alt={post.coverAlt || ""} loading="lazy" /> : null}
              </span>
              <h3 className="ox-display">{post.title}</h3>
              {post.summary ? <p>{post.summary}</p> : null}
            </Link>
          ))}
        </div>
        {totalPages > 1 ? (
          <nav className="ox-more ox-cats-links" aria-label="Pages">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <Link key={n} href={pageHref(n)} aria-current={n === page ? "page" : undefined}>
                {n}
              </Link>
            ))}
          </nav>
        ) : null}
        <div className="ox-section" />
      </section>
    </Mark>
  );
}
