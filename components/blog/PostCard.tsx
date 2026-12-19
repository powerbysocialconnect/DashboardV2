"use client";

import Link from "next/link";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { fillText, formatPostDate, realCategoryName } from "@/lib/blog/format";
import type { PostSummary } from "@/lib/blog/loadPosts";

/** One post on a list, the "More posts" row and the "Latest posts" section. */
export default function PostCard({ post }: { post: PostSummary }) {
  const link = useStoreLink();
  const ui = useUIStrings();
  // No real category: show only the reading time, never "Uncategorised".
  const categoryName = realCategoryName(post.category);
  return (
    <Link href={link(`/blog/${post.slug}`)} className="group block">
      {post.coverUrl && (
        <span className="block overflow-hidden rounded-[var(--pc-radius)]">
          <img
            src={post.coverUrl}
            alt={post.coverAlt}
            loading="lazy"
            sizes="(min-width: 768px) 33vw, 100vw"
            className="aspect-[3/2] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
          />
        </span>
      )}
      <span className="!mt-4 flex flex-wrap items-center gap-x-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))]">
        {categoryName && (
          <>
            <span>{categoryName}</span>
            <span aria-hidden="true">/</span>
          </>
        )}
        <span>{fillText(ui.minRead, { minutes: post.readingMinutes })}</span>
      </span>
      <span className="pc-heading !mt-2 block break-words text-2xl leading-tight">{post.title}</span>
      {post.summary && <span className="!mt-2 block text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))]">{post.summary}</span>}
      <time dateTime={post.publishedAt} className="!mt-3 block text-sm text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))]">
        {formatPostDate(post.publishedAt)}
      </time>
    </Link>
  );
}
