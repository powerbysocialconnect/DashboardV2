"use client";

/** The journal's photo cards: on the Home, collection, journal and post pages. */
import React from "react";
import Link from "next/link";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { realCategoryName } from "@/lib/blog/format";
import type { PostSummary } from "@/lib/blog/loadPosts";

export const shortDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

export default function PostTiles({ posts }: { posts: PostSummary[] }) {
  const link = useStoreLink();
  return (
    <ul className="pg-posts">
      {posts.map((post) => (
        <li key={post.id}>
          <Link href={link(`/blog/${post.slug}`)} className="pg-post">
            {post.coverUrl ? (
              <span className="pg-post-photo">
                <img src={post.coverUrl} alt={post.coverAlt} loading="lazy" />
              </span>
            ) : null}
            <span className="pg-post-meta">
              {[realCategoryName(post.category), shortDate(post.publishedAt)].filter(Boolean).join(" · ")}
            </span>
            <span className="pg-post-title pc-heading">{post.title}</span>
            {post.summary ? <span className="pg-post-summary">{post.summary}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
