"use client";

import Link from "next/link";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { fillText, formatPostDate } from "@/lib/blog/format";
import type { Post, PostSummary } from "@/lib/blog/loadPosts";
import PostCard from "./PostCard";
import ShareRow from "./ShareRow";

const eyebrow = "text-[11px] font-bold uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))]";

export interface PostViewProps {
  post: Post;
  more: PostSummary[];
  /** Full public address, for the share links. */
  url: string;
  /** True when the owner is looking at a post nobody else can see yet. */
  preview?: boolean;
}

export default function PostView({ post, more, url, preview }: PostViewProps) {
  const link = useStoreLink();
  const ui = useUIStrings();
  return (
    <article className="text-[var(--pc-text)] !mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 md:py-16">
      {preview && (
        <p role="status" className="!mb-8 rounded-[var(--pc-radius)] border border-[var(--pc-border)] px-4 py-3 text-sm">
          {ui.previewNotice}
        </p>
      )}
      <header className="!mx-auto max-w-3xl">
        <p className={`${eyebrow} flex flex-wrap items-center gap-x-3`}>
          <Link href={link("/blog")} className="inline-flex min-h-11 items-center hover:text-[var(--pc-text)]">
            {ui.blog}
          </Link>
          <span aria-hidden="true" className="h-px w-6 bg-[var(--pc-border)]" />
          {post.category ? (
            <Link href={link(`/blog/category/${post.category.slug}`)} className="inline-flex min-h-11 items-center hover:text-[var(--pc-text)]">
              {post.category.name}
            </Link>
          ) : (
            <span>{ui.uncategorised}</span>
          )}
        </p>
        <h1 className="pc-heading !mt-2 break-words text-4xl leading-[1.05] md:text-6xl">{post.title}</h1>
        {post.summary && <p className="!mt-5 text-lg leading-relaxed text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))] md:text-xl">{post.summary}</p>}
        <p className="!mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))]">
          {post.authorName && <span>{fillText(ui.byAuthor, { name: post.authorName })}</span>}
          <time dateTime={post.publishedAt}>{formatPostDate(post.publishedAt)}</time>
          <span>{fillText(ui.minRead, { minutes: post.readingMinutes })}</span>
        </p>
      </header>

      {post.coverUrl && (
        <img
          src={post.coverUrl}
          alt={post.coverAlt}
          className="!mt-8 aspect-[3/2] w-full rounded-[var(--pc-radius)] object-cover md:!mt-12 md:aspect-[16/9]"
        />
      )}

      <div
        className="pc-prose !mx-auto !mt-10 max-w-3xl break-words text-base leading-relaxed md:!mt-14 md:text-lg [&_a]:underline [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:w-full [&_img]:h-auto [&_img]:max-w-full [&_table]:block [&_table]:overflow-x-auto"
        // Sanitised by the loader.
        dangerouslySetInnerHTML={{ __html: post.bodyHtml }}
      />

      {post.tags.length > 0 && (
        <ul className="!mx-auto !mt-10 flex max-w-3xl flex-wrap gap-2">
          {post.tags.map((tag) => (
            <li key={tag} className="rounded-full border border-[var(--pc-border)] px-3 py-1 text-sm text-[color-mix(in_srgb,var(--pc-text)_68%,var(--pc-bg))]">
              {tag}
            </li>
          ))}
        </ul>
      )}

      {!preview && (
        <div className="!mx-auto !mt-10 max-w-3xl">
          <ShareRow url={url} title={post.title} />
        </div>
      )}

      {more.length > 0 && (
        <section className="!mt-16 border-t border-[var(--pc-border)] pt-10 md:!mt-24">
          <h2 className="pc-heading text-2xl md:text-4xl">{ui.morePosts}</h2>
          <ul className="!mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((p) => (
              <li key={p.id}>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
