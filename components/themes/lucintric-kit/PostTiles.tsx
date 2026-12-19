"use client";

/** Blog photo cards: on the Home, Blog and post pages. */
import React from "react";
import Link from "next/link";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { realCategoryName } from "@/lib/blog/format";
import type { PostSummary } from "@/lib/blog/loadPosts";

export const postDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

export default function PostTiles({ posts }: { posts: PostSummary[] }) {
  const link = useStoreLink();
  return (
    <ul className="lc-posts">
      {posts.map((post) => (
        <li key={post.id}>
          <Link href={link(`/blog/${post.slug}`)} className="lc-post">
            {post.coverUrl ? <img src={post.coverUrl} alt={post.coverAlt} loading="lazy" /> : null}
            <span className="lc-post-meta">
              {[realCategoryName(post.category), postDate(post.publishedAt)].filter(Boolean).join(" · ")}
            </span>
            <span className="lc-post-title">{post.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
