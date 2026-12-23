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
        {posts.map((post) => {
          const cover = post.coverUrl || post.cover_image_url || post.cover_image || "";
          const summary = post.summary || post.excerpt || "";
          return (
            <Link key={post.id ?? post.slug} href={getStoreLink(`/blog/${post.slug}`)} className="lc-post-card">
              {cover ? (
                <div className="lc-post-card-media">
                  <img src={cover} alt={post.coverAlt || post.title} loading="lazy" />
                </div>
              ) : null}
              <h3>{post.title}</h3>
              {summary ? <p>{summary}</p> : null}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function LacellePostView(props: PageViewData["post"]) {
  const getStoreLink = useStoreLink();
  const post = props.post as any;
  const cover = post?.coverUrl || post?.cover_image_url || post?.cover_image || "";
  const summary = post?.summary || post?.excerpt || "";
  const body = post?.bodyHtml || post?.body_html || post?.content || "";
  const more = Array.isArray(props.more) ? (props.more as any[]) : [];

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
            alt={post?.coverAlt || post?.title || ""}
            style={{ width: "100%", aspectRatio: "16 / 10", objectFit: "cover", marginTop: 24 }}
          />
        ) : null}
        {summary ? <p className="lc-pdp-blurb">{summary}</p> : null}
        {body ? <div style={{ marginTop: 24, lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: body }} /> : null}
      </div>
      {more.length > 0 ? (
        <section className="lc-pairs">
          <h2 className="lc-pairs-title">More from the journal</h2>
          <div className="lc-journal-grid">
            {more.map((item) => {
              const img = item.coverUrl || item.cover_image_url || item.cover_image || "";
              const text = item.summary || item.excerpt || "";
              return (
                <Link key={item.id ?? item.slug} href={getStoreLink(`/blog/${item.slug}`)} className="lc-post-card">
                  {img ? (
                    <div className="lc-post-card-media">
                      <img src={img} alt={item.coverAlt || item.title} loading="lazy" />
                    </div>
                  ) : null}
                  <h3>{item.title}</h3>
                  {text ? <p>{text}</p> : null}
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </article>
  );
}
