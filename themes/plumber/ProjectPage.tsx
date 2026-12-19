"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Wrench } from "lucide-react";
import type { ProjectViewProps } from "@/components/portfolio/themeViews";
import { isBlankHtml } from "@/lib/products/sanitizeProductHtml";
import { ReviewsQuoteSection } from "./HomePage";
import { usePlumber } from "./usePlumber";

/** /work/<project> on a live site: the owner's project in the Plumber theme's own look. */
export default function PlumberProjectPage({ project, next }: ProjectViewProps) {
  const { link } = usePlumber();
  const quoteHref = link("/contact");
  const bodyHtml = !isBlankHtml(project.bodyHtml) ? project.bodyHtml : "";
  const gallery = (project.gallery ?? []).filter((g) => g.url && g.url !== project.coverUrl);

  return (
    <>
      <section className="bp-hero-wrap bp-sp-hero">
        <div className="bp-wrap bp-sp-hero-grid">
          <div className="bp-sp-hero-copy">
            <p className="bp-mono bp-sp-eyebrow">
              {project.category ? `PROJECTS / ${project.category.toUpperCase()}` : "PROJECTS"}
            </p>
            <h1 className="bp-display bp-sp-title">{project.title}</h1>
            {project.subtitle ? <p className="bp-sp-intro">{project.subtitle}</p> : null}
            {quoteHref ? (
              <div className="bp-sp-hero-actions">
                <Link href={quoteHref} className="bp-pill bp-pill--dark">
                  <span>Get a quote</span>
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

      <article className="bp-section bp-bp-article-section">
        <div className="bp-bp-article">
          {project.coverUrl ? (
            <div className="bp-bp-cover">
              <img src={project.coverUrl} alt={project.title} className="bp-bp-cover-img" />
            </div>
          ) : null}

          {bodyHtml ? (
            <div
              className="bp-bp-p"
              // Sanitised by the platform loader.
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />
          ) : null}
        </div>
      </article>

      {gallery.length > 0 ? (
        <section className="bp-section bp-wp-gallery-section">
          <div className="bp-wrap">
            <div className="bp-wp-grid">
              {gallery.map((img, idx) => (
                <article key={idx} className="bp-wp-card">
                  <div className="bp-wp-card-media">
                    <img
                      src={img.url}
                      alt={img.alt || `${project.title} ${idx + 1}`}
                      className="bp-wp-card-photo"
                    />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {next ? (
        <section className="bp-section bp-bp-article-section">
          <div className="bp-wrap" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <div>
              <p className="bp-mono bp-sp-eyebrow">NEXT PROJECT</p>
              <h2 className="bp-display bp-h2">{next.title}</h2>
            </div>
            <Link href={link(`/work/${next.slug}`)} className="bp-pill bp-pill--dark">
              <span>View project</span>
              <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </section>
      ) : null}

      <ReviewsQuoteSection />
    </>
  );
}
