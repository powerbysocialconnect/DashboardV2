"use client";

import Link from "next/link";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { cn } from "@/lib/utils";
import type { BlogCategory, PostSummary } from "@/lib/blog/loadPosts";
import PostCard from "./PostCard";

export interface BlogListViewProps {
  posts: PostSummary[];
  /** Categories that have posts, in the owner's order. */
  categories: BlogCategory[];
  /** Slug of the open category, or null on the main list. */
  activeCategory: string | null;
  page: number;
  totalPages: number;
}

export default function BlogListView({ posts, categories, activeCategory, page, totalPages }: BlogListViewProps) {
  const link = useStoreLink();
  const ui = useUIStrings();
  const base = activeCategory ? `/blog/category/${activeCategory}` : "/blog";
  const pageHref = (n: number) => link(n <= 1 ? base : `${base}?page=${n}`);

  const chip = (label: string, href: string, active: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-medium transition-colors",
        active
          ? "border-[var(--pc-text)] bg-[var(--pc-text)] !text-[var(--pc-bg)]"
          : "border-[var(--pc-border)] hover:border-[var(--pc-text)]"
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="text-[var(--pc-text)] !mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 md:py-16">
      <h1 className="pc-heading text-4xl md:text-6xl">{ui.blog}</h1>
      {categories.length > 0 && (
        <nav aria-label={ui.blog} className="!mt-8 flex flex-wrap gap-2">
          {chip(ui.allPosts, link("/blog"), !activeCategory)}
          {categories.map((c) => chip(c.name, link(`/blog/category/${c.slug}`), activeCategory === c.slug))}
        </nav>
      )}
      {posts.length === 0 ? (
        <p className="!mt-10 text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))]">{ui.noPosts}</p>
      ) : (
        <ul className="!mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <li key={post.id}>
              <PostCard post={post} />
            </li>
          ))}
        </ul>
      )}
      {totalPages > 1 && (
        <nav className="!mt-14 flex items-center justify-between gap-4 border-t border-[var(--pc-border)] pt-6">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} rel="prev" className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline">
              {ui.newerPosts}
            </Link>
          ) : (
            <span />
          )}
          {page < totalPages && (
            <Link href={pageHref(page + 1)} rel="next" className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline">
              {ui.olderPosts}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
