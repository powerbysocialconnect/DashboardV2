"use client";

import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";

export function LacelleJournalView(props: PageViewData["journal"]) {
  const getStoreLink = useStoreLink();
  const posts = (props.posts ?? []) as any[];
  const heading = (props as any).title || (props as any).heading || "Journal";

  return (
    <section className="lc-page">
      <nav className="lc-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>Home</Link>
        <span aria-hidden="true">/</span>
        <span>{heading}</span>
      </nav>
      <h1 className="lc-page-title">{heading}</h1>
      <div className="lc-journal-grid" style={{ marginTop: 28 }}>
        {posts.map((post) => (
          <Link key={post.id ?? post.slug} href={getStoreLink(`/blog/${post.slug}`)} className="lc-post-card">
            {post.cover_image_url || post.cover_image ? (
              <div className="lc-post-card-media">
                <img src={post.cover_image_url || post.cover_image} alt={post.title} loading="lazy" />
              </div>
            ) : null}
            <h3>{post.title}</h3>
            {post.excerpt ? <p>{post.excerpt}</p> : null}
          </Link>
        ))}
      </div>
    </section>
  );
}

export function LacellePostView(props: PageViewData["post"]) {
  const getStoreLink = useStoreLink();
  const post = props.post as any;
  const cover = post?.cover_image_url || post?.cover_image || "";
  const body = post?.body_html || post?.content || "";

  return (
    <article className="lc-page">
      <nav className="lc-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>Home</Link>
        <span aria-hidden="true">/</span>
        <Link href={getStoreLink("/blog")}>Journal</Link>
        <span aria-hidden="true">/</span>
        <span>{post?.title}</span>
      </nav>
      <div style={{ maxWidth: 740, margin: "18px auto 0" }}>
        <h1 className="lc-page-title">{post?.title}</h1>
        {cover ? (
          <img
            src={cover}
            alt={post?.title || ""}
            style={{ width: "100%", aspectRatio: "16 / 10", objectFit: "cover", marginTop: 24 }}
          />
        ) : null}
        {post?.excerpt ? <p className="lc-pdp-blurb">{post.excerpt}</p> : null}
        {body ? <div style={{ marginTop: 24, lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: body }} /> : null}
      </div>
    </article>
  );
}
