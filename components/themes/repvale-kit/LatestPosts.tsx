"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { latestPostsView } from "@/lib/blog/latestPosts";
import { realCategoryName } from "@/lib/blog/format";

const shortDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

/** The newest (or chosen) blog posts. Only drawn on plans with the blog. */
export default function LatestPosts({ s }: { s: KitSection }) {
  const { store, posts = [], isPreview, themeDef } = useStorefront();
  const getStoreLink = useStoreLink();
  const view = latestPostsView({
    posts,
    setting: s.limit,
    order: s.order,
    chosen: s.chosen,
    planName: store?.current_plan_name,
    isPreview: Boolean(isPreview),
    themeCode: themeDef?.code,
    sampleKind: "store",
  });
  if (!view.show) return null;

  return (
    <section className="rv-section kit-wrap">
      <div className="rv-posts-head">
        {str(s.title) ? (
          <h2 className="rv-posts-title pc-heading" {...editable(isPreview, "title")}>
            {str(s.title)}
          </h2>
        ) : null}
        {str(s.linkLabel) ? (
          <Link href={getStoreLink("/blog")} className="rv-posts-all">
            <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
          </Link>
        ) : null}
      </div>
      {view.note ? (
        <p className="rv-posts-note" role="note">
          {view.note}
        </p>
      ) : null}
      <ul className="rv-posts">
        {view.posts.map((post) => (
          <li key={post.id}>
            <Link href={getStoreLink(`/blog/${post.slug}`)} className="rv-post">
              {post.coverUrl ? (
                <span className="rv-post-photo">
                  <img src={post.coverUrl} alt={post.coverAlt} loading="lazy" />
                </span>
              ) : null}
              <span className="rv-post-meta">
                {[realCategoryName(post.category), shortDate(post.publishedAt)].filter(Boolean).join(" · ")}
              </span>
              <span className="rv-post-title pc-heading">{post.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
