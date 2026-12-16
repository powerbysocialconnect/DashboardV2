"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Wrench } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { ReviewsQuoteSection } from "./HomePage";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

export default function PlumberWorkPage() {
  const { content, link, ownedProjects, projectPages } = usePlumber();
  const wp = content.work_page ?? {};

  const [split, setSplit] = useState(50);
  const [activeCat, setActiveCat] = useState<string>("all");

  const quoteBtn = buttonColourProps(wp, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const quoteHref = link(String(wp.buttonUrl || "/contact"));

  const items = useMemo(() => {
    if (ownedProjects.length > 0) {
      return ownedProjects.map((p) => ({
        title: p.title,
        category: p.category,
        photo: p.coverUrl,
        photoAlt: p.title,
        href: projectPages ? link(`/work/${p.slug}`) : "",
      }));
    }
    return (Array.isArray(wp.items) ? wp.items : [])
      .filter((item: Record<string, unknown>) => item && !item.hidden && item.title)
      .map((item: Record<string, unknown>) => ({
        title: String(item.title ?? ""),
        category: String(item.category ?? ""),
        photo: String(item.photo ?? ""),
        photoAlt: String(item.photoAlt || item.title || ""),
        href: "",
      }));
  }, [ownedProjects, projectPages, link, wp.items]);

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

  const allLabel = String(wp.allFilterLabel || "All").trim();

  return (
    <>
      <Mark id="work_page">
        <section className="bp-hero-wrap bp-sp-hero">
          <div className="bp-wrap bp-sp-hero-grid">
            <div className="bp-sp-hero-copy">
              {wp.eyebrow ? <p className="bp-mono bp-sp-eyebrow">{String(wp.eyebrow)}</p> : null}
              {wp.heading ? <h1 className="bp-display bp-sp-title">{String(wp.heading)}</h1> : null}
              {wp.intro ? <p className="bp-sp-intro">{String(wp.intro)}</p> : null}
              {wp.buttonLabel && quoteHref ? (
                <div className="bp-sp-hero-actions">
                  <Link
                    href={quoteHref}
                    className={`bp-pill bp-pill--dark ${quoteBtn.className}`.trim()}
                    style={quoteBtn.style}
                  >
                    <span>{String(wp.buttonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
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

        {ownedProjects.length === 0 && wp.beforePhoto && wp.afterPhoto ? (
          <section className="bp-section bp-wp-compare-section">
            <div className="bp-wrap">
              <div className="bp-wp-compare">
                <img
                  src={String(wp.afterPhoto)}
                  alt={String(wp.afterAlt || wp.compareTitle || "After")}
                  className="bp-wp-compare-img"
                />
                <div className="bp-wp-compare-before" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
                  <img
                    src={String(wp.beforePhoto)}
                    alt={String(wp.beforeAlt || wp.compareTitle || "Before")}
                    className="bp-wp-compare-img"
                  />
                </div>
                {wp.beforeLabel ? <span className="bp-wp-badge bp-wp-badge--before">{String(wp.beforeLabel)}</span> : null}
                {wp.afterLabel ? <span className="bp-wp-badge bp-wp-badge--after">{String(wp.afterLabel)}</span> : null}
                <div className="bp-wp-divider" style={{ left: `${split}%` }} aria-hidden="true">
                  <span className="bp-wp-handle">
                    <ChevronRight size={18} />
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={split}
                  onChange={(e) => setSplit(Number(e.target.value))}
                  aria-label={String(wp.compareTitle || "Before and after comparison")}
                  className="bp-wp-range"
                />
              </div>

              {wp.compareTitle || wp.compareSubtitle ? (
                <div className="bp-wp-compare-caption">
                  {wp.compareTitle ? <h2 className="bp-display bp-wp-compare-title">{String(wp.compareTitle)}</h2> : null}
                  {wp.compareSubtitle ? <p className="bp-wp-compare-sub">{String(wp.compareSubtitle)}</p> : null}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {items.length > 0 ? (
          <section className="bp-section bp-wp-gallery-section">
            <div className="bp-wrap">
              {wp.galleryTitle ? <h2 className="bp-display bp-wp-gallery-title">{String(wp.galleryTitle)}</h2> : null}

              {categories.length > 0 ? (
                <div className="bp-wp-filters" role="group" aria-label={String(wp.galleryTitle || "Project categories")}>
                  <button
                    type="button"
                    onClick={() => setActiveCat("all")}
                    className={`bp-wp-filter ${activeCat === "all" ? "is-active" : ""}`}
                    aria-pressed={activeCat === "all"}
                  >
                    {allLabel}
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

              <div className="bp-wp-grid">
                {filtered.map((item, idx) => {
                  const inner = (
                    <>
                      <div className="bp-wp-card-media">
                        {item.photo ? (
                          <img
                            src={item.photo}
                            alt={item.photoAlt || item.title || ""}
                            className="bp-wp-card-photo"
                          />
                        ) : null}
                        {item.category ? <span className="bp-wp-card-tag">{item.category}</span> : null}
                      </div>
                      <h3 className="bp-display bp-wp-card-title">{item.title}</h3>
                    </>
                  );
                  return item.href ? (
                    <Link key={idx} href={item.href} className="bp-wp-card" style={{ textDecoration: "none", color: "inherit" }}>
                      {inner}
                    </Link>
                  ) : (
                    <article key={idx} className="bp-wp-card">
                      {inner}
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}
      </Mark>

      <ReviewsQuoteSection />
    </>
  );
}
