"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";

export function JournalView({ posts = [] }: PageViewData["journal"]) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const s = useKitSection("journal_page");

  return (
    <section className="kl-collection kl-wrap">
      <nav className="kl-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>{str(s.homeLabel, "Home")}</Link>
        <span>/</span>
        <span>{str(s.title, "DISPATCHES")}</span>
      </nav>
      <div className="kl-page-head">
        <h1 {...editable(isPreview, "title")}>{str(s.title, "DISPATCHES")}</h1>
      </div>
      {str(s.intro) ? (
        <p style={{ marginBottom: 28, color: "var(--kl-muted)" }} {...editable(isPreview, "intro")}>
          {str(s.intro)}
        </p>
      ) : null}
      <div className="kl-grid-4">
        {posts.map((post: any) => (
          <article key={post.id} className="kl-card">
            <Link href={getStoreLink(`/blog/${post.slug}`)}>
              <div className="kl-card-media">
                {post.coverUrl ? <img src={post.coverUrl} alt={post.coverAlt || post.title} loading="lazy" /> : null}
              </div>
              <h2 className="kl-card-title" style={{ marginTop: 10 }}>
                {post.title}
              </h2>
              {post.summary ? <p className="kl-card-meta">{post.summary}</p> : null}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export function PostArticle({ post }: PageViewData["post"]) {
  const getStoreLink = useStoreLink();
  const s = useKitSection("journal_page");
  if (!post) return null;
  const html = sanitizeProductHtml(post.bodyHtml || "");

  return (
    <article className="kl-collection kl-wrap" style={{ maxWidth: 860 }}>
      <nav className="kl-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>{str(s.homeLabel, "Home")}</Link>
        <span>/</span>
        <Link href={getStoreLink("/blog")}>{str(s.title, "DISPATCHES")}</Link>
        <span>/</span>
        <span>{post.title}</span>
      </nav>
      <h1 className="kl-display" style={{ fontSize: "clamp(28px, 4vw, 44px)", marginBottom: 16 }}>
        {post.title}
      </h1>
      {s.showByline && (post.authorName || post.readingMinutes) ? (
        <p style={{ fontSize: 13, color: "var(--kl-muted)", marginBottom: 24 }}>
          {[post.authorName, post.readingMinutes ? `${post.readingMinutes} min read` : ""].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {post.coverUrl ? (
        <div style={{ aspectRatio: "7 / 4", overflow: "hidden", marginBottom: 28 }}>
          <img src={post.coverUrl} alt={post.coverAlt || post.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      ) : null}
      <div style={{ fontSize: 16, lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: html }} />
    </article>
  );
}
