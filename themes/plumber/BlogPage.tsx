"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Wrench } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

export default function PlumberBlogPage() {
  const { content, hasPage, isPreview, link } = usePlumber();
  const bp = content.blog_page ?? {};
  const [activeCat, setActiveCat] = useState("all");

  if (!hasPage("blog") && !isPreview) return null;

  const browseBtn = buttonColourProps(bp, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const stripBtn = buttonColourProps(bp, "stripButtonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const stripHref = link(String(bp.stripButtonUrl || "/contact"));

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

  const featuredHref = isPreview ? "/theme-preview/plumber?pf=blog-post&showcase=1" : link(String(bp.featuredUrl || "/blog"));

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
