"use client";

import React from "react";
import Link from "next/link";
import ShareRow from "@/components/blog/ShareRow";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { fillText, formatPostDate, realCategoryName } from "@/lib/blog/format";
import type { PostSummary } from "@/lib/blog/loadPosts";

/** The owner's name for the blog page, also used in the trail above a post. */
function useJournalName() {
  return str(useKitSection("latest_posts").pageHeading).trim() || "Journal";
}

function PostCards({ posts }: { posts: PostSummary[] }) {
  const getStoreLink = useStoreLink();
  return (
    <div className="lc-journal-grid">
      {posts.map((post) => (
        <Link key={post.id} href={getStoreLink(`/blog/${post.slug}`)} className="lc-post-card">
          {post.coverUrl ? (
            <div className="lc-post-card-media">
              <img src={post.coverUrl} alt={post.coverAlt || post.title} loading="lazy" />
            </div>
          ) : null}
          <h3>{post.title}</h3>
          {post.summary ? <p>{post.summary}</p> : null}
        </Link>
      ))}
    </div>
  );
}

export function LacelleJournalView({ posts = [], categories = [], activeCategory, page, totalPages }: PageViewData["journal"]) {
  const getStoreLink = useStoreLink();
  const { isPreview } = useStorefront();
  const t = useUIStrings();
  const name = useJournalName();
  const open = categories.find((c) => c.slug === activeCategory);
  const base = activeCategory ? `/blog/category/${activeCategory}` : "/blog";
  const pageHref = (n: number) => getStoreLink(n <= 1 ? base : `${base}?page=${n}`);

  return (
    <section className="lc-page" data-editor-section={isPreview ? "latest_posts" : undefined}>
      <nav className="lc-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>Home</Link>
        <span aria-hidden="true">/</span>
        {open ? (
          <>
            <Link href={getStoreLink("/blog")}>{name}</Link>
            <span aria-hidden="true">/</span>
            <span>{open.name}</span>
          </>
        ) : (
          <span>{name}</span>
        )}
      </nav>
      <h1 className="lc-page-title">{open?.name || name}</h1>
      {categories.length > 0 ? (
        <nav className="lc-filters lc-journal-filters" aria-label={name}>
          <Link href={getStoreLink("/blog")} className="lc-filter-tab" aria-current={activeCategory ? undefined : "true"}>
            {t.allPosts}
          </Link>
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={getStoreLink(`/blog/category/${c.slug}`)}
              className="lc-filter-tab"
              aria-current={activeCategory === c.slug ? "true" : undefined}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="lc-journal-list">
        {posts.length > 0 ? <PostCards posts={posts} /> : <p className="lc-journal-none">{t.noPosts}</p>}
      </div>
      {totalPages > 1 ? (
        <nav className="lc-journal-pages" aria-label="Pages">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} rel="prev" className="lc-filter-tab">
              {t.newerPosts}
            </Link>
          ) : (
            <span />
          )}
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} rel="next" className="lc-filter-tab">
              {t.olderPosts}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}

export function LacellePostView({ post, more = [], url, preview }: PageViewData["post"]) {
  const getStoreLink = useStoreLink();
  const { isPreview } = useStorefront();
  const t = useUIStrings();
  const name = useJournalName();
  const category = realCategoryName(post.category);
  const date = post.publishedAt ? formatPostDate(post.publishedAt) : "";
  const tags = post.tags ?? [];

  return (
    <article className="lc-page">
      <nav className="lc-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>Home</Link>
        <span aria-hidden="true">/</span>
        <Link href={getStoreLink("/blog")}>{name}</Link>
        <span aria-hidden="true">/</span>
        {category && post.category ? (
          <>
            <Link href={getStoreLink(`/blog/category/${post.category.slug}`)}>{category}</Link>
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span>{post.title}</span>
      </nav>
      <div className="lc-post">
        {preview ? (
          <p role="status" className="lc-post-notice">
            {t.previewNotice}
          </p>
        ) : null}
        <h1 className="lc-page-title">{post.title}</h1>
        <p className="lc-post-meta">
          {post.authorName ? <span>{fillText(t.byAuthor, { name: post.authorName })}</span> : null}
          {date ? <time dateTime={post.publishedAt}>{date}</time> : null}
          {post.readingMinutes ? <span>{fillText(t.minRead, { minutes: post.readingMinutes })}</span> : null}
        </p>
        {post.coverUrl ? <img src={post.coverUrl} alt={post.coverAlt || post.title} className="lc-post-cover" /> : null}
        {post.summary ? <p className="lc-pdp-blurb">{post.summary}</p> : null}
        {/* Sanitised by the loader. */}
        {post.bodyHtml ? <div className="pc-prose lc-post-body" dangerouslySetInnerHTML={{ __html: post.bodyHtml }} /> : null}
        {tags.length > 0 ? (
          <ul className="lc-post-tags">
            {tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        ) : null}
        {!preview && !isPreview && url ? (
          <div className="lc-post-share">
            <ShareRow url={url} title={post.title} />
          </div>
        ) : null}
      </div>
      {more.length > 0 ? (
        <section className="lc-pairs">
          <h2 className="lc-pairs-title">{t.morePosts}</h2>
          <PostCards posts={more} />
        </section>
      ) : null}
    </article>
  );
}
