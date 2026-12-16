"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Wrench } from "lucide-react";
import type { BlogListViewProps } from "@/components/blog/BlogListView";
import { useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { formatPostDate } from "@/lib/blog/format";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

export default function PlumberBlogPage({ live }: { live?: BlogListViewProps }) {
  const { content, hasPage, isPreview, link } = usePlumber();
  const ui = useUIStrings();
  const bp = content.blog_page ?? {};
  const [activeCat, setActiveCat] = useState("all");

  const items = useMemo(
    () =>
      (Array.isArray(bp.items) ? bp.items : []).filter(
        (item: Record<string, unknown>) => item && !item.hidden && item.title
      ),
    [bp.items]
  );

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of items) {
      const cat = String(item.category ?? "").trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }, [items]);

  const filtered = useMemo(() => {
    if (activeCat === "all") return items;
    return items.filter((item: Record<string, unknown>) => String(item.category ?? "").trim() === activeCat);
  }, [items, activeCat]);

  if (!live && !hasPage("blog") && !isPreview) return null;

  const browseBtn = buttonColourProps(bp, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const stripBtn = buttonColourProps(bp, "stripButtonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const stripHref = link(String(bp.stripButtonUrl || "/contact"));

  const featuredHref = isPreview ? "/theme-preview/plumber?pf=blog-post&showcase=1" : link(String(bp.featuredUrl || "/blog"));

  if (live) {
    const activeCatObj = live.categories.find((c) => c.slug === live.activeCategory);
    const featured = !live.activeCategory && live.page === 1 ? live.posts[0] : undefined;
    const gridPosts = featured ? live.posts.slice(1) : live.posts;
    const base = live.activeCategory ? `/blog/category/${live.activeCategory}` : "/blog";
    const pageHref = (n: number) => link(n <= 1 ? base : `${base}?page=${n}`);

    return (
      <Mark id="blog_page">
        <section className="bp-hero-wrap bp-sp-hero">
          <div className="bp-wrap bp-sp-hero-grid">
            <div className="bp-sp-hero-copy">
              {bp.eyebrow ? <p className="bp-mono bp-sp-eyebrow">{String(bp.eyebrow)}</p> : null}
              <h1 className="bp-display bp-sp-title">{activeCatObj?.name || String(bp.heading || ui.blog)}</h1>
              {!activeCatObj && bp.intro ? <p className="bp-sp-intro">{String(bp.intro)}</p> : null}
              {live.posts.length > 0 && bp.buttonLabel ? (
                <div className="bp-sp-hero-actions">
                  <a
                    href="#blog-guides"
                    className={`bp-pill bp-pill--dark ${browseBtn.className}`.trim()}
                    style={browseBtn.style}
                  >
                    <span>{String(bp.buttonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </a>
                </div>
              ) : null}
            </div>

            <div className="bp-sp-hero-visual is-badge">
              <span className="bp-sp-hero-circle" aria-hidden="true">
                <Wrench size={46} />
              </span>
            </div>
          </div>
        </section>

        {featured ? (
          <section className="bp-section bp-bl-featured-section">
            <div className="bp-wrap">
              <div className="bp-bl-featured-card">
                {featured.coverUrl ? (
                  <div className="bp-bl-featured-media">
                    <img
                      src={featured.coverUrl}
                      alt={featured.coverAlt || featured.title}
                      className="bp-bl-featured-img"
                    />
                  </div>
                ) : null}
                <div className="bp-bl-featured-copy">
                  <p className="bp-mono bp-bl-meta">
                    {[featured.category?.name, formatPostDate(featured.publishedAt)].filter(Boolean).join(" · ")}
                  </p>
                  <h2 className="bp-display bp-bl-featured-title">{featured.title}</h2>
                  <Link href={link(`/blog/${featured.slug}`)} className="bp-pill bp-pill--dark">
                    <span>{String(bp.featuredButtonLabel || "Read the guide")}</span>
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <section id="blog-guides" className="bp-section bp-bl-grid-section">
          <div className="bp-wrap">
            {live.categories.length > 0 ? (
              <nav className="bp-wp-filters" aria-label={ui.blog}>
                <Link
                  href={link("/blog")}
                  className={`bp-wp-filter ${!live.activeCategory ? "is-active" : ""}`}
                  aria-current={!live.activeCategory ? "page" : undefined}
                >
                  {String(bp.allFilterLabel || ui.allPosts)}
                </Link>
                {live.categories.map((cat) => (
                  <Link
                    key={cat.id}
                    href={link(`/blog/category/${cat.slug}`)}
                    className={`bp-wp-filter ${live.activeCategory === cat.slug ? "is-active" : ""}`}
                    aria-current={live.activeCategory === cat.slug ? "page" : undefined}
                  >
                    {cat.name}
                  </Link>
                ))}
              </nav>
            ) : null}

            {live.posts.length === 0 ? (
              <p className="bp-sp-intro">{ui.noPosts}</p>
            ) : gridPosts.length > 0 ? (
              <div className="bp-bl-grid">
                {gridPosts.map((post) => (
                  <Link key={post.id} href={link(`/blog/${post.slug}`)} className="bp-bl-card">
                    {post.coverUrl ? (
                      <div className="bp-bl-card-media">
                        <img
                          src={post.coverUrl}
                          alt={post.coverAlt || post.title}
                          className="bp-bl-card-img"
                        />
                      </div>
                    ) : null}
                    {post.category?.name ? <p className="bp-mono bp-bl-card-cat">{post.category.name}</p> : null}
                    <h3 className="bp-display bp-bl-card-title">{post.title}</h3>
                  </Link>
                ))}
              </div>
            ) : null}

            {live.totalPages > 1 ? (
              <nav className="bp-wp-filters" style={{ marginTop: 32, justifyContent: "space-between" }} aria-label="Pagination">
                {live.page > 1 ? (
                  <Link href={pageHref(live.page - 1)} rel="prev" className="bp-wp-filter">
                    {ui.newerPosts}
                  </Link>
                ) : (
                  <span />
                )}
                {live.page < live.totalPages ? (
                  <Link href={pageHref(live.page + 1)} rel="next" className="bp-wp-filter">
                    {ui.olderPosts}
                  </Link>
                ) : null}
              </nav>
            ) : null}

            {bp.stripTitle || (bp.stripButtonLabel && stripHref) ? (
              <div className="bp-sp-strip">
                {bp.stripTitle ? <h2 className="bp-display bp-sp-strip-title">{String(bp.stripTitle)}</h2> : null}
                {bp.stripButtonLabel && stripHref ? (
                  <Link
                    href={stripHref}
                    className={`bp-pill bp-pill--accent ${stripBtn.className}`.trim()}
                    style={stripBtn.style}
                  >
                    <span>{String(bp.stripButtonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </Mark>
    );
  }

  return (
    <Mark id="blog_page">
      <section className="bp-hero-wrap bp-sp-hero">
        <div className="bp-wrap bp-sp-hero-grid">
          <div className="bp-sp-hero-copy">
            {bp.eyebrow ? <p className="bp-mono bp-sp-eyebrow">{String(bp.eyebrow)}</p> : null}
            {bp.heading ? <h1 className="bp-display bp-sp-title">{String(bp.heading)}</h1> : null}
            {bp.intro ? <p className="bp-sp-intro">{String(bp.intro)}</p> : null}
            {bp.buttonLabel ? (
              <div className="bp-sp-hero-actions">
                <a
                  href="#blog-guides"
                  className={`bp-pill bp-pill--dark ${browseBtn.className}`.trim()}
                  style={browseBtn.style}
                >
                  <span>{String(bp.buttonLabel)}</span>
                  <ArrowRight size={17} aria-hidden />
                </a>
              </div>
            ) : null}
          </div>

          <div className="bp-sp-hero-visual is-badge">
            <span className="bp-sp-hero-circle" aria-hidden="true">
              <Wrench size={46} />
            </span>
          </div>
        </div>
      </section>

      {bp.featuredTitle ? (
        <section className="bp-section bp-bl-featured-section">
          <div className="bp-wrap">
            <div className="bp-bl-featured-card">
              {bp.featuredPhoto ? (
                <div className="bp-bl-featured-media">
                  <img
                    src={String(bp.featuredPhoto)}
                    alt={String(bp.featuredPhotoAlt || bp.featuredTitle || "")}
                    className="bp-bl-featured-img"
                  />
                </div>
              ) : null}
              <div className="bp-bl-featured-copy">
                {bp.featuredMeta ? <p className="bp-mono bp-bl-meta">{String(bp.featuredMeta)}</p> : null}
                <h2 className="bp-display bp-bl-featured-title">{String(bp.featuredTitle)}</h2>
                {bp.featuredButtonLabel && featuredHref ? (
                  <Link href={featuredHref} className="bp-pill bp-pill--dark">
                    <span>{String(bp.featuredButtonLabel)}</span>
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {items.length > 0 ? (
        <section id="blog-guides" className="bp-section bp-bl-grid-section">
          <div className="bp-wrap">
            {categories.length > 0 ? (
              <div className="bp-wp-filters" role="group" aria-label="Advice categories">
                <button
                  type="button"
                  onClick={() => setActiveCat("all")}
                  className={`bp-wp-filter ${activeCat === "all" ? "is-active" : ""}`}
                  aria-pressed={activeCat === "all"}
                >
                  {String(bp.allFilterLabel || "All")}
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCat(cat)}
                    className={`bp-wp-filter ${activeCat === cat ? "is-active" : ""}`}
                    aria-pressed={activeCat === cat}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="bp-bl-grid">
              {filtered.map((item: Record<string, unknown>, idx: number) => {
                const href = isPreview
                  ? "/theme-preview/plumber?pf=blog-post&showcase=1"
                  : link(String(item.linkUrl || "/blog"));
                const inner = (
                  <>
                    {item.photo ? (
                      <div className="bp-bl-card-media">
                        <img
                          src={String(item.photo)}
                          alt={String(item.photoAlt || item.title || "")}
                          className="bp-bl-card-img"
                        />
                      </div>
                    ) : null}
                    {item.category ? <p className="bp-mono bp-bl-card-cat">{String(item.category)}</p> : null}
                    <h3 className="bp-display bp-bl-card-title">{String(item.title)}</h3>
                  </>
                );
                return href ? (
                  <Link key={idx} href={href} className="bp-bl-card">
                    {inner}
                  </Link>
                ) : (
                  <article key={idx} className="bp-bl-card">
                    {inner}
                  </article>
                );
              })}
            </div>

            {bp.stripTitle || (bp.stripButtonLabel && stripHref) ? (
              <div className="bp-sp-strip">
                {bp.stripTitle ? <h2 className="bp-display bp-sp-strip-title">{String(bp.stripTitle)}</h2> : null}
                {bp.stripButtonLabel && stripHref ? (
                  <Link
                    href={stripHref}
                    className={`bp-pill bp-pill--accent ${stripBtn.className}`.trim()}
                    style={stripBtn.style}
                  >
                    <span>{String(bp.stripButtonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
    </Mark>
  );
}
